import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaylistImport, exportPlaylistData } from '../src/playlist-import.mjs';
import { normalizePlaybackSession } from '../src/session.js';
import * as occurrences from '../src/track-occurrences.mjs';
import { removerFaixa, sanearPlaylists } from '../src/playlists.mjs';
import { preparePlaylistUpdate, fetchPlaylistSyncImport } from '../src/playlist-sync.mjs';
import { exportLibraryBackup, prepareLibraryRestore, restoreLibraryBackup } from '../src/library-backup.mjs';

const song = id => ({ id, name: `Song ${id}`, creator: 'Fixture Artist', streamUrl: `/api/audio/${id}`, playbackType: 'audio' });
const complete = count => ({ status: 'complete', receivedCount: count, sourceCount: count, evidence: 'provider-pagination' });
test('playlist A/B/A imports and exports all three distinct occurrences', () => {
  const parsed = parsePlaylistImport(JSON.stringify({ name: 'Repeats', tracks: [song('A'), song('B'), song('A')] }));
  assert.deepEqual(parsed.tracks.map(t => t.id), ['A', 'B', 'A']);
  assert.equal(new Set(parsed.tracks.map(t => t.entryId)).size, 3);
  const restored = parsePlaylistImport(exportPlaylistData(parsed));
  assert.deepEqual(restored.tracks.map(t => [t.id, t.entryId]), parsed.tracks.map(t => [t.id, t.entryId]));
});

test('queue replacement targets only the chosen occurrence while retaining recording IDs', () => {
  assert.equal(typeof occurrences.selectQueueOccurrence, 'function', 'queue still identifies only recordings');
  const tracks = parsePlaylistImport(JSON.stringify([song('A'), song('B'), song('A')])).tracks;
  const result = occurrences.selectQueueOccurrence(tracks, { ...tracks[2], streamUrl: '/api/new-audio' });
  assert.equal(result.tracks.length, 3);
  assert.equal(result.item.entryId, tracks[2].entryId);
  assert.notEqual(result.tracks[0].streamUrl, '/api/new-audio');
  assert.equal(result.tracks[2].streamUrl, '/api/new-audio');
  assert.equal(occurrences.sameOccurrence(result.item, result.tracks[0]), false);
  assert.equal(occurrences.sameOccurrence(result.item, result.tracks[2]), true);
});

test('URI playback can select a unique recording without entryId from a normalized queue without appending', () => {
  let queue = occurrences.withOccurrences([song('A'), song('B'), song('C')]);
  for (let n = 0; n < 100; n++) queue = occurrences.selectQueueOccurrence(queue, song('A')).tracks;
  assert.deepEqual(queue.map(t => t.id), ['A', 'B', 'C']);
});

test('restored session retains second A as current occurrence and keeps all positions', () => {
  const tracks = parsePlaylistImport(JSON.stringify([song('A'), song('B'), song('A')])).tracks;
  const session = normalizePlaybackSession({ currentTrack: tracks[2], queueTracks: tracks, position: 12 });
  assert.equal(session.queueTracks.length, 3);
  assert.equal(session.currentTrack.entryId, tracks[2].entryId);
  assert.equal(session.queueTracks.findIndex(track => track.entryId === session.currentTrack.entryId), 2);
  assert.equal(session.position, 12);
});

test('removing a playlist occurrence preserves the other copy of the recording', () => {
  const tracks = parsePlaylistImport(JSON.stringify([song('A'), song('B'), song('A')])).tracks;
  const result = removerFaixa([{ id: 'pl', nome: 'Repeats', faixas: tracks }], 'pl', 'A', tracks[0].entryId);
  assert.deepEqual(result[0].faixas.map(t => [t.id, t.entryId]), tracks.slice(1).map(t => [t.id, t.entryId]));
});

test('sync reports one added occurrence even if that recording already exists', async () => {
  const origin = { url: 'https://www.deezer.com/playlist/123' };
  const before = parsePlaylistImport(JSON.stringify([song('A'), song('B')])).tracks;
  const after = parsePlaylistImport(JSON.stringify([song('A'), song('B'), song('A')])).tracks;
  const library = [{ id: 'pl', nome: 'Repeats', origin, faixas: before }];
  const preview = tracks => fetchPlaylistSyncImport(origin, { fetchImpl: async () => Response.json({ tracks, importCompleteness: complete(tracks.length) }) });
  const incoming = await preview(after);
  const plan = preparePlaylistUpdate(library, incoming.origin, incoming.tracks, undefined, incoming.importCompleteness, incoming.verification);
  assert.equal(plan.added, 1);
  assert.equal(plan.removed, 0);
  const reverseIncoming = await preview(before);
  const reverse = preparePlaylistUpdate([{ ...library[0], faixas: after }], reverseIncoming.origin, reverseIncoming.tracks, undefined, reverseIncoming.importCompleteness, reverseIncoming.verification);
  assert.equal(reverse.added, 0);
  assert.equal(reverse.removed, 1);
});

test('legacy playlists receive deterministic occurrence identities without dropping data or mutating input', () => {
  const legacy = [{ id: 'pl', nome: 'Old list', faixas: [song('A'), song('B'), song('A')] }];
  const before = JSON.stringify(legacy);
  const migrated = sanearPlaylists(legacy);
  assert.equal(new Set(migrated[0].faixas.map(t => t.entryId)).size, 3);
  assert.equal(JSON.stringify(legacy), before);
  assert.deepEqual(sanearPlaylists(migrated), migrated);
});

test('library backup roundtrip preserves legacy repeated occurrences with unique stable entry identities', () => {
  const values = new Map([['roquetify:playlists', JSON.stringify([{ id: 'pl', nome: 'Legacy', faixas: [song('A'), song('B'), song('A')] }])]]);
  const storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
  const plan = prepareLibraryRestore(exportLibraryBackup(storage));
  const tracks = plan.data.playlists[0].tracks;
  assert.equal(new Set(tracks.map(track => track.entryId)).size, 3);
  restoreLibraryBackup(storage, plan);
  assert.deepEqual(JSON.parse(storage.getItem('roquetify:playlists'))[0].faixas.map(t => [t.id, t.entryId]), tracks.map(t => [t.id, t.entryId]));
});
