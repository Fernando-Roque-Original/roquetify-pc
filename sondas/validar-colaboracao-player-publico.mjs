// Opt-in public audio integration. Owned, muted Chromium context; no user data.
// Checks real resolution + media progression + EOF, NOT acoustic identity.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const track = { id: 'probe:collaboration-solto', name: 'SOLTO',
  creator: process.argv.includes('--creditos-invertidos') ? 'Coyote Beatz, Hot, Djonga' : 'Djonga, Hot, Coyote Beatz',
  source: 'probe', playbackType: 'youtube-resolve', streamUrl: 'resolve:collaboration-probe', durationSeconds: 220, fullOnly: true };
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(track => {
    localStorage.setItem('roquetify:favorites', JSON.stringify([track]));
    localStorage.setItem('roquetify:autoplay', 'false');
  }, track);
  const page = await context.newPage();
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/music-resolve') {
      assert.equal(url.searchParams.has('manualVideoId'), false);
      assert.equal(url.searchParams.get('artist'), track.creator);
      assert.equal(url.searchParams.get('durationSeconds'), '220');
      return route.continue({ headers: { ...route.request().headers(), 'x-roquetify-youtube-key': '', 'x-roquetify-youtube-direct': 'on' } });
    }
    if (url.pathname === '/api/ytmusic-stream') return route.continue();
    return route.fulfill({ json: { providers: [], items: [], tracks: [], sections: {} } });
  });
  await page.goto(origin + '/#/library');
  await page.waitForFunction(() => window.Spicetify?.Player);
  // Register the response wait before triggering the action (fast responses matter).
  const resolvedResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/music-resolve', { timeout: 30000 });
  const playing = page.evaluate(async id => {
    const audio = document.querySelector('#audio-player');
    audio.muted = true;
    window.collaborationProbe = { ended: false, maxTime: 0, errors: [] };
    audio.addEventListener('error', () => window.collaborationProbe.errors.push(audio.error?.code));
    audio.addEventListener('timeupdate', () => { window.collaborationProbe.maxTime = Math.max(window.collaborationProbe.maxTime, audio.currentTime); });
    audio.addEventListener('ended', () => { window.collaborationProbe.ended = true; });
    await window.Spicetify.Player.playUri(id);
  }, track.id);
  const [response] = await Promise.all([resolvedResponse, playing]);
  assert.equal(response.status(), 200);
  const { item } = await response.json();
  assert.equal(item.videoId, 'Sz9wCiTHauw');
  assert.equal(item.sourceCreator, 'Djonga - Topic');
  assert.equal(item.matchMethod, 'youtube-music-songs');
  await page.waitForFunction(() => !document.querySelector('#audio-player').paused);
  await page.selectOption('#playback-speed', '2');
  const actualRate = await page.evaluate(() => document.querySelector('#audio-player').playbackRate);
  assert.equal(actualRate, 2);
  console.log(JSON.stringify({ stage: 'playing', videoId: item.videoId, sourceCreator: item.sourceCreator,
    requestedArtist: track.creator, catalogDuration: track.durationSeconds, resolvedDuration: item.durationSeconds, playbackRate: actualRate }));
  let failure;
  try { await page.waitForFunction(() => window.collaborationProbe.ended || window.collaborationProbe.errors.length, null, { timeout: 180000 }); }
  catch (error) { failure = error; }
  const result = await page.evaluate(() => ({ ...window.collaborationProbe,
    duration: document.querySelector('#audio-player').duration,
    currentTime: document.querySelector('#audio-player').currentTime,
    playbackRate: document.querySelector('#audio-player').playbackRate,
    paused: document.querySelector('#audio-player').paused,
    readyState: document.querySelector('#audio-player').readyState,
    networkState: document.querySelector('#audio-player').networkState,
    source: document.querySelector('#audio-player').getAttribute('src'),
    manualChoiceSaved: Boolean(localStorage.getItem('roquetify:recording-choices-v1')) }));
  console.log(JSON.stringify({ publicAudio: true, acousticIdentityVerified: false, ...result }));
  if (failure) throw failure;
  assert.deepEqual(result.errors, []);
  assert.equal(result.manualChoiceSaved, false);
  assert.ok(result.ended && result.duration >= 215 && result.maxTime >= 215);
  assert.ok(result.source.includes(item.videoId));
} finally { await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
