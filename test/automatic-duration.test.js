import test from 'node:test';
import assert from 'node:assert/strict';
import { RemoteMusicService } from '../src/search.js';
import { createRoquetifyServer } from '../server.mjs';

test('automatic resolution sends the catalog duration, not only manual choices', async () => {
  const original = globalThis.fetch;
  let requested;
  globalThis.fetch = async input => {
    requested = new URL(input, 'http://fixture.test');
    return Response.json({ item: { id: 'fixture:resolved' } });
  };
  try {
    await new RemoteMusicService().resolve({ name: 'Fixture', creator: 'Fixture Artist', durationSeconds: 30, catalogDurationSeconds: 180 });
    assert.equal(requested.searchParams.get('durationSeconds'), '180');
  } finally { globalThis.fetch = original; }
});

let fixtureSequence = 0;
async function fixture(run, { api = false, music = false, watch = id => ({ title: 'Duration fixture', author: 'Fixture Artist', lengthSeconds: id === 'short000001' ? '30' : '180' }) } = {}) {
  const original = globalThis.fetch;
  const watched = [];
  let rawSearches = 0;
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (url.hostname === 'music.youtube.com' && url.pathname.endsWith('/search')) {
      if (music === 'stall') await new Promise((_, reject) => options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true }));
      return Response.json(music ? {
      musicResponsiveListItemRenderer: {
        playlistItemData: { videoId: 'music000001' },
        flexColumns: ['Duration fixture', 'Fixture Artist • Album • 3:00'].map(text => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } } }))
      }
    } : {});
    }
    if (url.hostname === 'www.googleapis.com') return Response.json({ items: ['short000001', 'whole000001'].map(id => ({
      id: { videoId: id }, snippet: { title: 'Duration fixture', channelTitle: 'Fixture Artist' }
    })) });
    if (url.hostname === 'www.youtube.com' && url.pathname === '/results') { rawSearches++; return new Response('"videoId":"short000001" "videoId":"whole000001"'); }
    if (url.hostname === 'www.youtube.com' && url.pathname === '/oembed') return Response.json({ title: 'Duration fixture', author_name: 'Fixture Artist' });
    if (url.hostname === 'www.youtube.com' && url.pathname === '/watch') {
      const id = url.searchParams.get('v');
      watched.push(id);
      return new Response('ytInitialPlayerResponse = ' + JSON.stringify({ playabilityStatus: { status: 'OK' }, videoDetails: watch(id) }) + ';');
    }
    if (url.hostname === 'api.deezer.com') return Response.json({ data: [] });
    throw Error('Unexpected fixture request');
  };
  const server = createRoquetifyServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const catalogSource = `duration-fixture-${++fixtureSequence}`;
  const resolve = async (durationSeconds = 180, extra = {}) => {
    const params = new URLSearchParams({ title: 'Duration fixture', artist: 'Fixture Artist', durationSeconds: String(durationSeconds), catalogSource, ...extra });
    const response = await original(origin + '/api/music-resolve?' + params, {
      headers: { 'x-roquetify-youtube-key': api ? 'fixture-key-00000000000000' : '', 'x-roquetify-youtube-direct': api ? 'off' : 'on' }
    });
    return { status: response.status, body: await response.json() };
  };
  try { await run({ resolve, watched, rawSearches: () => rawSearches }); }
  finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    globalThis.fetch = original;
  }
}

test('automatic matching skips a playable thirty-second clip when the catalog asks for three minutes', async () => {
  await fixture(async ({ resolve }) => {
    const result = await resolve(180);
    assert.equal(result.status, 200);
    assert.equal(result.body.item.videoId, 'whole000001', 'availability and matching title cannot prove full recording duration');
    assert.equal(result.body.item.durationSeconds, 180);
    assert.equal(result.body.item.sourceTitle, 'Duration fixture');
    assert.equal(result.body.item.sourceCreator, 'Fixture Artist');
  });
});

