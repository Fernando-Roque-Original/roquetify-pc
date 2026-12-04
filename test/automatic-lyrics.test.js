import test from 'node:test';
import assert from 'node:assert/strict';
import { createLyricsDiscovery } from '../src/lyrics-discovery.mjs';
import { createRoquetifyServer } from '../server.mjs';
import { RemoteMusicService } from '../src/search.js';

async function fixture(run, { licensed = false, title = 'Fixture Solta' } = {}) {
  const original = globalThis.fetch;
  const previousKey = process.env.MUSIXMATCH_API_KEY;
  delete process.env.MUSIXMATCH_API_KEY;
  if (licensed) process.env.MUSIXMATCH_API_KEY = 'fixture-lyrics-private';
  const requests = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input); requests.push(url.hostname);
    if (url.hostname === 'api.musixmatch.com') {
      assert.equal(url.searchParams.get('q_lyrics'), 'a lembrança permanece mesmo tão distante');
      return Response.json({ message: { header: { status_code: 200, available: 1 }, body: { track_list: [
        { track: { track_id: 8662, track_name: 'Outra Faixa', artist_name: 'Autora', track_length: 210 } }
      ] } } });
    }
    if (url.hostname === 'lrclib.net') return Response.json({ id: 866001, trackName: 'Fixture Solta', artistName: 'Artista',
      plainLyrics: 'uma constelação dentro do peito reluz', duration: 180 });
    if (url.hostname === 'music.youtube.com') return Response.json({ musicResponsiveListItemRenderer: {
      playlistItemData: { videoId: 'fixture0001' }, flexColumns: [title, 'Artista • Álbum • 3:00'].map(text =>
        ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } } })) } });
    if (url.hostname === 'api.audius.co' && url.pathname === '/') return Response.json({ data: ['https://api.audius.co'] });
    return Response.json({ data: [], items: [], results: [], recordings: [], response: { docs: [] } });
  };
  const server = createRoquetifyServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const request = path => original(origin + path, { headers: { 'x-roquetify-youtube-key': '' } });
  try { await run({ request, requests }); }
  finally {
    globalThis.fetch = original;
    if (previousKey === undefined) delete process.env.MUSIXMATCH_API_KEY; else process.env.MUSIXMATCH_API_KEY = previousKey;
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  }
}

test('automatic local lookup can miss without requiring a global key or network', async () => {
  const service = createLyricsDiscovery({ apiKey: () => '', fetchImpl: () => { throw Error('unexpected network'); } });
  const result = await service.search('uma frase não conhecida', { localOnly: true });
  assert.deepEqual(result.items, []);
  assert.equal(result.scope, 'session');
});

test('ordinary search recognizes an indexed lyric without prefix or metadata requests', async () => {
  await fixture(async ({ request, requests }) => {
    await request('/api/lyrics?track=Fixture&artist=Artist');
    requests.length = 0;
    const response = await request('/api/music-search?q=' + encodeURIComponent('constelacao dentro'));
    const data = await response.json();
    assert.equal(data.discoveryScope, 'session');
    assert.equal(data.items[0].name, 'Fixture Solta');
    assert.equal(data.items[0].discoveryMethod, 'lyrics-confirmed');
    assert.deepEqual(requests, []);
  });
});

test('unknown phrase preserves music search suggestions without declaring confirmed lyrics', async () => {
  await fixture(async ({ request }) => {
    const response = await request('/api/music-search?q=' + encodeURIComponent('quero caminhar além da noite azul'));
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.items[0].name, 'Fixture Solta');
    assert.equal(data.items[0].discoveryMethod, 'lyrics-suggestion');
    assert.equal(data.discoveryScope, 'suggestions');
    assert.equal(data.artistMatch, null);
  });
});

test('configured full-text provider is consulted automatically and precedes inferred suggestions', async () => {
  await fixture(async ({ request }) => {
    const response = await request('/api/music-search?q=' + encodeURIComponent('a lembrança permanece mesmo tão distante'));
    const data = await response.json();
    assert.equal(data.items[0].name, 'Outra Faixa');
    assert.equal(data.items[0].discoveryMethod, 'lyrics-confirmed');
    assert.equal(data.discoveryScope, 'global');
    assert.equal(JSON.stringify(data).includes('fixture-lyrics-private'), false);
  }, { licensed: true });
});

test('client does not confuse quoted lyric intent with a cached title query', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async input => Response.json({ query: new URL(input, 'http://fixture').searchParams.get('q') });
  try {
    const service = new RemoteMusicService();
    await service.search('quero me soltar');
    assert.equal((await service.search('"quero me soltar"')).query, '"quero me soltar"');
  } finally { globalThis.fetch = original; }
});

test('cancelled search cannot return a cached result or cache a late network result', async () => {
  const original = globalThis.fetch;
  const controller = new AbortController();
  globalThis.fetch = async () => Response.json({ items: [] });
  try {
    const service = new RemoteMusicService();
    await service.search('fixture cached');
    controller.abort();
    await assert.rejects(service.search('fixture cached', {}, controller.signal), { name: 'AbortError' });
    const late = new AbortController();
    globalThis.fetch = async () => { late.abort(); return Response.json({ items: [] }); };
    await assert.rejects(service.search('fixture late', {}, late.signal), { name: 'AbortError' });
    assert.equal(service.cache.entries.size, 1);
  } finally { globalThis.fetch = original; }
});

test('short ordinary queries and exact long titles keep their normal catalog meaning', async () => {
  await fixture(async ({ request }) => {
    const data = await (await request('/api/music-search?q=Artista')).json();
    assert.equal(data.discoveryScope, undefined);
    assert.equal(data.items.some(item => item.discoveryMethod), false);
  });
  const title = 'A noite que eu sonhei contigo';
  await fixture(async ({ request }) => {
    const data = await (await request('/api/music-search?q=' + encodeURIComponent(title))).json();
    assert.equal(data.items[0].name, title);
    assert.equal(data.items[0].discoveryMethod, undefined);
  }, { title });
});

test('quoted short phrase gets suggestions, but categories and later pages do not get unrelated promotions', async () => {
  await fixture(async ({ request }) => {
    const quoted = await (await request('/api/music-search?q=' + encodeURIComponent('"quero me soltar"'))).json();
    assert.equal(quoted.items[0].discoveryMethod, 'lyrics-suggestion');
    for (const extra of ['&category=artists', '&offset=16']) {
      const data = await (await request('/api/music-search?q=' + encodeURIComponent('uma frase bem longa aqui') + extra)).json();
      assert.equal(data.items.some(item => item.discoveryMethod), false);
    }
  });
});

test('a phrase across synchronized lyric lines is indexed without timestamps', async () => {
  const service = createLyricsDiscovery();
  service.remember({ id: 866333, trackName: 'Faixa sincronizada', artistName: 'Artista',
    syncedLyrics: '[00:01.10]A nossa\n[00:02.20]memória continua acesa' });
  assert.equal((await service.search('nossa memoria continua', { localOnly: true })).items[0]?.name, 'Faixa sincronizada');
});

test('cancellation also supersedes a late HTTP failure', async () => {
  const original = globalThis.fetch, controller = new AbortController();
  globalThis.fetch = async () => { controller.abort(); return Response.json({ error: 'stale provider error' }, { status: 503 }); };
  try { await assert.rejects(new RemoteMusicService().search('fixture cancelled failure', {}, controller.signal), { name: 'AbortError' }); }
  finally { globalThis.fetch = original; }
});
