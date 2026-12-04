import test from 'node:test';
import assert from 'node:assert/strict';
import { createOfflineAudioStore } from '../src/offline-audio.mjs';

const origin = 'http://localhost:3000';
const track = { id: 'catalog:1', name: 'Original', streamUrl: 'ytmusic:abcdefghijk', playbackType: 'audio', playbackScope: 'full' };
const audio = () => new Response('audio', { headers: { 'content-type': 'audio/webm' } });
function fixture(fetch = async () => audio()) {
  const entries = new Map();
  const cache = {
    match: async (key) => entries.get(String(key))?.clone(),
    put: async (key, response) => { entries.set(String(key), response.clone()); },
    delete: async (key) => entries.delete(String(key)),
    keys: async () => [...entries.keys()].map((url) => ({ url }))
  };
  return { entries, store: createOfflineAudioStore({ caches: { open: async () => cache }, fetch, origin }) };
}

test('corrupt metadata is quarantined from listing and playback without deleting data', async () => {
  const { entries, store } = fixture();
  await store.save(track);
  const [url, response] = [...entries][0];
  const headers = new Headers(response.headers);
  headers.set('x-roquetify-track', encodeURIComponent('null'));
  entries.set(url, new Response('audio', { headers }));
  assert.deepEqual(await store.list(), []);
  assert.equal(await store.read(track), null);
  assert.equal(entries.size, 1);
});

test('invalid byte counts and mismatched offline identity never enter usage or playback', async () => {
  const { entries, store } = fixture();
  const saved = await store.save(track);
  const [url, response] = [...entries][0];
  for (const changes of [{ offlineBytes: '5' }, { offlineBytes: -5 }, { offlineKey: 'youtube:lmnopqrstuv' }, { playbackScope: 'preview' }]) {
    const headers = new Headers(response.headers);
    headers.set('x-roquetify-track', encodeURIComponent(JSON.stringify({ ...saved, ...changes })));
    entries.set(url, new Response('audio', { headers }));
    assert.deepEqual(await store.list(), []);
    assert.deepEqual(await store.usage(), { count: 0, bytes: 0 });
    assert.equal(await store.read(track), null);
  }
  assert.equal(entries.size, 1);
});

test('a damaged cached audio body is not returned as a complete download', async () => {
  const { entries, store } = fixture();
  await store.save(track);
  const [url, response] = [...entries][0];
  entries.set(url, new Response('aud', { headers: response.headers }));
  assert.equal(await store.read(track), null);
  assert.equal(entries.size, 1);
});

test('removing a pending download prevents it from reappearing after the network finishes', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { entries, store } = fixture(async () => { await gate; return audio(); });
  const saving = store.save(track);
  const removing = store.remove(track);
  release();
  await saving;
  assert.equal(await removing, true);
  assert.equal(await store.read(track), null);
  assert.equal(entries.size, 0);
});

test('pending save snapshots the original identity even if the current player object changes', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const { store } = fixture(async () => { await gate; return audio(); });
  const current = { ...track };
  const saving = store.save(current);
  current.streamUrl = 'ytmusic:lmnopqrstuv';
  current.name = 'Different';
  release();
  const saved = await saving;
  assert.equal(saved.name, track.name);
  assert.equal(saved.streamUrl, track.streamUrl);
  assert.equal((await store.read(track)).track.name, track.name);
});

test('invalid source-specific IDs fail before any network request', async () => {
  let calls = 0;
  const { store } = fixture(async () => { calls++; return audio(); });
  for (const streamUrl of ['ytmusic:invalid', 'soundcloud:', 'soundcloud:123/../../x', 'bandcamp:1:2:3']) {
    await assert.rejects(store.save({ ...track, streamUrl }), /identidade|inválid/i);
  }
  assert.equal(calls, 0);
});

test('metadata-only enumeration does not create one live response per downloaded track', async () => {
  let active = 0;
  let peak = 0;
  let stored;
  const cache = {
    put: async (_key, response) => { stored = response; },
    keys: async () => Array.from({ length: 50 }, () => ({ url: `${origin}/__roquetify_offline_audio__/youtube%3Aabcdefghijk` })),
    match: async () => {
      peak = Math.max(peak, ++active);
      await new Promise((resolve) => setTimeout(resolve, 0));
      active--;
      return stored.clone();
    }
  };
  const store = createOfflineAudioStore({ caches: { open: async () => cache }, fetch: async () => audio(), origin });
  await store.save(track);
  assert.equal((await store.list()).length, 50);
  assert.equal(peak, 1);
});
