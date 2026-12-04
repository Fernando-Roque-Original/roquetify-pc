import test from 'node:test';
import assert from 'node:assert/strict';

const moduleUrl = new URL('../src/playback-control.mjs', import.meta.url);
const load = () => import(moduleUrl);

test('a new playback intent aborts the prior request and invalidates late results', async () => {
  const { createPlaybackRequestGate } = await load();
  const gate = createPlaybackRequestGate();
  const first = gate.begin();
  assert.equal(first.isCurrent(), true);
  const second = gate.begin();
  assert.equal(first.signal.aborted, true);
  assert.equal(first.isCurrent(), false);
  assert.equal(second.isCurrent(), true);
  gate.cancel();
  assert.equal(second.signal.aborted, true);
  assert.equal(second.isCurrent(), false);
});

test('seek bursts preview immediately but perform only the latest seek per scheduled frame', async () => {
  const { createSeekController } = await load();
  const frames = new Map(); let next = 0; const seeks = []; const previews = []; let saves = 0;
  const seek = createSeekController({
    duration: () => 30, seek: (value) => seeks.push(value), preview: (value) => previews.push(value),
    commit: () => saves++, schedule: (fn) => { frames.set(++next, fn); return next; }, cancel: (id) => frames.delete(id)
  });
  for (let i = 0; i < 90; i++) seek.request(i);
  assert.equal(frames.size, 1);
  assert.equal(previews.length, 90);
  assert.deepEqual(seeks, []);
  [...frames.values()][0](); frames.clear();
  assert.deepEqual(seeks, [30]);
  assert.equal(saves, 1);
  assert.equal(seek.pending, false);
});

test('pointer scrubbing does not seek until released, and cancel discards a stale track target', async () => {
  const { createSeekController } = await load();
  const seeks = []; const frames = new Map(); let next = 0;
  const control = createSeekController({ duration: () => 90, seek: (v) => seeks.push(v), schedule: (fn) => { frames.set(++next, fn); return next; }, cancel: (id) => frames.delete(id) });
  control.begin();
  control.request(15); control.request(45);
  assert.equal(frames.size, 0);
  assert.equal(control.pending, true);
  control.end();
  assert.deepEqual(seeks, [45]);
  control.request(75);
  control.cancel();
  assert.equal(frames.size, 0);
  control.flush();
  assert.deepEqual(seeks, [45]);
});

test('invalid seek targets and unknown duration never reach the media adapter', async () => {
  const { createSeekController, clampSeekTarget } = await load();
  for (const invalid of [NaN, Infinity, -Infinity, '20', null]) assert.equal(clampSeekTarget(invalid, 90), null);
  assert.equal(clampSeekTarget(12, 0), null);
  assert.equal(clampSeekTarget(12, Infinity), null);
  assert.equal(clampSeekTarget(-2, 90), 0);
  assert.equal(clampSeekTarget(120, 90), 90);
  const controller = createSeekController({ duration: () => 0, seek: () => assert.fail('invalid seek'), schedule: () => assert.fail('invalid schedule') });
  assert.equal(controller.request(5), false);
});

test('timed lyrics find the last active timestamp without visiting every line', async () => {
  const { activeTimedLineIndex } = await load();
  let reads = 0;
  const lines = Array.from({ length: 10000 }, (_, i) => ({ get time() { reads++; return i * 2; } }));
  assert.equal(activeTimedLineIndex(lines, 15302), 7651);
  assert.ok(reads < 20, `binary lookup should not scan ${reads} timestamps`);
  assert.equal(activeTimedLineIndex([{ time: 1 }, { time: 1 }, { time: 3 }], 1), 1);
  assert.equal(activeTimedLineIndex(lines, -1), -1);
  assert.equal(activeTimedLineIndex([], 1), -1);
});
