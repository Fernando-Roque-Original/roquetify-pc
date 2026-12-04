// Opt-in: real public metadata only. No audio download or account credentials.
// Pinned metadata IDs are regression references, not independently verified masters.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRoquetifyServer } from '../server.mjs';
const { samples } = JSON.parse(await readFile(new URL('../test/fixtures/creditos-publicos-20261018.json', import.meta.url), 'utf8'));
assert.ok(samples.length > 0);
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
try {
  for (const sample of samples) {
    const query = { title: sample.name, artist: [...sample.artistNames].reverse().join(', '), durationSeconds: sample.durationSeconds };
    const started = performance.now();
    let result;
    try {
      const response = await fetch(`${origin}/api/music-resolve?${new URLSearchParams({ ...query, catalogSource: 'reordered-credit-public-probe' })}`, {
        headers: { 'x-roquetify-youtube-key': '', 'x-roquetify-youtube-direct': 'on' }, signal: AbortSignal.timeout(25000)
      });
      const { item } = await response.json();
      result = { query, expectedVideoId: sample.videoId, status: response.status,
        compatible: Boolean(response.ok && item?.videoId === sample.videoId && item?.creator === query.artist
          && item?.playbackType === 'audio' && item?.playbackScope === 'full' && item?.matchMethod === 'youtube-music-songs'
          && Math.abs(Number(item.durationSeconds) - query.durationSeconds) <= Math.max(12, query.durationSeconds * .1)),
        ...(item ? { videoId: item.videoId, sourceTitle: item.sourceTitle, sourceCreator: item.sourceCreator,
          durationSeconds: item.durationSeconds, matchMethod: item.matchMethod } : {}) };
    } catch { result = { query, expectedVideoId: sample.videoId, compatible: false, error: 'Metadata unavailable or timed out' }; }
    result.elapsedMs = Math.round(performance.now() - started);
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log(JSON.stringify({ metadataOnly: true, acousticIdentityVerified: false,
    compatible: results.filter(r => r.compatible).length, total: results.length }));
  assert.ok(results.every(r => r.compatible), 'Inspect source/edition changes; never silently replace the expected recording');
} finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
