import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const previousFetch = globalThis.fetch, previousKey = process.env.MUSIXMATCH_API_KEY;
delete process.env.MUSIXMATCH_API_KEY;
let lyricRequests = 0;
globalThis.fetch = async input => {
  assert.equal(new URL(input).hostname, 'lrclib.net', 'nenhum catálogo ou conta real deve ser consultado');
  lyricRequests++;
  return Response.json({ id: 91018, trackName: 'Canção da Sonda', artistName: 'Artista Sintético', plainLyrics: 'uma constelação dentro do peito', duration: 123 });
};
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/providers', route => route.fulfill({ json: { providers: [] } }));
  await page.route('**/api/home*', route => route.fulfill({ json: { items: [], providers: [] } }));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const lyric = await page.request.get(origin + '/api/lyrics?track=Sonda&artist=Artista');
  assert.equal(lyric.status(), 200);
  await page.goto(origin + '/#/search/' + encodeURIComponent('letra: constelacao dentro'));
  await page.waitForFunction(() => document.querySelector('#results-content')?.textContent.includes('Canção da Sonda'));
  assert.ok(await page.locator('[data-item-id="lrclib:91018"]').count(), 'trecho precisa virar o título real na UI');
  await page.fill('#search-input', 'letra: nenhuma letra corresponde');
  await page.press('#search-input', 'Enter');
  await page.waitForFunction(() => document.querySelector('#source-status')?.textContent.includes('MUSIXMATCH_API_KEY'));
  assert.equal(await page.locator('[data-item-id="lrclib:91018"]').count(), 0, 'resultado antigo não deve persistir na falha');
  assert.equal(lyricRequests, 1, 'busca por trechos não pode virar busca falsa por metadados');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, checks: ['phrase-to-real-title', 'safe-missing-provider', 'no-metadata-fallback', 'no-browser-errors'] }));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  globalThis.fetch = previousFetch;
  if (previousKey === undefined) delete process.env.MUSIXMATCH_API_KEY;
  else process.env.MUSIXMATCH_API_KEY = previousKey;
}
