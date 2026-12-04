// OAuth/provider fixtures only. Never opens a real account or imports a partial public view.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createSpotifyAuth } from '../src/spotify-auth.mjs';
import { createRoquetifyServer } from '../server.mjs';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
let count = 130, requests = 0, upstreamPages = 0, failureMode = '';
const spotifyAuth = createSpotifyAuth({ fetchImpl: async () => Response.json({ access_token: 'PRIVATE-FIXTURE', refresh_token: 'PRIVATE-REFRESH', expires_in: 3600 }) });
const server = createRoquetifyServer({ spotifyAuth, playlistImporter: async options => {
  requests++; assert.equal(options.accessToken, 'PRIVATE-FIXTURE'); assert.equal(options.publicPreview, undefined);
  return fetchPlaylistImport(options, async (input, init) => {
    const url = new URL(input);
    assert.equal(url.origin, 'https://api.spotify.com');
    assert.equal(init.headers.authorization, 'Bearer PRIVATE-FIXTURE');
    if (!url.pathname.endsWith('/items')) return Response.json({ name: 'Playlist sincronizada', snapshot_id: failureMode === 'snapshot' && url.searchParams.get('fields') === 'snapshot_id' ? 'version-two' : 'version-one' });
    upstreamPages++;
    const offset = Number(url.searchParams.get('offset'));
    const items = Array.from({ length: Math.min(50, count - offset) }, (_, index) => ({ item: { id: String(offset + index).padStart(22, '0'), name: 'Faixa ' + (offset + index), artists: [{ name: 'Artista da Sonda' }], type: 'track', duration_ms: 180000 } }));
    const nextOffset = failureMode === 'offset' ? 99 : offset + items.length;
    return Response.json({ items, total: count, offset, next: offset + items.length < count ? `https://api.spotify.com/v1/playlists/${options.id}/items?offset=${nextOffset}&limit=50` : null });
  });
} });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const context = await browser.newContext(), page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/providers', route => route.fulfill({ json: { providers: [] } }));
  await page.route('**/api/music-feed*', route => route.fulfill({ json: { items: [], providers: [] } }));
  await page.route('https://accounts.spotify.com/authorize?**', async route => {
    const url = new URL(route.request().url());
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    const callback = url.searchParams.get('redirect_uri') + '?' + new URLSearchParams({ state: url.searchParams.get('state'), code: 'fixture-code' });
    await route.fulfill({ status: 302, headers: { location: callback }, body: '' });
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin + '/#/library');
  await page.click('#playlist-import-open');
  await page.fill('#playlist-import-input', 'https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm?si=unused');
  await page.locator('.spotify-connect summary').click();
  await page.fill('#spotify-client-id', 'a'.repeat(32));
  await page.click('#spotify-connect');
  await page.waitForFunction(() => document.querySelector('#spotify-connect-status')?.textContent.startsWith('Spotify conectado.'));
  assert.equal(await page.inputValue('#playlist-import-input'), 'https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm');
  assert.equal(await page.evaluate(() => document.cookie.includes('roquetify_spotify')), false, 'cookie must be HttpOnly');
  await page.click('#playlist-import-inspect');
  await page.waitForFunction(() => !document.querySelector('#playlist-import-confirm').disabled);
  assert.match(await page.locator('#playlist-import-status').textContent(), /130 faixas/);
  await page.click('#playlist-import-confirm');
  await page.waitForURL(/#\/playlist\//);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists'))[0].faixas.length), 130);
  count = 131;
  await page.click('#playlist-sync');
  await page.click('#playlist-import-inspect');
  await page.waitForFunction(() => document.querySelector('#playlist-import-status').textContent.includes('Sincronização:'));
  assert.equal(await page.isDisabled('#playlist-import-confirm'), true);
  assert.match(await page.locator('#playlist-import-status').textContent(), /1 novas e 0 removidas/);
  await page.check('#playlist-sync-ack');
  await page.click('#playlist-import-confirm');
  await page.waitForFunction(() => !document.querySelector('#playlist-import-dialog').open);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists')).length), 1);
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists'))[0].faixas.length), 131);
  assert.ok((await page.locator('#playlist-summary').textContent()).includes('131'), 'current playlist must redraw after sync');
  assert.equal(upstreamPages, 6, '130 and 131 items must both traverse all three real adapter pages');
  const beforeFailedSync = await page.evaluate(() => localStorage.getItem('roquetify:playlists'));
  for (const mode of ['offset', 'snapshot']) {
    failureMode = mode;
    await page.click('#playlist-sync');
    await page.click('#playlist-import-inspect');
    await page.waitForFunction((mode) => {
      const message = document.querySelector('#playlist-import-status').textContent;
      return mode === 'offset' ? message.includes('paginação pulou') : message.includes('mudou durante a leitura');
    }, mode);
    assert.equal(await page.isDisabled('#playlist-import-confirm'), true);
    assert.equal(await page.locator('#playlist-import-preview li').count(), 0);
    assert.equal(await page.evaluate(() => localStorage.getItem('roquetify:playlists')), beforeFailedSync);
    await page.click('#playlist-import-close');
  }
  const storage = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  assert.equal(/PRIVATE|fixture-code/.test(storage), false);
  assert.equal(requests, 4); assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, fixtureOnly: true, realAdapterPagination: true, pkceCookieFlow: true, importCount: 130, syncCount: 131, sameLocalPlaylist: true, rejectedGapAndChangedSnapshot: true, noTokensInWebStorage: true, errors }));
} finally { await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
