import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'node:http';
import { createRoquetifyServer } from '../server.mjs';
import { esquecerClientId } from '../src/soundcloud.mjs';

const tick = () => new Promise((resolve) => setImmediate(resolve));
async function until(check, timeout = 500) {
  const deadline = Date.now() + timeout;
  while (!check() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 5));
  return check();
}

async function fixture(run, { holdBody = false, segmentCount = 2, holdSegment = 1, failedSegment = 0, failBody = false } = {}) {
  const originalFetch = globalThis.fetch;
  let segmentStarted = 0;
  let segmentAborted = false;
  let failureEnabled = true;
  let release;
  const segmentGate = new Promise((resolve) => { release = resolve; });
  esquecerClientId();
  globalThis.fetch = async (input, { signal } = {}) => {
    const url = String(input);
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (url === 'https://soundcloud.com/') return new Response('<script src="https://a-v2.sndcdn.com/assets/fixture.js"></script>');
    if (url.includes('/assets/fixture.js')) return new Response('{client_id:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}');
    if (url.includes('/tracks/')) return Response.json({ duration: 20000, media: { transcodings: [{ preset: 'aac_160k', format: { protocol: 'hls', mime_type: 'audio/mp4' }, url: 'https://api-v2.soundcloud.com/fixture-transcoding' }] } });
    if (url.includes('fixture-transcoding')) return Response.json({ url: 'https://fixture.test/playlist' });
    if (url.endsWith('/playlist')) return new Response('#EXTM3U\n#EXT-X-MAP:URI="https://fixture.test/init"\n' + Array.from({ length: segmentCount }, (_, i) => `https://fixture.test/segment-${i + 1}\n`).join(''));
    if (url.endsWith('/init')) return new Response('init');
    if (url.includes('/segment-')) {
      segmentStarted++;
      if (failureEnabled && url.endsWith(`/segment-${failedSegment}`)) {
        if (failBody) return new Response(new ReadableStream({ start(controller) { controller.error(new Error('Fixture interrupted body')); } }));
        return new Response('Fixture failed segment', { status: 502 });
      }
      if (!url.endsWith(`/segment-${holdSegment}`)) return new Response('audio');
      if (holdBody) {
        return new Response(new ReadableStream({
          start(controller) {
            let settled = false;
            const abort = () => {
              if (settled) return;
              settled = true;
              segmentAborted = true;
              controller.error(new DOMException('Cancelled', 'AbortError'));
            };
            signal?.addEventListener('abort', abort, { once: true });
            segmentGate.then(() => {
              signal?.removeEventListener('abort', abort);
              if (settled) return;
              settled = true;
              controller.enqueue(new TextEncoder().encode('audio'));
              controller.close();
            });
          }
        }));
      }
      await new Promise((resolve, reject) => {
        const abort = () => { segmentAborted = true; reject(new DOMException('Cancelled', 'AbortError')); };
        signal?.addEventListener('abort', abort, { once: true });
        segmentGate.then(() => { signal?.removeEventListener('abort', abort); resolve(); });
      });
      return new Response('audio');
    }
    throw new Error(`Unexpected fixture URL: ${url}`);
  };
  const server = createRoquetifyServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  const start = (id) => {
    const request = get(`${base}/api/soundcloud-stream?trackId=${id}`);
    request.on('error', () => {});
    clients.push(request);
    return request;
  };
  try { await run({ start, release, started: () => segmentStarted, aborted: () => segmentAborted, disableFailure: () => { failureEnabled = false; } }); }
  finally {
    release();
    clients.forEach((request) => request.destroy());
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await tick();
    globalThis.fetch = originalFetch;
    esquecerClientId();
  }
}

test('disconnect after HLS resolution aborts the current upstream segment', async () => {
  await fixture(async ({ start, started, aborted }) => {
    const client = start('9001001');
    assert.equal(await until(() => started() === 1), true, 'first segment must be in flight');
    client.destroy();
    assert.equal(await until(aborted), true, 'late disconnect must reach segment fetch signal');
    assert.equal(started(), 1, 'no next segment should start');
  });
});

test('shared download keeps one subscriber alive but aborts when the last subscriber leaves', async () => {
  await fixture(async ({ start, started, aborted }) => {
    const first = start('9001002');
    assert.equal(await until(() => started() === 1), true);
    const second = start('9001002');
    // Wait for the second socket/request to reach the shared download.
    await new Promise((resolve) => setTimeout(resolve, 40));
    first.destroy();
    await new Promise((resolve) => setTimeout(resolve, 30));
    assert.equal(aborted(), false, 'one remaining subscriber still needs the download');
    assert.equal(started(), 1, 'both subscribers must share one upstream segment');
    second.destroy();
    assert.equal(await until(aborted), true, 'the final subscriber must cancel upstream');
  });
});

test('abort during segment body consumption settles without an unhandled server rejection', async () => {
  await fixture(async ({ start, started, aborted }) => {
    const client = start('9001003');
    assert.equal(await until(() => started() === 1), true);
    client.destroy();
    assert.equal(await until(aborted), true);
    await new Promise((resolve) => setTimeout(resolve, 15));
    assert.equal(started(), 1);
  }, { holdBody: true });
});

test('cancellation of the final segment cannot cache the almost complete track', async () => {
  await fixture(async ({ start, started, aborted, release }) => {
    const client = start('9001004');
    assert.equal(await until(() => started() === 20), true);
    client.destroy();
    assert.equal(await until(aborted), true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    release();
    start('9001004').on('response', (response) => response.resume());
    assert.equal(await until(() => started() > 20), true, 'next request must download again, not reuse cancelled partial audio');
  }, { holdSegment: 20, segmentCount: 20 });
});

function receive(request) {
  return new Promise((resolve, reject) => {
    request.once('error', reject);
    request.once('response', (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.once('end', () => resolve({ status: response.statusCode, type: response.headers['content-type'], body: Buffer.concat(chunks).toString() }));
      response.once('error', reject);
    });
  });
}

for (const failBody of [false, true]) {
  test(`one missing segment out of 20 rejects complete audio and cannot poison cache (${failBody ? 'HTTP 200 interrupted body' : 'HTTP 502 segment'})`, async () => {
    await fixture(async ({ start, started, disableFailure }) => {
      const id = failBody ? '9001006' : '9001005';
      const bad = await receive(start(id));
      assert.equal(bad.status, 502, 'an incomplete track must never be advertised as complete audio');
      assert.match(bad.type, /json/);
      assert.ok(JSON.parse(bad.body).error);
      const before = started();
      disableFailure();
      const good = await receive(start(id));
      assert.equal(good.status, 200);
      assert.match(good.type, /audio/);
      assert.ok(started() > before, 'recovery must really fetch missing data instead of serving partial cache');
      assert.equal(good.body, 'init' + 'audio'.repeat(20));
    }, { segmentCount: 20, holdSegment: 0, failedSegment: 10, failBody });
  });
}