test('a cached short recording cannot replace a longer catalog edition with the same title and artist', async () => {
  await fixture(async ({ resolve, watched }) => {
    const short = await resolve(30);
    assert.equal(short.body.item.videoId, 'short000001');
    const full = await resolve(180);
    assert.equal(full.body.item.videoId, 'whole000001', 'cache identity must include requested recording duration');
    const count = watched.length;
    assert.deepEqual(await resolve(180), full);
    assert.equal(watched.length, count, 'the same identity still reuses a validated result');
  });
});

test('YouTube API candidates use the same duration gate and full-audio transport', async () => {
  await fixture(async ({ resolve }) => {
    const result = await resolve(180);
    assert.equal(result.status, 200);
    assert.equal(result.body.item.videoId, 'whole000001');
    assert.equal(result.body.item.durationSeconds, 180);
    assert.equal(result.body.item.playbackType, 'audio');
    assert.equal(result.body.item.streamUrl, 'ytmusic:whole000001');
    assert.equal(result.body.item.playbackScope, 'full');
    assert.equal(result.body.item.truncatedAt, 0);
    assert.equal(result.body.item.sourceCreator, 'Fixture Artist');
  }, { api: true });
});

test('invalid expected duration is rejected before contacting any recording provider', async () => {
  await fixture(async ({ resolve, watched }) => {
    for (const value of ['NaN', 'Infinity', '-1']) {
      const result = await resolve(value);
      assert.equal(result.status, 400, value);
    }
    assert.equal(watched.length, 0);
  });
});

test('fresh playback metadata cannot hide a cover, live stream, unknown duration or different artist behind oEmbed', async () => {
  for (const changed of [
    { title: 'Duration fixture (Cover)' }, { author: 'Different Artist' }, { isLiveContent: true }, { lengthSeconds: '0' },
    { lengthSeconds: '30' }, { title: 'Duration fixture (Live)' }
  ]) {
    await fixture(async ({ resolve }) => {
      const result = await resolve(180);
      assert.equal(result.status, 404, JSON.stringify(changed));
      assert.equal(result.body.item, undefined);
    }, { watch: () => ({ title: 'Duration fixture', author: 'Fixture Artist', lengthSeconds: '180', ...changed }) });
  }
});

test('compatible songs catalog is checked before generic video scraping', async () => {
  await fixture(async ({ resolve, rawSearches }) => {
    const result = await resolve(180);
    assert.equal(result.status, 200);
    assert.equal(result.body.item.videoId, 'music000001');
    assert.equal(result.body.item.matchMethod, 'youtube-music-songs');
    assert.equal(rawSearches(), 0, 'no generic video scraping needed after a verified songs candidate');
  }, { music: true });
});

test('an incompatible fresh songs candidate cannot weaken the generic fallback gate', async () => {
  await fixture(async ({ resolve, rawSearches }) => {
    const result = await resolve(180);
    assert.equal(result.status, 200);
    assert.equal(result.body.item.videoId, 'whole000001');
    assert.equal(result.body.item.matchMethod, 'youtube-video-search');
    assert.ok(rawSearches() > 0);
  }, { music: true, watch: id => ({ title: 'Duration fixture', author: id === 'music000001' ? 'Wrong Artist' : 'Fixture Artist',
    lengthSeconds: id === 'short000001' ? '30' : '180' }) });
});

test('a stalled songs provider times out without cancelling the generic video fallback', async t => {
  const originalTimeout = AbortSignal.timeout;
  t.mock.method(AbortSignal, 'timeout', milliseconds => originalTimeout(milliseconds === 3000 ? 15 : milliseconds));
  await fixture(async ({ resolve, rawSearches }) => {
    const result = await resolve(180);
    assert.equal(result.status, 200);
    assert.equal(result.body.item.videoId, 'whole000001');
    assert.ok(rawSearches() > 0);
  }, { music: 'stall' });
});
