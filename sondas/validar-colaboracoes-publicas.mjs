// Opt-in public metadata integration. No audio download, account or secret logs.
// Reference video IDs were observed in the songs catalog on 2026-10-18.
// This is a small compatibility corpus, NOT acoustic identification or general precision.
import assert from 'node:assert/strict';
import { createRoquetifyServer } from '../server.mjs';

const cases = [
  { title: 'SOLTO', artist: 'Djonga, Hot, Coyote Beatz', durationSeconds: 220, expectedVideoId: 'Sz9wCiTHauw' },
  { title: 'Die With A Smile', artist: 'Lady Gaga, Bruno Mars', durationSeconds: 252, expectedVideoId: 'DlFXDl_ROAM' },
  { title: 'A Música Mais Triste do Ano', artist: 'Luiz Lins', durationSeconds: 175, expectedVideoId: 'LtRGr1dgZ-I' }
];
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
const results = [];
try {
  for (const { expectedVideoId, ...query } of cases) {
    const started = performance.now();
    let result;
    try {
      const response = await fetch(`${origin}/api/music-resolve?${new URLSearchParams({ ...query, catalogSource: 'collaboration-public-probe' })}`, {
        headers: { 'x-roquetify-youtube-key': '', 'x-roquetify-youtube-direct': 'on' }, signal: AbortSignal.timeout(25000)
      });
      const { item } = await response.json();
      result = { query, expectedVideoId, status: response.status,
        compatible: Boolean(response.ok && item?.videoId === expectedVideoId && item?.playbackType === 'audio'
          && item?.playbackScope === 'full' && item?.matchMethod === 'youtube-music-songs'
          && Math.abs(Number(item.durationSeconds) - query.durationSeconds) <= Math.max(12, query.durationSeconds * .1)),
        ...(item ? { videoId: item.videoId, sourceTitle: item.sourceTitle, sourceCreator: item.sourceCreator,
          durationSeconds: item.durationSeconds, matchMethod: item.matchMethod } : {}) };
    } catch { result = { query, expectedVideoId, compatible: false, error: 'Metadata request unavailable or timed out' }; }
    result.elapsedMs = Math.round(performance.now() - started);
    results.push(result);
    console.log(JSON.stringify(result));
  }
  console.log(JSON.stringify({ metadataOnly: true, acousticIdentityVerified: false,
    compatible: results.filter(r => r.compatible).length, total: cases.length }));
  assert.ok(results.every(r => r.compatible), 'Inspect catalog/source changes; never silently relax the identity checks');
} finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
