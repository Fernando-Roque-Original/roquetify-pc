// Synthetic metadata only: no Spotify account, remote audio or real user library.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
import { sanearPlaylists } from '../src/playlists.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const id = 'a'.repeat(22);
let calls = 0;
const tracks = Array.from({ length: 100 }, (_, position) => ({
  id: `spotify:${String(position % 3).padStart(22, '0')}`, name: 'Faixa sintética ' + position % 3,
  creator: 'Artista da Sonda', durationSeconds: 180, source: 'spotify', position
}));
const server = createRoquetifyServer({ playlistImporter: async options => {
  calls++;
  assert.equal(options.publicPreview, true);
  assert.equal(options.accessToken, null, 'unauthenticated server session returns null');
  return { name: 'Visão pública sintética', tracks, provider: 'spotify', id,
    warnings: [{ code: 'PUBLIC_VIEW_NOT_COMPLETE', message: 'Quantidade total não comprovada.' }],
    importCompleteness: { status: 'unknown', receivedCount: 100, sourceCount: null, evidence: 'public-embed' } };
} });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const context = await browser.newContext(), page = await context.newPage(), errors = [], blockedExternal = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') { blockedExternal.push(url.origin); return route.abort(); }
    if (url.pathname === '/api/providers') return route.fulfill({ json: { providers: [] } });
    if (url.pathname === '/api/music-feed') return route.fulfill({ json: { items: [], providers: [] } });
    return route.continue();
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin + '/#/library');
  await page.click('#playlist-import-open');
  await page.fill('#playlist-import-input', `https://open.spotify.com/playlist/${id}`);
  await page.check('#playlist-import-public');
  const importedResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/playlist-import');
  await page.click('#playlist-import-inspect');
  const response = await importedResponse;
  const importedBody = await response.json();
  assert.equal(response.status(), 200, importedBody.error);
  await page.waitForFunction(() => !document.querySelector('#playlist-import-confirm').disabled);
  assert.match(await page.locator('#playlist-import-status').textContent(), /100 faixas.*completude desconhecida/i);
  await page.click('#playlist-import-confirm');
  await page.waitForURL(/#\/playlist\//);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists'))[0]);
  assert.equal(saved.faixas.length, 100);
  assert.deepEqual(saved.importCompleteness, { status: 'unknown', receivedCount: 100, sourceCount: null, evidence: 'public-embed' });
  assert.equal(new Set(saved.faixas.map(track => track.entryId)).size, 100);
  const exported = await page.evaluate(async () => {
    const { exportPlaylistData } = await import('/src/playlist-import.mjs?v=70');
    return exportPlaylistData(JSON.parse(localStorage.getItem('roquetify:playlists'))[0]);
  });
  assert.equal(JSON.parse(exported).importCompleteness.status, 'unknown');
  await page.goto(origin + '/#/library');
  const before = await page.evaluate(() => localStorage.getItem('roquetify:playlists'));
  assert.equal(JSON.parse(before)[0].importCompleteness.status, 'unknown');
  await page.click('#playlist-import-open');
  await page.locator('#playlist-import-file').setInputFiles({ name: 'visao-publica.json', mimeType: 'application/json', buffer: Buffer.from(exported) });
  await page.click('#playlist-import-inspect');
  await page.waitForFunction(() => /declarada.*não revalidada/i.test(document.querySelector('#playlist-import-status').textContent));
  assert.equal(await page.isDisabled('#playlist-import-confirm'), false);
  assert.equal(await page.locator('#playlist-sync-ack-group').isVisible(), false);
  assert.ok(await page.locator('#playlist-import-preview li').count() > 0);
  await page.click('#playlist-import-confirm');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('roquetify:playlists')).length === 2);
  const copies = await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists')));
  assert.deepEqual(copies[0], sanearPlaylists(JSON.parse(before))[0]);
  assert.notEqual(copies[0].id, copies[1].id);
  assert.equal(copies[1].faixas.length, 100);
  assert.equal(copies[1].importCompleteness.status, 'unknown');
  assert.equal(calls, 1, 'file reimport must not contact a provider');
  assert.deepEqual(blockedExternal, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, syntheticOnly: true, received: 100, completeness: 'unknown',
    occurrencesPreserved: true, survivesReloadAndExport: true, incompleteFileCannotReplaceOrigin: true,
    fileCreatesSeparateCopy: true, originalPlaylistUnchangedOnReimport: true, externalRequests: 0, errors }));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
