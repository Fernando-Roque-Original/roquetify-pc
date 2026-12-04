import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';
import { createRoquetifyServer } from '../server.mjs';

const id = '2Bu09mvyrvbfTGmcc6qKbm';
const options = { provider: 'spotify', id, accessToken: 'fixture-private' };
const track = name => ({ item: { id: name, name, artists: [{ name: 'Artist' }], duration_ms: 180000, type: 'track' } });
const metadata = snapshot => ({ name: 'Fixture playlist', snapshot_id: snapshot });
function queued(data, calls = []) {
  return async (url, init) => {
    calls.push({ url: new URL(url), init });
    assert.ok(data.length, 'unexpected request');
    return Response.json(data.shift());
  };
}

test('Spotify refuses extra received items instead of treating a decreasing total as a complete import', async () => {
  await assert.rejects(fetchPlaylistImport(options, queued([
    metadata('version-one'),
    { items: [track('A'), track('B')], total: 1, offset: 0, next: null },
    metadata('version-one')
  ])), { code: 'INCOMPLETE_PLAYLIST', httpStatus: 409 });
});

test('Spotify rejects a snapshot changed during pagination even when the final count matches', async () => {
  await assert.rejects(fetchPlaylistImport(options, queued([
    metadata('version-one'),
    { items: [track('A')], total: 1, offset: 0, next: null },
    metadata('version-two')
  ])), { code: 'PLAYLIST_CHANGED', httpStatus: 409 });
});

test('Spotify refuses a next offset which skips unreceived tracks before making that request', async () => {
  const calls = [];
  await assert.rejects(fetchPlaylistImport(options, queued([
    metadata('version-one'),
    { items: [track('A')], total: 2, offset: 0, next: `https://api.spotify.com/v1/playlists/${id}/items?offset=100&limit=50` },
    { items: [track('B')], total: 2, offset: 100, next: null },
    metadata('version-one')
  ], calls)), { code: 'INCOMPLETE_PLAYLIST', httpStatus: 409 });
  assert.equal(calls.length, 2);
});

test('Spotify refuses changing totals instead of trusting the last page total', async () => {
  await assert.rejects(fetchPlaylistImport(options, queued([
    metadata('version-one'),
    { items: [track('A')], total: 3, offset: 0, next: `https://api.spotify.com/v1/playlists/${id}/items?offset=1&limit=50` },
    { items: [track('B')], total: 2, offset: 1, next: null },
    metadata('version-one')
  ])), { code: 'PLAYLIST_CHANGED', httpStatus: 409 });
});

test('Spotify does not allow an unversioned response to be called a verified complete list', async () => {
  await assert.rejects(fetchPlaylistImport(options, queued([
    { name: 'Fixture playlist' },
    { items: [track('A')], total: 1, offset: 0, next: null }
  ])), { code: 'INCOMPLETE_PLAYLIST', httpStatus: 409 });
});

test('Spotify refuses unknown or malformed totals instead of silently claiming completeness', async () => {
  for (const total of [undefined, null, '1', -1, 1.5]) {
    await assert.rejects(fetchPlaylistImport(options, queued([
      metadata('version-one'), { items: [track('A')], total, offset: 0, next: null }, metadata('version-one')
    ])), { code: 'INCOMPLETE_PLAYLIST', httpStatus: 409 });
  }
});

test('HTTP preserves the safe conflict code so a failed import cannot become a confirmable partial preview', async () => {
  const server = createRoquetifyServer({ playlistImporter: async () => { throw Object.assign(Error('A playlist mudou durante a leitura.'), { code: 'PLAYLIST_CHANGED', httpStatus: 409 }); } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/playlist-import`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'spotify', id }) });
    assert.equal(response.status, 409);
    assert.deepEqual(await response.json(), { error: 'A playlist mudou durante a leitura.', code: 'PLAYLIST_CHANGED' });
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});

test('Spotify refuses a response claiming a different offset than the page requested', async () => {
  await assert.rejects(fetchPlaylistImport(options, queued([
    metadata('version-one'), { items: [track('A')], total: 1, offset: 20, next: null }, metadata('version-one')
  ])), { code: 'INCOMPLETE_PLAYLIST', httpStatus: 409 });
});
