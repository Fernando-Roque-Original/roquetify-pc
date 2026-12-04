// Sonda determinística: Chromium real + CacheStorage + SW + WAV local.
// Não usa credenciais nem serviços musicais externos.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const app = new URL('../', import.meta.url);
const wav = Buffer.alloc(44 + 16000);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(16000, 40);
let audioRequests = 0;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path.startsWith('/api/')) {
    if (path === '/api/fixture-audio') { audioRequests++; res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': wav.length }); return res.end(wav); }
    res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ providers: [], items: [], tracks: [], sections: {} }));
  }
  if (path.includes('..')) { res.writeHead(400); return res.end(); }
  try {
    const data = await readFile(new URL(`.${path === '/' ? '/index.html' : path}`, app));
    const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
    res.writeHead(200, { 'content-type': mime[extname(path)] || (path === '/' ? 'text/html' : 'application/octet-stream') }); res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const base = `http://127.0.0.1:${server.address().port}`;
  await page.goto(`${base}/#/library`);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  const restrictedImports = await page.evaluate(async () => {
    const { createOfflineAudioStore } = await import('/src/offline-audio.mjs');
    const { exportPlaylistData, parsePlaylistImport } = await import('/src/playlist-import.mjs');
    const store = createOfflineAudioStore();
    const cases = [
      { playbackScope: 'partial' }, { playbackScope: 'preview' },
      { playbackScope: 'live' }, { isLive: true },
      { truncatedAt: 1000 }, { previewSeconds: 30 }
    ];
    const result = [];
    for (const restriction of cases) {
      const original = { id: 'youtube:abcdefghijk', videoId: 'abcdefghijk', name: 'Restrita sintética', creator: 'Roquetify', source: 'youtube-music', streamUrl: 'ytmusic:abcdefghijk', playbackType: 'audio', ...restriction };
      const restored = parsePlaylistImport(exportPlaylistData({ name: 'Fixture restrita', tracks: [original] })).tracks[0];
      let rejected = false;
      try { await store.save(restored); } catch (error) { rejected = /apenas para faixa completa/.test(error.message); }
      result.push({ restriction, preserved: Object.entries(restriction).every(([key, value]) => restored[key] === value), rejected });
    }
    return { cases: result, cached: (await store.list()).length };
  });
  assert.equal(restrictedImports.cases.length, 6);
  assert.ok(restrictedImports.cases.every(({ preserved, rejected }) => preserved && rejected), JSON.stringify(restrictedImports));
  assert.equal(restrictedImports.cached, 0, 'importação restrita não pode gravar áudio como full');
  assert.equal(audioRequests, 0, 'restrições devem ser verificadas antes da rede');
  await page.evaluate(async () => {
    const { createOfflineAudioStore } = await import('/src/offline-audio.mjs');
    await createOfflineAudioStore().save({ id: 'fixture:offline', name: 'Faixa de teste offline', creator: 'Roquetify', source: 'fixture', streamUrl: '/api/fixture-audio', playbackType: 'audio', playbackScope: 'full', durationSeconds: 1 });
  });
  await context.addInitScript(() => {
    localStorage.setItem('roquetify:playback-session', JSON.stringify({ version: 1, currentTrack: { id: 'fixture:offline', name: 'Faixa de teste offline', creator: 'Roquetify', source: 'fixture', streamUrl: '/api/fixture-audio', playbackType: 'audio', playbackScope: 'full', durationSeconds: 1 }, position: 0.25 }));
  });
  await context.setOffline(true);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#offline-summary')?.textContent.startsWith('1 baixadas'));
  await page.click('#player-toggle');
  await page.waitForFunction(() => document.querySelector('#audio-player').src.startsWith('blob:') && document.querySelector('#audio-player').currentTime >= 0.25, null, { timeout: 2500 });
  await page.evaluate(() => document.querySelector('#audio-player').pause());
  await page.click('#offline-filter');
  await page.getByRole('button', { name: 'Ouvir', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#audio-player').currentTime > 0);
  const playback = await page.evaluate(() => ({ src: document.querySelector('#audio-player').src, duration: document.querySelector('#audio-player').duration, currentTime: document.querySelector('#audio-player').currentTime }));
  assert.ok(playback.src.startsWith('blob:'));
  assert.equal(playback.duration, 1);
  assert.equal(audioRequests, 1, 'nenhum segundo download deve ocorrer offline');
  assert.deepEqual(errors, []);
  await page.click('#lyrics-toggle');
  await page.click('#lyrics-advance');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:lyrics-offsets:v1'))['fixture:offline']), 0.5);
  await page.locator('#lyrics-content').dispatchEvent('wheel');
  assert.equal(await page.getAttribute('#lyrics-follow', 'aria-pressed'), 'false');
  await page.click('#lyrics-follow');
  assert.equal(await page.getAttribute('#lyrics-follow', 'aria-pressed'), 'true');
  await page.click('#lyrics-close');
  await page.getByRole('button', { name: 'Remover download', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#offline-summary').textContent.startsWith('0 baixadas'));
  console.log(JSON.stringify({ ok: true, restrictedImports, offlineReload: true, restoredResume: true, lyricsOffsetSaved: true, lyricsFollowControl: true, blobPlayback: playback, audioRequests, errors, removal: true }));
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
