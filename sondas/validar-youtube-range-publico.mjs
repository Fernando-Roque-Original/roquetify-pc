// Opt-in network probe: public recording, ephemeral bytes, no user account.
// Complements the browser EOF probe; signed URLs never appear in output.
import assert from 'node:assert/strict';
import { createRoquetifyServer } from '../server.mjs';

const videoId = 'LtRGr1dgZ-I';
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
try {
  const metadataResponse = await fetch(`${origin}/api/ytmusic-audio?videoId=${videoId}`);
  assert.equal(metadataResponse.status, 200);
  const metadata = await metadataResponse.json();
  const total = Number(new URL(metadata.url).searchParams.get('clen'));
  assert.ok(Number.isSafeInteger(total) && total > 4352);
  assert.equal(metadata.creator, 'Luiz Lins - Topic');
  const results = [];
  let tail;
  for (const [range, from, to] of [
    ['bytes=0-255', 0, 255],
    ['bytes=4096-4351', 4096, 4351],
    ['bytes=-256', total - 256, total - 1],
    [`bytes=${total - 256}-`, total - 256, total - 1]
  ]) {
    const response = await fetch(`${origin}/api/ytmusic-stream?videoId=${videoId}`, {
      headers: { range }, signal: AbortSignal.timeout(90_000)
    });
    assert.equal(response.status, 206, 'source must serve the requested range');
    assert.equal(response.headers.get('content-range'), `bytes ${from}-${to}/${total}`);
    assert.equal(response.headers.get('content-length'), '256');
    assert.match(response.headers.get('content-type'), /^audio\//);
    const bytes = new Uint8Array(await response.arrayBuffer());
    assert.equal(bytes.length, 256);
    if (range === 'bytes=-256') tail = bytes;
    else if (from === total - 256) assert.deepEqual(bytes, tail, 'suffix and equivalent open range must agree byte-for-byte');
    results.push({ range, status: response.status, bytes: bytes.length });
  }
  console.log(JSON.stringify({ ok: true, livePublicSource: true, videoId, sourceTitle: metadata.name,
    sourceCreator: metadata.creator, metadataDuration: metadata.duration, totalBytes: total, results }));
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
