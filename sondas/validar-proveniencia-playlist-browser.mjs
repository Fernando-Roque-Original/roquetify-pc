// Synthetic metadata only: isolated browser, no real provider/account/audio.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const id = 'a'.repeat(22), sourceUrl = `https://open.spotify.com/playlist/${id}`;
const song = key => ({ id: `fixture:${key}`, name: `Song ${key}`, creator: 'Synthetic Artist', source: 'fixture', durationSeconds: 180 });
const origin = { provider: 'spotify', id, url: sourceUrl };
const originalTracks = [song('A'), song('B'), song('A')];
const complete = length => ({ status: 'complete', receivedCount: length, sourceCount: length, evidence: 'spotify-snapshot' });
const seeded = { id: 'provenance-target', nome: 'Original A B A', criadaEm: null, faixas: originalTracks.map((track, index) => ({ ...track, entryId: `occ:${index}` })), origin, importCompleteness: complete(3) };
async function within(promise, label) {
  let timer;
  try {
    return await Promise.race([promise, new Promise((_, reject) => { timer = setTimeout(() => reject(Error(`Timed out: ${label}`)), 6000); })]);
  } finally { clearTimeout(timer); }
}
let requests = 0, holdNext = false, releasePending, pendingStarted, pendingFinished;
const server = createRoquetifyServer({ playlistImporter: async () => {
  requests++;
  if (holdNext) {
    holdNext = false;
    await new Promise(resolve => { releasePending = resolve; pendingStarted?.(); });
    pendingFinished?.();
  }
  return { name: 'Current remote A B A', tracks: originalTracks, provider: 'spotify', id, warnings: [], importCompleteness: complete(3) };
} });
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(value => localStorage.setItem('roquetify:playlists', JSON.stringify([value])), seeded);
  const page = await context.newPage(), errors = [], external = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.hostname !== '127.0.0.1') { external.push(url.origin); return route.abort(); }
    if (url.pathname === '/api/spotify/auth/status') return route.fulfill({ json: { connected: true } });
    if (url.pathname.startsWith('/api/') && url.pathname !== '/api/playlist-import') return route.fulfill({ json: { providers: [], items: [], tracks: [], sections: {} } });
    return route.continue();
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  await page.goto(base + '/#/library');
  const library = () => page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists')));
  const before = (await library())[0];
  const forged = JSON.stringify({ name: 'Forged smaller file', tracks: [song('A')], origin, importCompleteness: complete(1) });
  await page.click('#playlist-import-open');
  await page.locator('#playlist-import-file').setInputFiles({ name: 'forged-complete.json', mimeType: 'application/json', buffer: Buffer.from(forged) });
  await page.click('#playlist-import-inspect');
  await page.waitForFunction(() => !document.querySelector('#playlist-import-inspect').disabled && document.querySelectorAll('#playlist-import-preview li').length > 0);
  assert.equal(await page.isDisabled('#playlist-import-confirm'), false, 'A file with the same declared origin must offer creation of a new copy, never require sync consent.');
  assert.equal(await page.locator('#playlist-sync-ack-group').isVisible(), false);
  const message = await page.locator('#playlist-import-status').textContent();
  assert.match(message, /declarad[ao].*arquivo.*n[aã]o revalidada/i);
  assert.doesNotMatch(message, /completude confirmada/i);
  await page.click('#playlist-import-confirm');
  await page.waitForFunction(() => !document.querySelector('#playlist-import-dialog').open);
  const after = await library();
  assert.equal(after.length, 2);
  assert.deepEqual(after.find(value => value.id === before.id), before, 'A forged smaller file cannot remove any original occurrence.');
  assert.equal(requests, 0, 'A file must not consult a provider.');

  // Pasted portable claims are equally untrusted; repeated songs remain entries.
  await page.evaluate(() => { location.hash = '#/library'; });
  await page.click('#playlist-import-open');
  await page.fill('#playlist-import-input', JSON.stringify({ name: 'Pasted A B A', tracks: originalTracks, origin, importCompleteness: { ...complete(3), evidence: 'provider-pagination' } }));
  await page.click('#playlist-import-inspect');
  await page.waitForFunction(() => !document.querySelector('#playlist-import-confirm').disabled);
  assert.equal(await page.locator('#playlist-import-preview li').count(), 3);
  assert.equal(await page.locator('#playlist-sync-ack-group').isVisible(), false);
  assert.match(await page.locator('#playlist-import-status').textContent(), /declarad[ao].*colado.*n[aã]o revalidada/i);
  assert.doesNotMatch(await page.locator('#playlist-import-status').textContent(), /completude confirmada/i);
  await page.click('#playlist-import-confirm');
  await page.waitForFunction(() => !document.querySelector('#playlist-import-dialog').open);
  const copied = await library(), pasted = copied.find(value => value.nome === 'Pasted A B A');
  assert.equal(copied.length, 3);
  assert.deepEqual(copied.find(value => value.id === before.id), before);
  assert.deepEqual(pasted.faixas.map(track => track.name), ['Song A', 'Song B', 'Song A']);
  assert.equal(new Set(pasted.faixas.map(track => track.entryId)).size, 3);
  assert.equal(requests, 0, 'Pasted JSON must not consult a provider.');

  // Use a selected target so duplicate declared origins cannot choose another copy.
  await page.evaluate(() => { location.hash = '#/playlist/provenance-target'; });
  await page.waitForFunction(() => document.querySelector('#playlist-title').textContent === 'Original A B A');
  const unchanged = JSON.stringify(await library());
  const openVerifiedPreview = async () => {
    await page.click('#playlist-sync');
    await page.uncheck('#playlist-import-public');
    await page.click('#playlist-import-inspect');
    await page.waitForFunction(() => !document.querySelector('#playlist-import-inspect').disabled && !document.querySelector('#playlist-sync-ack-group').hidden);
    assert.match(await page.locator('#playlist-import-status').textContent(), /completude confirmada nesta consulta/i);
    assert.equal(await page.isDisabled('#playlist-import-confirm'), true, 'A current link still requires explicit sync consent.');
    await page.check('#playlist-sync-ack');
    assert.equal(await page.isDisabled('#playlist-import-confirm'), false);
  };
  const assertDiscarded = async label => {
    await page.waitForFunction(() => document.querySelector('#playlist-import-confirm').disabled && document.querySelectorAll('#playlist-import-preview li').length === 0);
    assert.equal(await page.isChecked('#playlist-sync-ack'), false, label);
    await page.locator('#playlist-import-confirm').dispatchEvent('click');
    assert.equal(JSON.stringify(await library()), unchanged, `${label}: stale confirmation cannot write.`);
  };
  for (const change of ['public', 'token', 'input', 'cancel', 'close', 'escape']) {
    await openVerifiedPreview();
    if (change === 'public') await page.check('#playlist-import-public');
    else if (change === 'token') {
      if (!await page.locator('.import-authorization').evaluate(element => element.open)) await page.locator('.import-authorization summary').click();
      await page.fill('#playlist-import-token', 'SYNTHETIC-CHANGED-TOKEN');
    }
    else if (change === 'input') await page.fill('#playlist-import-input', sourceUrl + '?changed=1');
    else if (change === 'cancel') await page.click('#playlist-import-cancel');
    else if (change === 'close') await page.click('#playlist-import-close');
    else await page.keyboard.press('Escape');
    await assertDiscarded(change);
    if (await page.locator('#playlist-import-dialog').evaluate(element => element.open)) await page.click('#playlist-import-close');
  }

  // A provider response that finishes after cancellation cannot resurrect a preview.
  holdNext = true;
  const started = new Promise(resolve => { pendingStarted = resolve; });
  const finished = new Promise(resolve => { pendingFinished = resolve; });
  await page.click('#playlist-sync');
  await page.uncheck('#playlist-import-public');
  await page.click('#playlist-import-inspect');
  await within(started, 'provider fixture receives the pending read');
  const aborted = page.waitForEvent('requestfailed', { predicate: request => new URL(request.url()).pathname === '/api/playlist-import', timeout: 6000 });
  await page.click('#playlist-import-cancel');
  await aborted;
  releasePending();
  await within(finished, 'canceled provider fixture finishes');
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await assertDiscarded('late canceled response');
  await page.click('#playlist-import-close');
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, syntheticOnly: true, forgedFileCreatesCopy: true, pastedClaimsCreateCopy: true, occurrencesPreserved: true, originalPreserved: true, invalidators: ['public', 'token', 'input', 'cancel', 'close', 'escape'], lateCanceledResponseDiscarded: true, requests, externalRequests: 0, errors }));
} finally {
  releasePending?.();
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
