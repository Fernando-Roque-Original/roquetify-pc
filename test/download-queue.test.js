import test from 'node:test';
import assert from 'node:assert/strict';

test('downloads are serialized without imposing a track-count limit', async () => {
  const { createDownloadQueue } = await import('../src/download-queue.mjs');
  const queue = createDownloadQueue(); const order = []; let finish;
  const first = queue.add('a', () => new Promise((resolve) => { order.push('a'); finish = resolve; }));
  const second = queue.add('b', async () => { order.push('b'); return 2; });
  await Promise.resolve();
  assert.deepEqual(order, ['a']);
  finish(1);
  assert.deepEqual(await Promise.all([first, second]), [1, 2]);
  assert.deepEqual(order, ['a', 'b']);
});

test('same pending identity shares a transfer, and one failure does not poison the queue', async () => {
  const { createDownloadQueue } = await import('../src/download-queue.mjs');
  const queue = createDownloadQueue(); let calls = 0;
  const failure = queue.add('a', async () => { calls++; throw new Error('offline'); });
  assert.equal(queue.add('a', () => assert.fail('duplicate transfer')), failure);
  const next = queue.add('b', async () => 'ok');
  await assert.rejects(failure, /offline/);
  assert.equal(await next, 'ok');
  await Promise.resolve();
  assert.equal(queue.size, 0);
  assert.equal(calls, 1);
  assert.equal(await queue.add('a', async () => 'retry'), 'retry');
});
