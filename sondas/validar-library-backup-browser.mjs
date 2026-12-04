import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const servers = [createRoquetifyServer(), createRoquetifyServer()];
await Promise.all(servers.map((server) => new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const context = await browser.newContext({ acceptDownloads: true, viewport: { width: 390, height: 844 } });
  await context.route('**/api/**', (route) => route.fulfill({ json: { providers: [], tracks: [], items: [], sections: {} } }));
  const pages = [await context.newPage(), await context.newPage()], errors = [];
  pages.forEach((page) => page.on('pageerror', (error) => errors.push(error.message)));
  const origins = servers.map((server) => `http://127.0.0.1:${server.address().port}`);
  await pages[0].goto(origins[0] + '/#/library');
  const track = { id: 'youtube:abcdefghijk', videoId: 'abcdefghijk', name: '<script>Fixture (Live)', creator: 'Artist', source: 'youtube', streamUrl: 'https://fixture.googlevideo.com/signed?token=PRIVATE-STREAM', isrc: 'USAAA2600001' };
  await pages[0].evaluate((track) => {
    localStorage.setItem('roquetify:favorites', JSON.stringify([track]));
    localStorage.setItem('roquetify:playlists', JSON.stringify([{ id: 'pl-fixture', nome: 'Minha biblioteca', criadaEm: '2026-10-17T00:00:00Z', faixas: [track] }]));
    localStorage.setItem('roquetify:appearance:v1', JSON.stringify({ theme: 'midnight', accent: 'blue', density: 'compact' }));
    localStorage.setItem('roquetify:youtube-api-key', 'PRIVATE-SOURCE-KEY');
  }, track);
  await pages[0].reload();
  await pages[0].click('#source-settings');
  const downloaded = pages[0].waitForEvent('download');
  await pages[0].click('#library-backup-export');
  const content = await readFile(await (await downloaded).path(), 'utf8');
  assert.ok(!/PRIVATE|streamUrl|api-key/.test(content));
  const payload = JSON.parse(content);
  assert.equal(payload.format, 'roquetify-library');
  assert.equal(payload.favorites[0].videoId, 'abcdefghijk');
  await pages[1].goto(origins[1] + '/#/library');
  await pages[1].evaluate(async () => {
    localStorage.setItem('roquetify:playlists', '[]');
    localStorage.setItem('roquetify:favorites', '[]');
    localStorage.setItem('roquetify:youtube-api-key', 'PRIVATE-DESTINATION-KEY');
    await (await caches.open('roquetify-audio-v1')).put('/__fixture_offline__', new Response('private-local-bytes'));
  });
  await pages[1].click('#source-settings');
  await pages[1].setInputFiles('#library-backup-file', { name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(content) });
  await pages[1].click('#library-backup-inspect');
  await pages[1].waitForFunction(() => document.querySelector('#library-backup-status').textContent.includes('1 playlists'));
  assert.equal(await pages[1].evaluate(() => localStorage.getItem('roquetify:playlists')), '[]');
  assert.equal(await pages[1].isDisabled('#library-backup-restore'), true);
  await pages[1].check('#library-backup-ack');
  await pages[1].locator('#library-backup-restore').scrollIntoViewIfNeeded();
  await pages[1].screenshot({ path: fileURLToPath(new URL('library-backup-mobile.png', import.meta.url)) });
  assert.ok(await pages[1].evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await Promise.all([pages[1].waitForNavigation(), pages[1].click('#library-backup-restore')]);
  const restored = await pages[1].evaluate(async () => ({
    playlists: JSON.parse(localStorage.getItem('roquetify:playlists')),
    favorites: JSON.parse(localStorage.getItem('roquetify:favorites')),
    key: localStorage.getItem('roquetify:youtube-api-key'),
    offline: await (await (await caches.open('roquetify-audio-v1')).match('/__fixture_offline__')).text(),
    theme: document.documentElement.dataset.theme
  }));
  assert.equal(restored.playlists[0].id, 'pl-fixture');
  assert.equal(restored.favorites[0].name, track.name);
  assert.equal(restored.favorites[0].streamUrl, 'ytmusic:abcdefghijk');
  assert.equal(restored.key, 'PRIVATE-DESTINATION-KEY');
  assert.equal(restored.offline, 'private-local-bytes');
  assert.equal(restored.theme, 'midnight');
  assert.equal(await pages[1].locator('#library-content script').count(), 0);
  assert.equal(await pages[0].evaluate(() => localStorage.getItem('roquetify:youtube-api-key')), 'PRIVATE-SOURCE-KEY');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, fixtureOnly: true, metadataAcrossTwoOrigins: true, previewBeforeWrite: true, explicitConfirmation: true, noCredentialsOrSignedUrlsExported: true, destinationCredentialsAndOfflinePreserved: true, sourceOriginPreserved: true, mobileNoOverflow: true, errors }));
} finally {
  await browser?.close();
  await Promise.all(servers.map((server) => { server.closeAllConnections(); return new Promise((resolve) => server.close(resolve)); }));
}
