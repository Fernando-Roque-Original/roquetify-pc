import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'node:http';
import { createRoquetifyServer } from '../server.mjs';

const tick = () => new Promise((resolve) => setImmediate(resolve));
async function until(check) {
  const deadline = Date.now() + 1000;
  while (!check() && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 5));
  return check();
}

async function fixture(run, { holdSearch = false, deezer = () => ({ data: [] }) } = {}) {
  const originalFetch = globalThis.fetch;
  let started = 0, aborted = false, previewCalls = 0, release;
  const gate = new Promise((resolve) => { release = resolve; });
  globalThis.fetch = async (input, { signal } = {}) => {
    const url = new URL(input);
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (url.hostname === 'www.googleapis.com') {
      started++;
      if (holdSearch) await new Promise((resolve, reject) => {
        const cancel = () => { aborted = true; reject(new DOMException('Cancelled', 'AbortError')); };
        signal?.addEventListener('abort', cancel, { once: true });
        gate.then(() => { signal?.removeEventListener('abort', cancel); resolve(); });
      });
      return Response.json({ items: [] });
    }
    if (url.hostname === 'api.deezer.com') {
      previewCalls++;
      return Response.json(deezer(url));
    }
    throw new Error('Unexpected fixture provider');
  };
  const server = createRoquetifyServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const clients = [];
  const start = (title, details = {}) => {
    const query = new URLSearchParams({ title, artist: 'Fixture Artist', ...details });
    const client = get(`${origin}/api/music-resolve?${query}`, {
      headers: { 'x-roquetify-youtube-key': 'fixture-key-00000000000000', 'x-roquetify-youtube-direct': 'off' }
    });
    client.on('error', () => {});
    clients.push(client);
    return client;
  };
  try { await run({ start, release, started: () => started, aborted: () => aborted, previewCalls: () => previewCalls }); }
  finally {
    release();
    clients.forEach((client) => client.destroy());
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    await tick();
    globalThis.fetch = originalFetch;
  }
}

test('resolver disconnect cancels the pending upstream instead of leaving an old track working', async () => {
  await fixture(async ({ start, started, aborted }) => {
    const client = start('Resolver disconnect fixture');
    assert.equal(await until(() => started() === 1), true, 'upstream must be pending');
    client.destroy();
    assert.equal(await until(aborted), true, 'client disconnect must reach upstream AbortSignal');
  }, { holdSearch: true });
});

function receive(client) {
  return new Promise((resolve, reject) => {
    client.once('error', reject);
    client.once('response', (response) => {
      const chunks = [];
      response.on('data', (chunk) => chunks.push(chunk));
      response.once('error', reject);
      response.once('end', () => resolve({ status: response.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) }));
    });
  });
}

test('resolver cache distinguishes requested versions and artists even when ISRC is the same', async () => {
  await fixture(async ({ start, previewCalls }) => {
    const isrc = 'USAAA2600001';
    const studio = await receive(start('Cache fixture song', { isrc }));
    assert.equal(studio.status, 200);
    const live = await receive(start('Cache fixture song (Live)', { isrc }));
    assert.equal(live.status, 200);
    assert.equal(live.body.item.name, 'Cache fixture song (Live)', 'studio cache cannot replace requested live version');
    assert.notEqual(live.body.item.id, studio.body.item.id);
    const otherArtist = await receive(start('Cache fixture song', { isrc, artist: 'Other Fixture Artist' }));
    assert.equal(otherArtist.status, 200);
    assert.equal(otherArtist.body.item.creator, 'Other Fixture Artist', 'ISRC cannot erase the requested credit');
    const calls = previewCalls();
    assert.deepEqual((await receive(start('Cache fixture song (Live)', { isrc }))).body, live.body);
    assert.equal(previewCalls(), calls, 'same full identity should still reuse successful cache');
  }, { deezer: (url) => {
    if (url.pathname.startsWith('/track/isrc:')) return { error: { code: 800 } };
    const query = url.searchParams.get('q');
    const live = query.includes('(Live)'), other = query.startsWith('Other Fixture Artist');
    return { data: [{ id: live ? 97102 : other ? 97103 : 97101, title: `Cache fixture song${live ? ' (Live)' : ''}`, artist: { name: other ? 'Other Fixture Artist' : 'Fixture Artist' }, duration: 180, preview: 'https://fixture.test/preview.mp3' }] };
  } });
});

test('a textual preview fallback is not advertised as an ISRC match when the ISRC lookup failed', async () => {
  await fixture(async ({ start }) => {
    const result = await receive(start('Textual confidence fixture', { isrc: 'USAAA2600002' }));
    assert.equal(result.status, 200);
    assert.equal(result.body.item.matchConfidence, 'textual');
    assert.equal(result.body.item.playbackScope, 'preview');
    assert.equal(result.body.item.previewSeconds, 30);
  }, { deezer: (url) => url.pathname.startsWith('/track/isrc:')
    ? { error: { code: 800 } }
    : { data: [{ id: 97201, title: 'Textual confidence fixture', artist: { name: 'Fixture Artist' }, duration: 180, preview: 'https://fixture.test/preview.mp3' }] }
  });
});

test('ISRC metadata cannot replace a requested live recording with studio or another artist', async () => {
  for (const wrongArtist of [false, true]) {
    await fixture(async ({ start }) => {
      const result = await receive(start(`ISRC version fixture${wrongArtist ? '' : ' (Live)'}`, { isrc: wrongArtist ? 'USAAA2600004' : 'USAAA2600003' }));
      assert.equal(result.status, 200);
      assert.equal(result.body.item.id, wrongArtist ? 'deezer:97304' : 'deezer:97302');
      assert.equal(result.body.item.matchConfidence, 'textual');
    }, { deezer: (url) => {
      if (url.pathname.startsWith('/track/isrc:')) return { id: 97301, title: 'ISRC version fixture', artist: { name: wrongArtist ? 'Unrelated Singer' : 'Fixture Artist' }, duration: 180, preview: 'https://fixture.test/studio.mp3' };
      return { data: [{ id: wrongArtist ? 97304 : 97302, title: `ISRC version fixture${wrongArtist ? '' : ' (Live)'}`, artist: { name: 'Fixture Artist' }, duration: 200, preview: 'https://fixture.test/requested.mp3' }] };
    } });
  }
});
