import test from 'node:test';
import assert from 'node:assert/strict';
import { esquecerClientId, resolveSoundCloudSegments } from '../src/soundcloud.mjs';
import { createRoquetifyServer } from '../server.mjs';
import { get } from 'node:http';

async function withTrack(track, manifest, run) {
  esquecerClientId();
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    calls.push(url.pathname);
    if (url.host === 'soundcloud.com') return new Response('<script src="https://a-v2.sndcdn.com/assets/test.js"></script>');
    if (url.host === 'a-v2.sndcdn.com') return new Response('{client_id:"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}');
    if (url.pathname === '/tracks/328183318') return Response.json(track);
    if (url.pathname === '/media/test') return Response.json({ url: 'https://playback.soundcloud.cloud/test.m3u8' });
    if (url.pathname === '/test.m3u8') return new Response(manifest);
    throw new Error('Unexpected request');
  };
  try { await run(calls); } finally { globalThis.fetch = original; esquecerClientId(); }
}

function trackWith(transcodings, overrides = {}) {
  return { id: 328183318, duration: 175023, title: 'A Música Mais Triste do Ano',
    user: { username: 'Luiz Lins' }, streamable: true, policy: 'ALLOW',
    media: { transcodings }, ...overrides };
}

function transcoding(protocol = 'hls', overrides = {}) {
  return { preset: 'aac_160k', format: { protocol, mime_type: 'audio/mp4' },
    url: 'https://api-v2.soundcloud.com/media/test', ...overrides };
}

test('reports encrypted-only SoundCloud track without requesting protected media', async () => {
  const track = trackWith([transcoding('cbc-encrypted-hls'), transcoding('ctr-encrypted-hls')]);
  await withTrack(track, '', async (calls) => {
    await assert.rejects(resolveSoundCloudSegments('328183318'), error =>
      error.code === 'SOUNDCLOUD_ENCRYPTED_ONLY' && !/https?:\/\//.test(error.message));
    assert.equal(calls.includes('/media/test'), false);
  });
});

test('refuses preview-only transcodings before requesting media', async () => {
  await withTrack(trackWith([transcoding('hls', { snipped: true, duration: 30000 })]), '', async (calls) => {
    await assert.rejects(resolveSoundCloudSegments('328183318'), { code: 'SOUNDCLOUD_PREVIEW_ONLY' });
    assert.equal(calls.includes('/media/test'), false);
  });
});

test('HTTP preflight reports encrypted-only capability without returning media URLs', async () => {
  await withTrack(trackWith([transcoding('cbc-encrypted-hls')]), '', async () => {
    const server = createRoquetifyServer();
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    try {
      const result = await new Promise((resolve, reject) => get(`http://127.0.0.1:${server.address().port}/api/soundcloud-status?trackId=328183318`, res => {
        let body = ''; res.setEncoding('utf8'); res.on('data', chunk => { body += chunk; });
        res.on('end', () => resolve({ status: res.statusCode, body: JSON.parse(body) }));
      }).on('error', reject));
      assert.equal(result.status, 422);
      assert.equal(result.body.code, 'SOUNDCLOUD_ENCRYPTED_ONLY');
      assert.doesNotMatch(JSON.stringify(result.body), /https?:\/\//);
    } finally { server.closeAllConnections(); await new Promise(r => server.close(r)); }
  });
});
