import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfflineAudioStore, offlineAudioKey, matchesOfflineAudio } from '../src/offline-audio.mjs';

function memoryCaches() {
  const entries = new Map();
  return { open: async () => ({
    match: async (key) => entries.get(String(key))?.clone(),
    put: async (key, response) => { entries.set(String(key), response.clone()); },
    delete: async (key) => entries.delete(String(key)),
    keys: async () => [...entries.keys()].map((url) => ({ url }))
  }) };
}
const track = { id: 'catalog:123', name: 'Música', creator: 'Artista', streamUrl: 'ytmusic:abcdefghijk', playbackType: 'audio', playbackScope: 'full', durationSeconds: 200 };
test('offline metadata keeps original catalog duration and manual identity for replay and undo', async () => {
  const s = store();
  const saved = await s.save({ ...track, manualRecording: true, catalogDurationSeconds: 198 });
  assert.equal(saved.catalogDurationSeconds, 198);
  assert.equal(saved.manualRecording, true);
});
function store(fetchImpl = async () => new Response('audio', { headers: { 'content-type': 'audio/webm', 'content-length': '5' } })) {
  return createOfflineAudioStore({ caches: memoryCaches(), origin: 'http://localhost:3000', fetch: fetchImpl });
}

test('identidade offline usa videoId e não URL assinada ou id do catálogo', () => {
  assert.equal(offlineAudioKey(track), offlineAudioKey({ ...track, id: 'outro', videoId: 'abcdefghijk', streamUrl: 'https://cdn.test/a?expire=1' }));
  assert.equal(offlineAudioKey({ id: 'a', videoId: 'abcdefghijk', playbackType: 'audio', streamUrl: 'https://cdn.test/a?expire=2' }), offlineAudioKey(track));
});

test('baixa faixa explicitamente e reproduz sem nenhuma nova chamada de rede', async () => {
  let calls = 0;
  const s = store(async () => { calls++; return new Response('audio', { headers: { 'content-type': 'audio/webm' } }); });
  await s.save(track);
  const saved = await s.read({ id: track.id });
  assert.equal(await saved.blob.text(), 'audio');
  assert.equal(saved.track.name, track.name);
  assert.equal(calls, 1);
  assert.equal((await s.list()).length, 1);
  assert.equal((await s.usage()).bytes, 5);
});

test('aceita HTTP 206 somente quando contém arquivo completo desde o byte zero', async () => {
  const full = store(async () => new Response('audio', { status: 206, headers: { 'content-type': 'audio/webm', 'content-range': 'bytes 0-4/5' } }));
  await full.save(track);
  const partial = store(async () => new Response('aud', { status: 206, headers: { 'content-type': 'audio/webm', 'content-range': 'bytes 0-2/5' } }));
  await assert.rejects(partial.save(track), /complet/i);
  assert.equal((await partial.list()).length, 0);
});

test('não marca como baixado corpo interrompido ou HTML de erro', async () => {
  await assert.rejects(store(async () => new Response('aud', { headers: { 'content-type': 'audio/webm', 'content-length': '5' } })).save(track), /complet/i);
  await assert.rejects(store(async () => new Response('<html>Erro</html>', { headers: { 'content-type': 'text/html' } })).save(track), /áudio/i);
});

test('não guarda preview, live ou embed como download completo', async () => {
  const s = store();
  for (const change of [{ playbackScope: 'preview' }, { playbackScope: 'partial' }, { isLive: true }, { playbackType: 'spotify-embed' }]) {
    await assert.rejects(s.save({ ...track, ...change }), /completa|direto/i);
  }
});

test('remover download não apaga metadados de biblioteca nem outras faixas', async () => {
  const s = store();
  await s.save(track);
  await s.save({ ...track, id: 'two', streamUrl: 'ytmusic:lmnopqrstuv' });
  await s.remove(track);
  assert.equal(await s.read(track), null);
  assert.equal((await s.list()).length, 1);
  assert.equal(track.name, 'Música');
});

test('metadado preserva a rota estável local ao remover o download', async () => {
  const s = store();
  const saved = await s.save({ ...track, streamUrl: '/api/audio?id=123' });
  assert.equal(saved.streamUrl, '/api/audio?id=123');
});

test('videoId explícito nunca recupera nem remove outra gravação do mesmo catálogo', async () => {
  const s = store();
  await s.save(track);
  const differentRecording = { ...track, streamUrl: 'ytmusic:lmnopqrstuv' };
  assert.equal(await s.read(differentRecording), null);
  assert.equal(await s.remove(differentRecording), false);
  assert.equal((await s.list()).length, 1);
  assert.equal(await (await s.read({ id: track.id })).blob.text(), 'audio');
});

test('sem quota artificial e sem expulsão silenciosa; falha preserva download antigo', async () => {
  const caches = memoryCaches();
  const s = createOfflineAudioStore({ caches, origin: 'http://localhost:3000', fetch: async () => new Response('audio', { headers: { 'content-type': 'audio/webm' } }) });
  await s.save(track);
  const cache = await caches.open();
  cache.put = async () => { throw new DOMException('Full', 'QuotaExceededError'); };
  caches.open = async () => cache;
  await assert.rejects(s.save({ ...track, streamUrl: 'ytmusic:lmnopqrstuv' }), /espaço/i);
  assert.equal((await s.list()).length, 1);
});

test('HTTP 200 com Content-Range parcial não pode virar download completo', async () => {
  const s = store(async () => new Response('aud', { headers: { 'content-type': 'audio/webm', 'content-length': '3', 'content-range': 'bytes 2-4/5' } }));
  await assert.rejects(s.save(track), /complet/i);
});

test('videoId inválido e IDs Bandcamp incompletos são rejeitados antes de chamar a rede', async () => {
  let calls = 0;
  const s = store(async () => { calls++; return new Response('audio', { headers: { 'content-type': 'audio/webm' } }); });
  await assert.rejects(s.save({ ...track, videoId: 'invalid', streamUrl: 'https://cdn.invalid/audio' }), /identidade|videoId/i);
  await assert.rejects(s.save({ ...track, streamUrl: 'bandcamp:12' }), /Bandcamp|identidade/i);
  assert.equal(calls, 0);
});

test('metadado corrompido não derruba a indicação visual de download', () => {
  assert.equal(matchesOfflineAudio({ id: 'same', offlineKey: 'youtube:abcdefghijk' }, { id: 'same', videoId: 'invalid' }), false);
});
