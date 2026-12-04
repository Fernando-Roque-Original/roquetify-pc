import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';
import { parsePlaylistImport, exportPlaylistData, normalizeImportCompleteness } from '../src/playlist-import.mjs';
import { preparePlaylistUpdate, applyPlaylistUpdate } from '../src/playlist-sync.mjs';
import { sanearPlaylists } from '../src/playlists.mjs';
import { exportLibraryBackup, prepareLibraryRestore, restoreLibraryBackup } from '../src/library-backup.mjs';

const spotifyId = 'a'.repeat(22);
const song = { uri: 'spotify:track:' + 'b'.repeat(22), title: 'Song', subtitle: 'Artist', duration: 1000 };

test('100 public Spotify occurrences retain unknown completeness without an invented source count', async () => {
  const entity = { type: 'playlist', id: spotifyId, trackList: Array.from({ length: 100 }, () => song) };
  const html = '<script id="__NEXT_DATA__">' + JSON.stringify({ props: { pageProps: { state: { data: { entity } } } } }) + '</script>';
  const result = await fetchPlaylistImport({ provider: 'spotify', id: spotifyId, publicPreview: true }, async () => new Response(html));
  assert.deepEqual(result.importCompleteness, { status: 'unknown', receivedCount: 100, sourceCount: null, evidence: 'public-embed' });
  assert.equal(result.tracks.length, 100);
});

test('equal final counts do not prove completeness when a continuation skips source positions', async () => {
  const entry = { id: 1, title: 'Song' };
  const pages = [{ title: 'List' }, { data: [entry], total: 2, next: 'https://api.deezer.com/playlist/123/tracks?index=5&limit=100' }, { data: [entry], total: 2 }];
  const deezer = await fetchPlaylistImport({ provider: 'deezer', id: '123' }, async () => Response.json(pages.shift()));
  assert.equal(deezer.importCompleteness.status, 'unknown');
  const youtubePages = [{ items: [{ snippet: { title: 'List' } }] }, { items: [{ snippet: { title: 'Private video' } }], pageInfo: { totalResults: 1 }, nextPageToken: 42 }];
  const youtube = await fetchPlaylistImport({ provider: 'youtube', id: 'PLfixture', apiKey: 'fixture' }, async () => Response.json(youtubePages.shift()));
  assert.equal(youtube.importCompleteness.status, 'unknown');
});

test('loading and library backup restoration preserve completeness evidence without dropping occurrences', () => {
  for (const status of ['unknown', 'partial', 'complete']) {
    const tracks = [{ id: 'A', name: 'A', creator: 'Artist' }, { id: 'A', name: 'A', creator: 'Artist', unavailable: true }];
    const completeness = { status, receivedCount: 2, sourceCount: status === 'unknown' ? null : status === 'partial' ? 5 : 2, evidence: status === 'unknown' ? 'public-embed' : 'provider-pagination' };
    const playlists = sanearPlaylists([{ id: 'pl', nome: 'Keep', faixas: tracks, importCompleteness: completeness, origin: { url: 'https://www.deezer.com/playlist/123' } }]);
    assert.deepEqual(playlists[0].importCompleteness, completeness);
    const entries = new Map([['roquetify:playlists', JSON.stringify(playlists)], ['roquetify:favorites', '[]']]);
    const storage = { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value), removeItem: key => entries.delete(key) };
    const plan = prepareLibraryRestore(exportLibraryBackup(storage));
    assert.deepEqual(plan.data.playlists[0].importCompleteness, completeness);
    restoreLibraryBackup(storage, plan);
    const restored = JSON.parse(storage.getItem('roquetify:playlists'))[0];
    assert.deepEqual(restored.importCompleteness, completeness);
    assert.deepEqual(restored.faixas.map(track => track.id), ['A', 'A']);
    assert.equal(restored.faixas[1].unavailable, true);
  }
});

