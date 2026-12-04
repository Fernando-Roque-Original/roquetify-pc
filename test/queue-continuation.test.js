import test from 'node:test';
import assert from 'node:assert/strict';
import { createQueueContinuation } from '../src/queue-continuation.mjs';

const seed = { id: 'a', creator: 'Luiz Lins' };
const candidate = { id: 'b', creator: 'Luiz Lins', streamUrl: 'resolve:b', playbackType: 'youtube-resolve' };
test('continuation chooses unplayed same-artist metadata, never preview/live/unrelated', async () => {
  let played;
  const continuation = createQueueContinuation({ search: async () => ({ items: [
    { ...candidate, id: 'preview', playbackScope: 'preview' },
    { ...candidate, id: 'live', isLive: true },
    { ...candidate, id: 'other', creator: 'Other' },
    { ...candidate, id: 'a' }, candidate
  ] }), apply: (item) => { played = item; } });
  await continuation.start(seed, [seed]);
  assert.equal(played.id, 'b');
});
test('cancellation and a newer request prevent stale continuation from playing', async () => {
  let finish, calls = 0;
  const continuation = createQueueContinuation({ search: () => new Promise(r => { finish = r; }), apply: () => { calls++; } });
  const pending = continuation.start(seed, []);
  continuation.cancel();
  finish({ items: [candidate] });
  await pending;
  assert.equal(calls, 0);
});
test('duplicate ended notifications share one request', async () => {
  let finish, requests = 0, plays = 0;
  const continuation = createQueueContinuation({ search: () => { requests++; return new Promise(r => { finish = r; }); }, apply: () => { plays++; } });
  const a = continuation.start(seed, []), b = continuation.start(seed, []);
  finish({ items: [candidate] }); await Promise.all([a, b]);
  assert.equal(requests, 1); assert.equal(plays, 1);
});
