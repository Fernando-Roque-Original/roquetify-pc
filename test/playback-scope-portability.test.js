import test from 'node:test';
import assert from 'node:assert/strict';
import { exportPlaylistData, parsePlaylistImport } from '../src/playlist-import.mjs';
import { createOfflineAudioStore } from '../src/offline-audio.mjs';
import { playbackScopeFor } from '../src/playback-contract.mjs';
import { exportLibraryBackup, prepareLibraryRestore, restoreLibraryBackup } from '../src/library-backup.mjs';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = { id: 'youtube:abcdefghijk', videoId: 'abcdefghijk', name: 'Faixa sintética', creator: 'Artista', streamUrl: 'ytmusic:abcdefghijk', playbackType: 'audio' };
const roundTrip = track => parsePlaylistImport(exportPlaylistData({ name: 'Portátil', tracks: [track] })).tracks[0];
function downloadFixture() {
  let requests = 0;
  const entries = new Map();
  const cache = {
    put: async (key, response) => entries.set(key, response.clone()),
    match: async key => entries.get(key)?.clone(),
    keys: async () => [...entries.keys()].map(url => ({ url })),
    delete: async key => entries.delete(key)
  };
  return { entries, get requests() { return requests; }, store: createOfflineAudioStore({
    caches: { open: async () => cache }, origin: 'http://localhost',
    fetch: async () => { requests++; return new Response('audio', { headers: { 'content-type': 'audio/webm' } }); }
  }) };
}

test('portable partial video remains partial and cannot be saved as complete offline audio', async () => {
  const restored = roundTrip({ ...source, playbackScope: 'partial', truncatedAt: 30 });
  const fixture = downloadFixture();
  await assert.rejects(fixture.store.save(restored), /completa|direto/i);
  assert.equal(restored.playbackScope, 'partial');
  assert.equal(restored.truncatedAt, 30);
  assert.equal(fixture.requests, 0);
  assert.equal(fixture.entries.size, 0);
});

test('portable preview video retains its actual limit and is refused before download', async () => {
  const restored = roundTrip({ ...source, playbackScope: 'preview', previewSeconds: 30 });
  const fixture = downloadFixture();
  await assert.rejects(fixture.store.save(restored), /completa|direto/i);
  assert.equal(restored.playbackScope, 'preview');
  assert.equal(restored.previewSeconds, 30);
  assert.equal(fixture.requests, 0);
});

test('portable live video cannot turn into a downloadable full recording', async () => {
  const restored = roundTrip({ ...source, isLive: true, playbackScope: 'live' });
  const fixture = downloadFixture();
  await assert.rejects(fixture.store.save(restored), /completa|direto/i);
  assert.equal(restored.isLive, true);
  assert.equal(restored.playbackScope, 'live');
  assert.equal(fixture.requests, 0);
});

test('individual recording restrictions survive without a redundant scope field', async () => {
  for (const restriction of [{ previewSeconds: 30 }, { truncatedAt: 30 }, { isLive: true }, { playbackScope: 'live' }]) {
    const restored = roundTrip({ ...source, ...restriction });
    const fixture = downloadFixture();
    await assert.rejects(fixture.store.save(restored), /completa|direto/i);
    assert.equal(fixture.requests, 0);
  }
});

test('catalog preview hints do not attach to a source that must still be resolved', () => {
  const restored = roundTrip({ id: 'deezer:123', name: 'Catálogo', creator: 'Artista', source: 'deezer',
    playbackType: 'youtube-resolve', playbackScope: 'preview', previewSeconds: 30, truncatedAt: 30, isLive: true });
  assert.equal(restored.playbackType, 'youtube-resolve');
  assert.equal(playbackScopeFor(restored).scope, 'unresolved');
  assert.equal(restored.previewSeconds, undefined);
  assert.equal(restored.truncatedAt, undefined);
  assert.equal(restored.isLive, undefined);
});

test('legacy full video metadata stays downloadable without adding a false preview', async () => {
  const restored = roundTrip(source);
  const fixture = downloadFixture();
  assert.equal(playbackScopeFor(restored).scope, 'full');
  assert.equal((await fixture.store.save(restored)).playbackScope, 'full');
  assert.equal(fixture.requests, 1);
});

test('library backup restore preserves limited recordings in playlists and favorites', () => {
  const partial = { ...source, playbackScope: 'partial', truncatedAt: 30 };
  const values = new Map([
    ['roquetify:playlists', JSON.stringify([{ id: 'pl-portable', nome: 'Portátil', faixas: [partial] }])],
    ['roquetify:favorites', JSON.stringify([{ ...source, playbackScope: 'preview', previewSeconds: 30 }])]
  ]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const plan = prepareLibraryRestore(exportLibraryBackup(storage));
  restoreLibraryBackup(storage, plan);
  const playlistTrack = JSON.parse(storage.getItem('roquetify:playlists'))[0].faixas[0];
  const favorite = JSON.parse(storage.getItem('roquetify:favorites'))[0];
  assert.equal(playlistTrack.playbackScope, 'partial');
  assert.equal(playlistTrack.truncatedAt, 30);
  assert.equal(favorite.playbackScope, 'preview');
  assert.equal(favorite.previewSeconds, 30);
});

test('UI persistence keeps a live-only restriction through playlist export and offline save', async () => {
  // Exercise the actual UI serializer without booting its DOM/network listeners.
  const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const declaration = app.match(/function storeableTrack\(item\) \{[\s\S]*?\n\}/)?.[0];
  assert.ok(declaration, 'UI serializer must be discoverable');
  const storeableTrack = runInNewContext(`(${declaration})`, {
    providerScope: () => ({}), nomeDaFonte: () => 'Fonte sintética'
  });
  const savedForLibrary = storeableTrack({ ...source, isLive: true });
  const restored = roundTrip(savedForLibrary);
  const fixture = downloadFixture();
  await assert.rejects(fixture.store.save(restored), /completa|direto/i);
  assert.equal(savedForLibrary.isLive, true);
  assert.equal(restored.isLive, true);
  assert.equal(fixture.requests, 0);

  // Existing scope/time restrictions already survive the serializer; live must
  // join them without changing those paths or treating arbitrary truthy data as live.
  for (const restriction of [{ playbackScope: 'partial' }, { playbackScope: 'preview', previewSeconds: 90 }, { truncatedAt: 30 }]) {
    const fixture = downloadFixture();
    await assert.rejects(fixture.store.save(roundTrip(storeableTrack({ ...source, ...restriction }))), /completa|direto/i);
    assert.equal(fixture.requests, 0);
  }
  assert.equal(storeableTrack({ ...source, isLive: 'false' }).isLive, undefined);
  assert.equal(storeableTrack({ ...source, isLive: false }).isLive, undefined);
});