test('provider completeness requires exhausted pagination with consistent valid occurrence counts', async () => {
  const entry = { id: 1, title: 'Song', artist: { name: 'Artist' } };
  for (const [total, status, sourceCount] of [[2, 'complete', 2], [3, 'partial', 3], [1, 'unknown', 1], [undefined, 'unknown', null], [null, 'unknown', null], ['2', 'unknown', null], [-1, 'unknown', null]]) {
    const pages = [{ title: 'List' }, { data: [entry, entry], ...(total !== undefined ? { total } : {}) }];
    const result = await fetchPlaylistImport({ provider: 'deezer', id: '123' }, async () => Response.json(pages.shift()));
    assert.deepEqual(result.importCompleteness, { status, receivedCount: 2, sourceCount, evidence: 'provider-pagination' });
  }
  const changed = [{ title: 'List' }, { data: [entry], total: 3, next: 'https://api.deezer.com/playlist/123/tracks?index=1&limit=100' }, { data: [entry], total: 2 }];
  const result = await fetchPlaylistImport({ provider: 'deezer', id: '123' }, async () => Response.json(changed.shift()));
  assert.equal(result.importCompleteness.status, 'unknown', 'matching final count must not erase conflicting page totals');
  const spotify = [{ name: 'List', snapshot_id: 'stable' }, { items: [{ item: null }], total: 1 }, { snapshot_id: 'stable' }];
  const verified = await fetchPlaylistImport({ provider: 'spotify', id: spotifyId, accessToken: 'fixture' }, async () => Response.json(spotify.shift()));
  assert.deepEqual(verified.importCompleteness, { status: 'complete', receivedCount: 1, sourceCount: 1, evidence: 'spotify-snapshot' });
  assert.equal(verified.tracks[0].unavailable, true);
});

test('domain refuses replacing an origin from unknown or partial imports even after acknowledgement', () => {
  const origin = { url: 'https://open.spotify.com/playlist/' + spotifyId };
  const original = { id: 'kept', nome: 'Keep', origin, faixas: [{ id: 'A' }, { id: 'B' }] };
  const library = [original], incoming = [{ id: 'A' }];
  for (const completeness of [undefined,
    { status: 'unknown', receivedCount: 1, sourceCount: null, evidence: 'public-embed' },
    { status: 'partial', receivedCount: 1, sourceCount: 2, evidence: 'provider-pagination' }]) {
    assert.throws(() => preparePlaylistUpdate(library, origin, incoming, undefined, completeness), /complet/i);
    const forgedPlan = { targetId: original.id, before: JSON.stringify(original), tracks: incoming, origin, importCompleteness: completeness };
    assert.throws(() => applyPlaylistUpdate(library, forgedPlan, { confirmed: true }), /pr[eé]via.*verific/i);
  }
  assert.deepEqual(library[0].faixas, [{ id: 'A' }, { id: 'B' }]);
  assert.equal(preparePlaylistUpdate([], origin, incoming), null, 'unknown imports may still create new playlists');
});

test('completeness normalization preserves only consistent explicit evidence and never promotes unknown', () => {
  const complete = { status: 'complete', receivedCount: 2, sourceCount: 2, evidence: 'spotify-snapshot' };
  assert.deepEqual(normalizeImportCompleteness(complete, 2), complete);
  const partial = { status: 'partial', receivedCount: 2, sourceCount: 5, evidence: 'provider-pagination' };
  assert.deepEqual(normalizeImportCompleteness(partial, 2), partial);
  for (const value of [undefined, null, {}, { ...complete, status: 'unknown' }, { ...complete, status: 'invalid' },
    { ...complete, receivedCount: 1 }, { ...complete, sourceCount: null }, { ...complete, sourceCount: '2' },
    { ...complete, evidence: 'public-embed' }, { ...complete, evidence: 'untrusted' }, { ...complete, sourceCount: 1 }]) {
    assert.equal(normalizeImportCompleteness(value, 2).status, 'unknown');
  }
  assert.equal(normalizeImportCompleteness({ ...complete, sourceCount: 5 }, 2).status, 'partial');
  assert.deepEqual(normalizeImportCompleteness({ ...complete, token: 'must-not-survive' }, 2), complete);
});

test('export and reimport preserve the public completeness limitation and every unavailable occurrence', () => {
  const importCompleteness = { status: 'unknown', receivedCount: 3, sourceCount: null, evidence: 'public-embed' };
  const origin = { url: 'https://open.spotify.com/playlist/' + spotifyId };
  const tracks = [{ id: 'A', name: 'A', creator: 'Artist' }, { id: 'blocked', name: 'Unavailable', unavailable: true }, { id: 'A', name: 'A', creator: 'Artist' }];
  const parsed = parsePlaylistImport(JSON.stringify({ name: 'Public', origin, tracks, importCompleteness }));
  const restored = parsePlaylistImport(exportPlaylistData({ nome: parsed.name, origin: parsed.origin, faixas: parsed.tracks, importCompleteness: parsed.importCompleteness }));
  assert.deepEqual(restored.importCompleteness, importCompleteness);
  assert.deepEqual(restored.tracks.map(track => track.id), ['A', 'blocked', 'A']);
  assert.equal(restored.tracks[1].unavailable, true);
});
