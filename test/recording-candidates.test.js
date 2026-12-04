import test from 'node:test';
import assert from 'node:assert/strict';

const module = await import('../src/recording-candidates.mjs').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {};
});
const wanted = { title: 'Fixture Song', artist: 'Fixture Artist', durationSeconds: 180 };
const song = { videoId: 'abcdefghijk', title: 'Fixture Song', artist: 'Fixture Artist', duration: 181 };

test('candidate list keeps true source metadata and excludes wrong editions and short audio', async () => {
  assert.equal(typeof module.createRecordingCandidates, 'function', 'recording candidates service is not implemented');
  const service = module.createRecordingCandidates({ search: async () => [song,
    { ...song, videoId: 'lmnopqrstuv', title: 'Fixture Song (Live)' },
    { ...song, videoId: '12345678901', duration: 30 },
    { ...song, videoId: '12345678902', artist: 'Unrelated Singer' }
  ] });
  const result = await service.list(wanted);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, song.title);
  assert.equal(result[0].creator, song.artist);
  assert.equal(result[0].durationSeconds, 181);
  assert.equal(result[0].streamUrl, undefined, 'listing must not acquire signed audio');
});

test('chosen video is revalidated from fresh audio metadata and never exposes its signed URL', async () => {
  const service = module.createRecordingCandidates({ resolveAudio: async videoId => ({
    videoId, title: 'Fixture Song', author: 'Fixture Artist - Topic', duration: 181,
    url: 'https://signed.invalid/secret', isLive: false
  }) });
  assert.equal(typeof service.resolve, 'function', 'manual resolve is not implemented');
  const result = await service.resolve({ ...wanted, videoId: song.videoId });
  assert.equal(result.videoId, song.videoId);
  assert.equal(result.streamUrl, `ytmusic:${song.videoId}`);
  assert.equal(result.playbackScope, 'full');
  assert.equal(result.truncatedAt, 0, 'fresh full source must clear previous truncation flags');
  assert.equal(result.previewSeconds, 0);
  assert.equal(result.sourceTitle, 'Fixture Song');
  assert.equal(JSON.stringify(result).includes('signed.invalid'), false);
});

test('saved choice rejects unavailable, live, cover, wrong artist, short or unknown duration without search fallback', async () => {
  const valid = { title: 'Fixture Song', author: 'Fixture Artist', duration: 180, url: 'https://signed.invalid/secret' };
  for (const audio of [null, { ...valid, isLive: true }, { ...valid, title: 'Fixture Song (Cover)' },
    { ...valid, author: 'Another Singer' }, { ...valid, duration: 30 }, { ...valid, duration: 0 },
    { ...valid, playbackScope: 'partial' }, { ...valid, title: 'Fixture Song (Live)' }]) {
    const service = module.createRecordingCandidates({ search: () => assert.fail('must not fallback'), resolveAudio: async () => audio });
    await assert.rejects(service.resolve({ ...wanted, videoId: song.videoId }), /Nenhuma alternativa/);
  }
});

test('cancelled provider results cannot produce candidate list or selected audio', async () => {
  const controller = new AbortController();
  const service = module.createRecordingCandidates({
    search: async () => { controller.abort(); return [song]; },
    resolveAudio: async () => { controller.abort(); return { title: 'Fixture Song', author: 'Fixture Artist', duration: 180, url: 'https://signed.invalid' }; }
  });
  await assert.rejects(service.list(wanted, controller.signal), { name: 'AbortError' });
  await assert.rejects(service.resolve({ ...wanted, videoId: song.videoId }, controller.signal), { name: 'AbortError' });
});
