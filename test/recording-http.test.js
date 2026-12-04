import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoquetifyServer } from '../server.mjs';
import { createRecordingCandidates } from '../src/recording-candidates.mjs';

test('HTTP offers candidates and validates an explicit choice without automatic fallback', async () => {
  let calls = 0;
  const recordingCandidates = createRecordingCandidates({
    search: async () => [{ videoId: 'abcdefghijk', title: 'Fixture Song', artist: 'Fixture Artist', duration: 180 }],
    resolveAudio: async () => { calls++; return { title: 'Fixture Song', author: 'Fixture Artist', duration: 180, url: 'https://signed.invalid/secret' }; }
  });
  const server = createRoquetifyServer({ recordingCandidates });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const root = `http://127.0.0.1:${server.address().port}`;
    const params = new URLSearchParams({ title: 'Fixture Song', artist: 'Fixture Artist', durationSeconds: '180' });
    const response = await fetch(`${root}/api/music-candidates?${params}`);
    assert.equal(response.status, 200, 'candidate HTTP endpoint missing');
    assert.equal((await response.json()).items[0].videoId, 'abcdefghijk');
    params.set('manualVideoId', 'abcdefghijk');
    const chosen = await fetch(`${root}/api/music-resolve?${params}`);
    assert.equal(chosen.status, 200);
    assert.equal((await chosen.json()).item.videoId, 'abcdefghijk');
    params.set('title', 'Fixture Song (Live)');
    const mismatch = await fetch(`${root}/api/music-resolve?${params}`);
    assert.equal(mismatch.status, 422);
    assert.match((await mismatch.json()).error, /Nenhuma alternativa/);
    assert.equal(calls, 2, 'manual requests must not use the automatic resolver cache');
  } finally {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
