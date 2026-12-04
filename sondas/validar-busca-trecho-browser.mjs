// API real + Chromium; catálogos upstream sintéticos. Nenhuma conta ou letra externa.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const originalFetch = globalThis.fetch, originalKey = process.env.MUSIXMATCH_API_KEY;
delete process.env.MUSIXMATCH_API_KEY;
globalThis.fetch = async input => {
  const url = new URL(input);
  if (url.hostname === 'lrclib.net') return Response.json({ id: 866099, trackName: 'Canção Confirmada', artistName: 'Artista',
    plainLyrics: 'a nossa memória continua acesa', duration: 175 });
  if (url.hostname === 'music.youtube.com') return Response.json({ musicResponsiveListItemRenderer: {
    playlistItemData: { videoId: 'fixture0001' }, flexColumns: ['Canção Sugerida', 'Artista • Álbum • 3:00'].map(text =>
      ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text }] } } })) } });
  if (url.hostname === 'api.audius.co' && url.pathname === '/') return Response.json({ data: ['https://api.audius.co'] });
  return Response.json({ data: [], items: [], results: [], recordings: [], response: { docs: [] } });
};
const server = createRoquetifyServer();
const wav = Buffer.alloc(44 + 16000 * 175);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/providers', route => route.fulfill({ json: { providers: [] } }));
  await page.route('**/api/ytmusic-stream?*', route => route.fulfill({ contentType: 'audio/wav', body: wav }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin + '/#/search/' + encodeURIComponent('quero caminhar além da noite azul'));
  await page.waitForFunction(() => document.querySelector('.hero-copy-result h3')?.textContent === 'Canção Sugerida');
  assert.equal(await page.locator('.hero-copy-result .source-badge').textContent(), 'Sugestão pelo trecho');
  assert.match(await page.locator('#source-status').textContent(), /sugest/i);
  assert.match(await page.locator('.track-source').first().textContent(), /sugestão pelo trecho/i);
  await page.fill('#search-input', 'nossa memoria continua');
  const warm = page.waitForResponse(response => response.url().includes('/api/music-search?') && new URL(response.url()).searchParams.get('q') === 'nossa memoria continua');
  await page.press('#search-input', 'Enter'); await warm;
  await page.waitForFunction(() => document.querySelector('#results-region')?.getAttribute('aria-busy') !== 'true');
  await page.evaluate(async () => { document.querySelector('#audio-player').muted = true; await window.Spicetify.Player.playUri('ytmusic:fixture0001'); });
  await page.click('#lyrics-toggle');
  await page.waitForFunction(() => document.querySelector('#lyrics-content')?.textContent.includes('memória continua'));
  await page.fill('#search-input', 'quero caminhar além da noite azul'); await page.press('#search-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.hero-copy-result .source-badge')?.textContent === 'Sugestão pelo trecho');
  await page.fill('#search-input', 'nossa memoria continua');
  await page.press('#search-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.hero-copy-result h3')?.textContent === 'Canção Confirmada', null, { timeout: 5000 });
  assert.equal(await page.locator('.hero-copy-result .source-badge').textContent(), 'Encontrada pela letra');
  assert.match(await page.locator('#source-status').textContent(), /letra/i);
  await page.fill('#search-input', 'Artista');
  await page.press('#search-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('.hero-copy-result h3')?.textContent === 'Canção Sugerida');
  assert.notEqual(await page.locator('.hero-copy-result .source-badge').textContent(), 'Sugestão pelo trecho');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ synthetic: true, checks: ['normal-query-auto-suggestions', 'honest-unconfirmed-label', 'normal-query-confirmed-lyrics', 'artist-search-unchanged', 'no-page-errors'] }));
} finally {
  await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.MUSIXMATCH_API_KEY; else process.env.MUSIXMATCH_API_KEY = originalKey;
}
