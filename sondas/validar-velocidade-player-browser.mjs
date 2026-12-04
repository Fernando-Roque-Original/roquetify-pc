// Synthetic WAV and isolated storage. Detects native media-rate resets on src changes.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const wav = Buffer.alloc(44 + 16000 * 30);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const tracks = ['first', 'second'].map(id => ({ id: 'fixture:speed:' + id, name: 'Speed ' + id,
  creator: 'Fixture Artist', type: 'tracks', playbackType: 'audio', streamUrl: '/api/fixture-audio?id=' + id,
  durationSeconds: 30, playbackScope: 'full' }));
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(tracks => localStorage.setItem('roquetify:favorites', JSON.stringify(tracks)), tracks);
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  await page.route('**/api/**', route => new URL(route.request().url()).pathname === '/api/fixture-audio'
    ? route.fulfill({ contentType: 'audio/wav', body: wav }) : route.fulfill({ json: { providers: [], items: [], sections: {} } }));
  await page.goto('http://127.0.0.1:' + server.address().port + '/#/library');
  await page.waitForFunction(() => window.Spicetify?.Player);
  const play = async id => {
    await page.evaluate(id => window.Spicetify.Player.playUri(id), id);
    await page.waitForFunction(() => !document.querySelector('#audio-player').paused);
  };
  await play(tracks[0].id);
  await page.selectOption('#playback-speed', '1.5');
  assert.equal(await page.evaluate(() => document.querySelector('#audio-player').playbackRate), 1.5);
  await play(tracks[1].id);
  const result = await page.evaluate(() => ({ rate: document.querySelector('#audio-player').playbackRate,
    selected: document.querySelector('#playback-speed').value, source: document.querySelector('#audio-player').getAttribute('src') }));
  assert.ok(result.source.includes('id=second'));
  assert.equal(result.selected, '1.5');
  assert.equal(result.rate, 1.5, 'new media must keep the speed selected in the UI');
  console.log(JSON.stringify({ synthetic: true, checks: ['speed-after-source-change'], ...result }));
} finally { await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
