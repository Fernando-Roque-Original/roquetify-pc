// Opt-in live validation of one selected public recording, not part of npm test.
// Isolated profile, muted 2x playback, no persistent media download or user account.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
import { RECORDING_CHOICES_KEY, recordingIdentity } from '../src/recording-choice.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const track = { id: 'probe:luiz-lins', name: 'A Música Mais Triste do Ano', creator: 'Luiz Lins', source: 'probe', playbackType: 'youtube-resolve', streamUrl: 'resolve:probe', durationSeconds: 175, fullOnly: true };
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  const query = new URLSearchParams({ title: track.name, artist: track.creator, durationSeconds: '175' });
  const response = await fetch(`${origin}/api/music-candidates?${query}`);
  assert.equal(response.status, 200);
  const candidates = (await response.json()).items;
  const choice = candidates.find(item => item.videoId === 'LtRGr1dgZ-I');
  assert.ok(choice, 'previously observed Topic recording must still be offered; do not silently substitute');
  query.set('manualVideoId', choice.videoId);
  const resolvedResponse = await fetch(`${origin}/api/music-resolve?${query}`);
  assert.equal(resolvedResponse.status, 200);
  const resolved = (await resolvedResponse.json()).item;
  assert.equal(resolved.sourceCreator, 'Luiz Lins - Topic');
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(({ track, key, identity, choice }) => {
    localStorage.setItem('roquetify:favorites', JSON.stringify([track]));
    localStorage.setItem('roquetify:autoplay', 'false');
    localStorage.setItem(key, JSON.stringify([{ identity, choice }]));
  }, { track, key: RECORDING_CHOICES_KEY, identity: recordingIdentity(track), choice });
  const page = await context.newPage();
  await page.route('**/api/providers', route => route.fulfill({ json: { providers: [] } }));
  await page.goto(origin + '/#/library'); await page.waitForFunction(() => window.Spicetify?.Player);
  await page.evaluate(async id => {
    const audio = document.querySelector('#audio-player'); audio.muted = true; audio.playbackRate = 2;
    window.recordingLiveProbe = { ended: false, maxTime: 0, errors: [] };
    audio.addEventListener('error', () => window.recordingLiveProbe.errors.push(audio.error?.code));
    audio.addEventListener('timeupdate', () => { window.recordingLiveProbe.maxTime = Math.max(window.recordingLiveProbe.maxTime, audio.currentTime); });
    audio.addEventListener('ended', () => { window.recordingLiveProbe.ended = true; });
    await window.Spicetify.Player.playUri(id);
  }, track.id);
  await page.waitForFunction(() => window.recordingLiveProbe.ended || window.recordingLiveProbe.errors.length, null, { timeout: 180000 });
  const result = await page.evaluate(() => ({ ...window.recordingLiveProbe, duration: document.querySelector('#audio-player').duration, source: document.querySelector('#audio-player').getAttribute('src') }));
  console.log(JSON.stringify({ publicLiveProbe: true, videoId: choice.videoId, sourceTitle: resolved.sourceTitle, sourceCreator: resolved.sourceCreator, metadataDuration: resolved.durationSeconds, playbackRate: 2, ...result }));
  assert.deepEqual(result.errors, []);
  assert.ok(result.ended && result.duration >= 170 && result.maxTime >= 170);
  assert.ok(result.source.includes(choice.videoId));
} finally {
  await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
