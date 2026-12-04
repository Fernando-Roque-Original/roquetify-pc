import test from 'node:test';
import assert from 'node:assert/strict';
import * as sync from '../src/playlist-sync.mjs';
import { parsePlaylistImport } from '../src/playlist-import.mjs';

const origin = { provider: 'spotify', id: 'a'.repeat(22), url: 'https://open.spotify.com/playlist/' + 'a'.repeat(22) };
const old = { id: 'local', nome: 'Keep', origin, faixas: [{ id: 'A' }, { id: 'B' }, { id: 'A' }] };
const declaration = { status: 'complete', receivedCount: 1, sourceCount: 1, evidence: 'spotify-snapshot' };
const remote = () => sync.fetchPlaylistSyncImport(origin, { fetchImpl: async () => Response.json({
  name: 'Current', tracks: [{ id: 'A', name: 'A' }], importCompleteness: declaration
}) });

test('a complete editable file cannot authorize origin synchronization', () => {
  const imported = parsePlaylistImport(JSON.stringify({ origin, tracks: [{ id: 'A', name: 'A' }], importCompleteness: declaration }));
  assert.equal(imported.importCompleteness.status, 'complete', 'historical declaration remains portable');
  assert.throws(() => sync.preparePlaylistUpdate([old], imported.origin, imported.tracks, undefined, imported.importCompleteness), /consulta.*verific/i);
  assert.deepEqual(old.faixas.map(t => t.id), ['A', 'B', 'A']);
});

test('only a current provider fetch can authorize its normalized preview', async () => {
  assert.equal(typeof sync.fetchPlaylistSyncImport, 'function');
  const result = await sync.fetchPlaylistSyncImport(origin, { fetchImpl: async (url, options) => {
    assert.equal(url, '/api/playlist-import');
    assert.deepEqual(JSON.parse(options.body), { provider: origin.provider, id: origin.id });
    return Response.json({ name: 'Current', tracks: [{ id: 'A', name: 'A' }], importCompleteness: declaration });
  } });
  const plan = sync.preparePlaylistUpdate([old], result.origin, result.tracks, undefined, result.importCompleteness, result.verification);
  assert.equal(plan.removed, 2);
  assert.throws(() => sync.applyPlaylistUpdate([old], plan), /confirm/i);
  const saved = sync.applyPlaylistUpdate([old], plan, { confirmed: true });
  assert.deepEqual(saved[0].faixas.map(t => t.id), ['A']);
});

test('verification is bound to the fetched tracks, order, metadata and origin', async () => {
  const result = await remote();
  for (const changed of [
    { ...result, tracks: [{ ...result.tracks[0], name: 'Changed title' }] },
    { ...result, tracks: [{ ...result.tracks[0], unavailable: true }] },
    { ...result, origin: { ...origin, url: 'https://open.spotify.com/playlist/' + 'b'.repeat(22) } },
    { ...result, verification: JSON.parse(JSON.stringify(result.verification)) }
  ]) {
    const target = { ...old, origin: changed.origin };
    assert.throws(() => sync.preparePlaylistUpdate([target], changed.origin, changed.tracks, undefined, changed.importCompleteness, changed.verification), /consulta.*verific/i);
  }
});

test('serialized or edited update plans cannot authorize a replacement', async () => {
  const result = await remote();
  const prepare = () => sync.preparePlaylistUpdate([old], result.origin, result.tracks, undefined, result.importCompleteness, result.verification);
  const plan = prepare();
  for (const copied of [JSON.parse(JSON.stringify(plan)), structuredClone(plan), { ...plan }]) {
    assert.throws(() => sync.applyPlaylistUpdate([old], copied, { confirmed: true }), /pr[eé]via.*verific/i);
  }
  const changed = prepare();
  changed.tracks[0].name = 'Changed after preview';
  assert.throws(() => sync.applyPlaylistUpdate([old], changed, { confirmed: true }), /pr[eé]via.*verific/i);
});

test('a provider operation can be applied only once, including across its derived plans', async () => {
  const result = await remote();
  const prepare = () => sync.preparePlaylistUpdate([old], result.origin, result.tracks, undefined, result.importCompleteness, result.verification);
  const first = prepare(), second = prepare();
  sync.applyPlaylistUpdate([old], first, { confirmed: true });
  for (const plan of [first, second]) {
    assert.throws(() => sync.applyPlaylistUpdate([old], plan, { confirmed: true }), /pr[eé]via.*verific/i);
  }
});

test('cancelling a preview revokes all update plans from that provider operation', async () => {
  assert.equal(typeof sync.revokePlaylistSyncImport, 'function');
  const result = await remote();
  const plan = sync.preparePlaylistUpdate([old], result.origin, result.tracks, undefined, result.importCompleteness, result.verification);
  sync.revokePlaylistSyncImport(result.verification);
  assert.throws(() => sync.applyPlaylistUpdate([old], plan, { confirmed: true }), /pr[eé]via.*verific/i);
});

test('an ignored abort during response parsing cannot issue provider authority', async () => {
  const controller = new AbortController();
  await assert.rejects(sync.fetchPlaylistSyncImport(origin, { signal: controller.signal, fetchImpl: async () => ({
    ok: true, json: async () => {
      controller.abort();
      return { tracks: [{ id: 'A', name: 'A' }], importCompleteness: declaration };
    }
  }) }), { name: 'AbortError' });
});

test('provider responses explicitly belonging to another origin are rejected', async () => {
  for (const mismatch of [{ provider: 'deezer' }, { id: 'b'.repeat(22) }]) {
    await assert.rejects(sync.fetchPlaylistSyncImport(origin, { fetchImpl: async () => Response.json({
      tracks: [{ id: 'A', name: 'A' }], importCompleteness: declaration, ...mismatch
    }) }), /origem.*corresponde/i);
  }
});

test('a changed occurrence order cannot reuse the fetched operation', async () => {
  const result = await sync.fetchPlaylistSyncImport(origin, { fetchImpl: async () => Response.json({
    tracks: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }, { id: 'A', name: 'A' }],
    importCompleteness: { ...declaration, receivedCount: 3, sourceCount: 3 }
  }) });
  const reordered = [result.tracks[1], result.tracks[0], result.tracks[2]];
  assert.throws(() => sync.preparePlaylistUpdate([old], result.origin, reordered, undefined, result.importCompleteness, result.verification), /consulta.*verific/i);
  const plan = sync.preparePlaylistUpdate([old], result.origin, result.tracks, undefined, result.importCompleteness, result.verification);
  const other = { id: 'other', nome: 'Concurrent edit', faixas: [] };
  const saved = sync.applyPlaylistUpdate([old, other], plan, { confirmed: true });
  assert.equal(saved[1], other, 'changes in another playlist remain untouched');
  assert.deepEqual(saved[0].faixas.map(t => t.id), ['A', 'B', 'A']);
  assert.equal(new Set(saved[0].faixas.map(t => t.entryId)).size, 3);
});
