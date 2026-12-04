// Opt-in live probe: public metadata and normal playback, no protected SoundCloud
// media, credentials or persistent downloads. Not part of npm test.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  const response = await fetch(origin + '/api/music-resolve?' + new URLSearchParams({ title: 'A Música Mais Triste do Ano', artist: 'Luiz Lins', catalogSource: 'soundcloud' }));
  const { item } = await response.json();
  assert.equal(response.status, 200);
  assert.equal(item.playbackScope, 'full');
  assert.equal(item.streamUrl, 'ytmusic:' + item.videoId);
  const metadata = await (await fetch('https://www.youtube.com/oembed?' + new URLSearchParams({ format: 'json', url: `https://www.youtube.com/watch?v=${item.videoId}` }))).json();
  assert.match(metadata.title.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), /Luiz Lins.*Musica Mais Triste do Ano/i);
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(track => { localStorage.setItem('roquetify:favorites', JSON.stringify([track])); localStorage.setItem('roquetify:autoplay', 'false'); }, { ...item, durationSeconds: 175 });
  await context.route('**/api/providers', route => route.fulfill({ json: { providers: [] } }));
  const page = await context.newPage();
  await page.goto(origin + '/#/library');
  await page.waitForFunction(() => window.Spicetify?.Player);
  await page.evaluate(async id => {
    const audio = document.querySelector('#audio-player');
    audio.muted = true; audio.playbackRate = 2;
    window.liveProbe = { errors: [], ended: false, maxTime: 0 };
    audio.addEventListener('error', () => window.liveProbe.errors.push(audio.error?.code));
    audio.addEventListener('timeupdate', () => { window.liveProbe.maxTime = Math.max(window.liveProbe.maxTime, audio.currentTime); });
    audio.addEventListener('ended', () => { window.liveProbe.ended = true; });
    await window.Spicetify.Player.playUri(id);
  }, item.id);
  await page.waitForFunction(() => window.liveProbe.ended || window.liveProbe.errors.length, null, { timeout: 180000 });
  const result = await page.evaluate(() => ({ ...window.liveProbe, duration: document.querySelector('#audio-player').duration, source: document.querySelector('#player-artist').textContent }));
  console.log(JSON.stringify({ publicLiveProbe: true, videoId: item.videoId, uploader: metadata.author_name, expectedSeconds: 175, playbackRate: 2, ...result }));
  assert.deepEqual(result.errors, []);
  assert.ok(result.ended && result.maxTime >= 170 && result.duration >= 170);
} finally { await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
