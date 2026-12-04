// Isolated Chromium + real server/service; synthetic provider metadata and WAV.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createRoquetifyServer } from '../server.mjs';
import { createRecordingCandidates } from '../src/recording-candidates.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const chosenId = 'abcdefghijk', autoId = 'lmnopqrstuv';
const track = { id: 'fixture:choice', name: 'Fixture Song', creator: 'Fixture Artist', source: 'fixture', streamUrl: 'resolve:fixture', playbackType: 'youtube-resolve', durationSeconds: 30 };
const second = { ...track, id: 'fixture:second', name: 'Other Song', playbackType: 'audio', streamUrl: '/api/fixture-audio' };
let delayed = false, resolving = false, unavailable = false, release;
const service = createRecordingCandidates({
  search: async () => [{ videoId: chosenId, title: 'Fixture Song', artist: 'Fixture Artist', duration: 30 }],
  resolveAudio: async () => {
    resolving = true;
    if (delayed) await new Promise(resolve => { release = resolve; });
    if (unavailable) return null;
    return { title: 'Fixture Song', author: 'Fixture Artist - Topic', duration: 30, url: 'https://signed.invalid/secret' };
  }
});
const wav = Buffer.alloc(44 + 16000 * 30);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const server = createRoquetifyServer({ recordingCandidates: service });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(items => { localStorage.setItem('roquetify:favorites', JSON.stringify(items)); }, [track, second]);
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (['/api/music-candidates'].includes(url.pathname) || (url.pathname === '/api/music-resolve' && url.searchParams.has('manualVideoId'))) return route.fallback();
    if (['/api/fixture-audio', '/api/ytmusic-stream'].includes(url.pathname)) return route.fulfill({ contentType: 'audio/wav', body: wav });
    if (url.pathname === '/api/music-resolve') return route.fulfill({ json: { item: { ...track, videoId: autoId, playbackType: 'audio', streamUrl: `ytmusic:${autoId}`, playbackScope: 'full' } } });
    return route.fulfill({ json: { providers: [], items: [], tracks: [], sections: {} } });
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const play = async id => { await page.evaluate(id => window.Spicetify.Player.playUri(id), id); };
  const waitAudio = id => page.waitForFunction(id => document.querySelector('#audio-player').src.includes(id) && !document.querySelector('#audio-player').paused, id);
  await page.goto(origin + '/#/library');
  console.log('stage: boot');
  await page.waitForFunction(() => window.Spicetify?.Player);
  await play(track.id); await waitAudio(autoId);
  console.log('stage: automatic');
  assert.equal(await page.locator('#recording-choose').count(), 1, 'manual selection control missing');
  await page.click('#recording-choose');
  await page.waitForSelector(`[data-recording-video="${chosenId}"]`);
  assert.match(await page.locator('#recording-results').textContent(), /Fixture Song/);
  await page.click(`[data-recording-video="${chosenId}"]`); await waitAudio(chosenId);
  console.log('stage: manual');
  await page.waitForFunction(() => localStorage.getItem('roquetify:recording-choices-v1')?.includes('abcdefghijk'));
  assert.equal(await page.evaluate(() => localStorage.getItem('roquetify:recording-choices-v1').includes('signed.invalid')), false);
  // Download from the catalog row, not the already-resolved player object.
  await page.locator('.library-row').filter({ hasText: 'Fixture Song' }).evaluate(row => row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 450, clientY: 300 })));
  await page.getByRole('menuitem', { name: 'Baixar para ouvir offline', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('está disponível offline.'));
  const saved = await page.evaluate(async () => {
    const cache = await caches.open('roquetify-audio-v1');
    const keys = await cache.keys(), response = keys[0] ? await cache.match(keys[0].url) : null;
    return response ? JSON.parse(decodeURIComponent(response.headers.get('x-roquetify-track'))) : { keys: keys.map(key => key.url), toast: document.querySelector('#toast').textContent };
  });
  assert.equal(saved.videoId, chosenId, 'catalog download must honor chosen recording');
  await page.reload(); await page.waitForFunction(() => window.Spicetify?.Player);
  await play(track.id);
  await page.waitForFunction(() => document.querySelector('#audio-player').src.startsWith('blob:') && !document.querySelector('#audio-player').paused);
  console.log('stage: reload');
  await page.click('#recording-choose'); await page.click('#recording-reset'); await waitAudio(autoId);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:recording-choices-v1')).length), 0);
  console.log('stage: undo');
  await play(track.id); await waitAudio(autoId);
  await page.evaluate(async () => { const cache = await caches.open('roquetify-audio-v1'); for (const key of await cache.keys()) await cache.delete(key); });
  // Stale manual resolution must neither take over the new track nor save a link.
  delayed = true; resolving = false;
  await page.click('#recording-choose'); await page.click(`[data-recording-video="${chosenId}"]`);
  for (let n = 0; n < 100 && !resolving; n++) await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(resolving, true);
  await play(second.id); await waitAudio('fixture-audio'); release(); delayed = false;
  await page.waitForTimeout(100);
  assert.equal(await page.locator('#player-title').textContent(), second.name);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:recording-choices-v1')).length), 0);
  // An unavailable chosen source must not save or silently replace the current.
  await play(track.id); await waitAudio(autoId); unavailable = true;
  await page.click('#recording-choose'); await page.click(`[data-recording-video="${chosenId}"]`);
  await page.waitForFunction(() => document.querySelector('#source-status').textContent.includes('Nenhuma alternativa'));
  assert.ok((await page.locator('#audio-player').getAttribute('src')).includes(autoId));
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:recording-choices-v1')).length), 0);
  assert.deepEqual(errors, []);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click('#source-settings'); await page.click('#recording-choose-mobile');
  await page.waitForSelector(`[data-recording-video="${chosenId}"]`);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#recording-dialog')).opacity === '1');
  await page.screenshot({ path: fileURLToPath(new URL('./recording-choice-mobile.png', import.meta.url)), animations: 'disabled' });
  assert.equal(await page.evaluate(() => document.querySelector('#recording-dialog').getBoundingClientRect().width <= innerWidth), true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.screenshot({ path: fileURLToPath(new URL('./recording-choice-desktop.png', import.meta.url)), animations: 'disabled' });
  console.log(JSON.stringify({ ok: true, checks: ['choose-real-WAV', 'catalog-download-honors-choice', 'reload', 'undo', 'stale-does-not-save', 'unavailable-no-fallback', 'no-signed-url', 'mobile', 'no-browser-errors'] }));
} finally {
  release?.(); await browser?.close(); server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
