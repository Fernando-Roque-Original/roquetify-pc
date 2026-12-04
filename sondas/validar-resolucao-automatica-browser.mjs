// Opt-in real automatic resolution + public audio EOF; isolated, muted, no account.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const track = { id: 'probe:automatic-luiz', name: 'A Música Mais Triste do Ano', creator: 'Luiz Lins',
  source: 'probe', playbackType: 'youtube-resolve', streamUrl: 'resolve:public-probe', durationSeconds: 175, fullOnly: true };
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
  let requestedDuration, resolved;
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/music-resolve') {
      assert.equal(url.searchParams.has('manualVideoId'), false, 'this probe must use automatic resolution');
      requestedDuration = url.searchParams.get('durationSeconds');
      return route.continue({ headers: { ...route.request().headers(), 'x-roquetify-youtube-key': '', 'x-roquetify-youtube-direct': 'on' } });
    }
    if (url.pathname === '/api/ytmusic-stream') return route.continue();
    return route.fulfill({ json: { providers: [], items: [], tracks: [], sections: {} } });
  });
  page.on('response', async response => {
    if (new URL(response.url()).pathname === '/api/music-resolve') resolved = (await response.json()).item;
  });
  await page.goto(origin + '/#/library');
  await page.waitForFunction(() => window.Spicetify?.Player);
  await page.evaluate(async id => {
    const audio = document.querySelector('#audio-player');
    audio.muted = true;
    audio.playbackRate = 2;
    window.automaticProbe = { ended: false, maxTime: 0, errors: [] };
    audio.addEventListener('error', () => window.automaticProbe.errors.push(audio.error?.code));
    audio.addEventListener('timeupdate', () => { window.automaticProbe.maxTime = Math.max(window.automaticProbe.maxTime, audio.currentTime); });
    audio.addEventListener('ended', () => { window.automaticProbe.ended = true; });
    await window.Spicetify.Player.playUri(id);
  }, track.id);
  assert.equal(requestedDuration, '175');
  assert.equal(resolved?.videoId, 'LtRGr1dgZ-I', 'do not silently accept another upload in this regression probe');
  assert.equal(resolved?.matchMethod, 'youtube-music-songs');
  assert.equal(resolved?.sourceCreator, 'Luiz Lins - Topic');
  console.log(JSON.stringify({ stage: 'automatic-resolved', videoId: resolved.videoId, sourceCreator: resolved.sourceCreator, duration: resolved.durationSeconds }));
  await page.waitForFunction(() => window.automaticProbe.ended || window.automaticProbe.errors.length, null, { timeout: 180000 });
  const result = await page.evaluate(() => ({ ...window.automaticProbe,
    duration: document.querySelector('#audio-player').duration,
    source: document.querySelector('#audio-player').getAttribute('src'),
    manualChoiceSaved: Boolean(localStorage.getItem('roquetify:recording-choices-v1')) }));
  console.log(JSON.stringify({ liveAutomaticProbe: true, acousticIdentityVerified: false, requestedDuration,
    videoId: resolved.videoId, sourceTitle: resolved.sourceTitle, sourceCreator: resolved.sourceCreator, playbackRate: 2, ...result }));
  assert.deepEqual(result.errors, []);
  assert.equal(result.manualChoiceSaved, false);
  assert.ok(result.ended && result.duration >= 170 && result.maxTime >= 170);
  assert.ok(result.source.includes(resolved.videoId));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
