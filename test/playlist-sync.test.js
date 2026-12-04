import test from 'node:test';
import assert from 'node:assert/strict';
import { preparePlaylistUpdate, applyPlaylistUpdate, fetchPlaylistSyncImport } from '../src/playlist-sync.mjs';
const origin = { provider: 'spotify', id: 'a'.repeat(22), url: 'https://open.spotify.com/playlist/' + 'a'.repeat(22) };
const original = { id: 'my-list', nome: 'My list', origin, faixas: [{ id: 'old' }] };
const complete = count => ({ status: 'complete', receivedCount: count, sourceCount: count, evidence: 'spotify-snapshot' });
const preview = tracks => fetchPlaylistSyncImport(origin, { fetchImpl: async () => Response.json({
  tracks: tracks.map(track => ({ name: track.id, ...track })), importCompleteness: complete(tracks.length)
}) });
test('link synchronization updates only its target after explicit acknowledgement', async () => {
  const other = { id: 'other', nome: 'Other', faixas: [] }, library = [original, other];
  const incoming = await preview([{ id: 'new' }]);
  const plan = preparePlaylistUpdate(library, origin, incoming.tracks, undefined, incoming.importCompleteness, incoming.verification);
  assert.equal(plan.removed, 1); assert.equal(plan.added, 1);
  assert.throws(() => applyPlaylistUpdate(library, plan), /confirm/i);
  const result = applyPlaylistUpdate(library, plan, { confirmed: true });
  assert.deepEqual(result[0].faixas, incoming.tracks);
  assert.deepEqual(result[0].faixas.map(track => track.id), ['new']);
  assert.equal(result[1], other); assert.equal(original.faixas[0].id, 'old');
});
test('changed source target is not overwritten by a stale preview', async () => {
  const incoming = await preview([]);
  const plan = preparePlaylistUpdate([original], origin, incoming.tracks, undefined, incoming.importCompleteness, incoming.verification);
  assert.throws(() => applyPlaylistUpdate([{ ...original, nome: 'Changed' }], plan, { confirmed: true }), /mudou/i);
});
test('ambiguous same-link imports require an explicitly selected local playlist', async () => {
  const library = [original, { ...original, id: 'copy' }];
  assert.throws(() => preparePlaylistUpdate(library, origin, []), /mais de uma/i);
  const incoming = await preview([]);
  assert.equal(preparePlaylistUpdate(library, origin, incoming.tracks, 'copy', incoming.importCompleteness, incoming.verification).targetId, 'copy');
  assert.equal(preparePlaylistUpdate([], origin, []), null);
});
