import test from 'node:test';
import assert from 'node:assert/strict';
import { createLyricsDiscovery } from '../src/lyrics-discovery.mjs';
import { createRoquetifyServer } from '../server.mjs';
import { get } from 'node:http';
import { RemoteMusicService } from '../src/search.js';

test('a remembered lyric can be found by a phrase without treating the phrase as the song title', async () => {
  const service = createLyricsDiscovery({ apiKey: () => '' });
  service.remember({ id: 1, trackName: 'Fixture Song', artistName: 'Fixture Artist', plainLyrics: 'Uma memória acesa dentro de nós', duration: 180 });
  const result = await service.search('memoria acesa');
  assert.equal(result.items[0].name, 'Fixture Song');
  assert.equal(result.items[0].playbackType, 'youtube-resolve');
  assert.equal(result.scope, 'session');
  assert.equal(JSON.stringify(result).includes('Uma memória'), false);
});
test('global lyric search uses the authorized q_lyrics API and never returns its key', async () => {
  let request;
  const service = createLyricsDiscovery({ apiKey: () => 'fixture-private', fetchImpl: async url => {
    request = new URL(url);
    return Response.json({ message: { header: { status_code: 200 }, body: { track_list: [{ track: { track_id: 4, track_name: 'Found Song', artist_name: 'Artist', track_length: 200 } }] } } });
  } });
  const result = await service.search('remember this phrase');
  assert.equal(request.searchParams.get('q_lyrics'), 'remember this phrase');
  assert.equal(request.hostname, 'api.musixmatch.com');
  assert.equal(result.items[0].name, 'Found Song');
  assert.equal(JSON.stringify(result).includes('fixture-private'), false);
});
test('unconfigured or rejected provider is explicit, not a false empty catalog or leaked URL', async () => {
  await assert.rejects(createLyricsDiscovery({ apiKey: () => '' }).search('unknown phrase'), { code: 'LYRICS_PROVIDER_REQUIRED' });
  const service = createLyricsDiscovery({ apiKey: () => 'secret', fetchImpl: async () => { throw new Error('https://api.test?apikey=secret'); } });
  await assert.rejects(service.search('another phrase'), error => !/secret|https/.test(error.message));
});

test('HTTP lyric phrase search finds a previously consulted lyric without sending it to metadata providers', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async input => {
    assert.equal(new URL(input).hostname, 'lrclib.net');
    return Response.json({ id: 9001, trackName: 'Fixture HTTP Song', artistName: 'Artist', plainLyrics: 'uma constelação dentro do peito', duration: 123 });
  };
  const server = createRoquetifyServer();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const request = path => new Promise((resolve, reject) => get(`http://127.0.0.1:${server.address().port}${path}`, res => {
    let body = ''; res.on('data', chunk => { body += chunk; }); res.on('end', () => resolve({ status: res.statusCode, data: JSON.parse(body) }));
  }).on('error', reject));
  try {
    assert.equal((await request('/api/lyrics?track=FixtureHTTP&artist=Artist')).status, 200);
    const result = await request('/api/music-search?q=' + encodeURIComponent('letra: constelacao dentro'));
    assert.equal(result.status, 200);
    assert.equal(result.data.items[0].name, 'Fixture HTTP Song');
    assert.equal(result.data.discoveryScope, 'session');
  } finally { globalThis.fetch = previous; server.closeAllConnections(); await new Promise(r => server.close(r)); }
});

test('search client preserves a safe provider capability error for the UI', async () => {
  const previous = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ error: 'Busca global requer provedor autorizado.' }, { status: 503 });
  try { await assert.rejects(new RemoteMusicService().search('letra: exemplo'), /provedor autorizado/); }
  finally { globalThis.fetch = previous; }
});
