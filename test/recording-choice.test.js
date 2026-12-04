import test from 'node:test';
import assert from 'node:assert/strict';

const module = await import('../src/recording-choice.mjs').catch(error => {
  if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error;
  return {};
});
const track = { id: 'spotify:fixture', name: 'Fixture Song', creator: 'Fixture Artist', source: 'spotify', isrc: 'BRXXX2600001', durationSeconds: 180 };
const candidate = { videoId: 'abcdefghijk', name: 'Fixture Song', creator: 'Fixture Artist - Topic', durationSeconds: 181, streamUrl: 'https://signed.invalid/secret' };
function storage() {
  const entries = new Map();
  return { getItem: key => entries.get(key) ?? null, setItem: (key, value) => entries.set(key, value) };
}

test('manual recording survives a fresh store without retaining signed URLs', () => {
  assert.equal(typeof module.createRecordingChoiceStore, 'function', 'manual recording store is not implemented');
  const data = storage();
  module.createRecordingChoiceStore(data).save(track, candidate);
  const choice = module.createRecordingChoiceStore(data).get(track);
  assert.equal(choice.videoId, candidate.videoId);
  assert.equal(JSON.stringify(choice).includes('signed.invalid'), false);
  assert.equal(module.createRecordingChoiceStore(data).get({ ...track, name: 'Fixture Song (Live)' }), null);
  assert.equal(module.createRecordingChoiceStore(data).get({ ...track, creator: 'Another Artist' }), null);
  assert.equal(module.createRecordingChoiceStore(data).get({ ...track, id: 'spotify:another' }), null);
});

test('choice retains catalog identity but changes offline identity; undo removes manual routing', () => {
  assert.equal(typeof module.withRecordingChoice, 'function', 'choice is not connected to playback');
  const chosen = module.withRecordingChoice(track, candidate);
  assert.equal(chosen.id, track.id);
  assert.equal(chosen.videoId, candidate.videoId);
  assert.equal(chosen.playbackType, 'youtube-resolve');
  assert.equal(module.recordingIdentity(chosen), module.recordingIdentity(track));
  const automatic = module.withRecordingChoice({ ...chosen, durationSeconds: 181 }, null);
  assert.equal(automatic.videoId, '');
  assert.equal(automatic.manualRecording, false);
  assert.equal(automatic.durationSeconds, 180);
  assert.equal(module.recordingIdentity(automatic), module.recordingIdentity(track));
});

test('corrupted choices cannot be overwritten by save or undo', () => {
  const data = storage(); data.setItem(module.RECORDING_CHOICES_KEY, '{broken');
  const store = module.createRecordingChoiceStore(data);
  assert.equal(store.get(track), null);
  assert.throws(() => store.save(track, candidate));
  assert.throws(() => store.remove(track));
  assert.equal(data.getItem(module.RECORDING_CHOICES_KEY), '{broken');
});
