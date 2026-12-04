// Opt-in: public metadata only; no audio download, user account or signed URL logs.
// This measures textual/source/duration compatibility, NOT acoustic identity.
import assert from 'node:assert/strict';
import { createRoquetifyServer } from '../server.mjs';

const cases = [
  { title: 'A Música Mais Triste do Ano', artist: 'Luiz Lins', durationSeconds: 175 },
  { title: 'Blinding Lights', artist: 'The Weeknd', durationSeconds: 203 },
  { title: 'Arde Outra Vez', artist: 'Thalles Roberto', durationSeconds: 430 }
];
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
try {
  for (const query of cases) {
    const started = performance.now();
    let result;
    try {
      const response = await fetch(`${origin}/api/music-resolve?${new URLSearchParams({ ...query, catalogSource: 'public-metadata-probe' })}`, {
        headers: { 'x-roquetify-youtube-key': '', 'x-roquetify-youtube-direct': 'on' }, signal: AbortSignal.timeout(25_000)
      });
      const payload = await response.json();
      const item = payload.item;
      const compatible = response.ok && item?.playbackScope === 'full' && item?.playbackType === 'audio'
        && Math.abs(Number(item.durationSeconds) - query.durationSeconds) <= Math.max(12, query.durationSeconds * .1);
      result = { query, status: response.status, compatible: Boolean(compatible),
        ...(item ? { videoId: item.videoId, sourceTitle: item.sourceTitle, sourceCreator: item.sourceCreator,
          durationSeconds: item.durationSeconds, playbackScope: item.playbackScope, matchConfidence: item.matchConfidence, matchMethod: item.matchMethod }
          : { error: payload.error ?? 'No candidate' }) };
    } catch { result = { query, compatible: false, error: 'Public provider request failed or timed out' }; }
    result.elapsedMs = Math.round(performance.now() - started);
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log(JSON.stringify({ liveMetadataOnly: true, acousticIdentityVerified: false,
    compatible: results.filter(result => result.compatible).length, total: cases.length }));
  assert.ok(results.every(result => result.compatible), 'inspect reported public metadata failures; never silently relax identity gates');
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
