// Synthetic provider metadata + real app import/fila/storage and decoded WAV.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const song = id => ({ id: `fixture:${id}`, name: `Song ${id}`, creator: 'Fixture Artist', durationSeconds: 30, source: 'fixture' });
const wav = Buffer.alloc(44 + 16000 * 30);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const server = createRoquetifyServer();
let sourceTracks = [song('A'), song('B'), song('A')];
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message)); page.setDefaultTimeout(6000);
  await page.route('**/api/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/spotify/auth/status') return route.fulfill({ json: { connected: true, redirectUri: 'http://127.0.0.1/callback' } });
    if (url.pathname === '/api/playlist-import') return route.fulfill({ json: { name: 'A B A', tracks: sourceTracks, warnings: [], importCompleteness: { status: 'complete', receivedCount: sourceTracks.length, sourceCount: sourceTracks.length, evidence: 'spotify-snapshot' } } });
    if (url.pathname === '/api/music-resolve') {
      const id = url.searchParams.get('title').endsWith('B') ? 'B' : 'A';
      return route.fulfill({ json: { item: { ...song(id), playbackType: 'audio', streamUrl: `/api/fixture-audio?id=${id}`, playbackScope: 'full' } } });
    }
    if (url.pathname === '/api/fixture-audio') {
      const range = route.request().headers().range?.match(/^bytes=(\d+)-(\d*)$/);
      const start = Number(range?.[1]) || 0, end = range?.[2] ? Math.min(wav.length - 1, Number(range[2])) : wav.length - 1;
      return route.fulfill({ status: range ? 206 : 200, contentType: 'audio/wav', body: wav.subarray(start, end + 1),
        headers: { 'accept-ranges': 'bytes', 'content-length': String(end - start + 1), ...(range ? { 'content-range': `bytes ${start}-${end}/${wav.length}` } : {}) } });
    }
    return route.fulfill({ json: { providers: [], items: [], tracks: [], sections: {} } });
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  await page.goto(origin + '/#/library'); await page.waitForFunction(() => window.Spicetify?.Player);
  await page.evaluate(() => { localStorage.setItem('roquetify:autoplay', 'false'); });
  await page.click('#playlist-import-open');
  await page.fill('#playlist-import-input', 'https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm');
  await page.click('#playlist-import-inspect'); await page.waitForFunction(() => !document.querySelector('#playlist-import-confirm').disabled);
  assert.match(await page.locator('#playlist-import-status').textContent(), /3 faixas/, 'preview must keep the last A');
  await page.click('#playlist-import-confirm');
  await page.waitForSelector('#playlist-tracks .library-row');
  assert.equal(await page.locator('#playlist-tracks .library-row').count(), 3);
  await page.click('#playlist-play');
  const current = () => page.locator('#queue-list .is-current').evaluate(row => [...row.parentElement.children].indexOf(row));
  const waitPlaying = name => page.waitForFunction(name => document.querySelector('#player-title').textContent === name && !document.querySelector('#audio-player').paused && document.querySelector('#audio-player').readyState >= 2 && document.querySelector('#player-dock').getAttribute('aria-busy') === 'false', name);
  await waitPlaying('Song A');
  await page.click('#player-next'); await waitPlaying('Song B');
  await page.click('#player-next'); await waitPlaying('Song A');
  await page.click('#queue-toggle');
  assert.equal(await page.locator('#queue-list .is-current').count(), 1);
  assert.equal(await current(), 2, 'current occurrence must be the last A');
  await page.evaluate(() => { const audio = document.querySelector('#audio-player'); audio.currentTime = 12; });
  await page.waitForFunction(() => document.querySelector('#audio-player').currentTime >= 11);
  await page.click('#player-toggle');
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('roquetify:playback-session'))?.position >= 11);
  const session = await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playback-session')));
  assert.equal(session.currentTrack.entryId, session.queueTracks[2].entryId);
  await page.reload(); await page.waitForFunction(() => window.Spicetify?.Player);
  await page.click('#player-toggle'); await waitPlaying('Song A');
  await page.click('#queue-toggle'); assert.equal(await current(), 2, 'reload must preserve last A');
  assert.ok(await page.locator('#audio-player').evaluate(audio => audio.currentTime >= 11));
  // Remove the first A only; the current second A must remain selected.
  await page.locator('#queue-list .queue-item').nth(0).getByRole('button').click();
  assert.equal(await page.locator('#queue-list .queue-item').count(), 2);
  assert.equal(await current(), 1);
  assert.equal(await page.locator('#player-title').textContent(), 'Song A');
  await page.click('#queue-close');
  // Playlist removal acts on the first A only, without altering B or the last A.
  await page.locator('#playlist-tracks .library-row').nth(0).getByRole('button', { name: 'Tirar', exact: true }).click();
  assert.equal(await page.locator('#playlist-tracks .library-row').count(), 2);
  const remaining = await page.evaluate(() => JSON.parse(localStorage.getItem('roquetify:playlists'))[0].faixas.map(t => t.name));
  assert.deepEqual(remaining, ['Song B', 'Song A']);
  // Sync the same origin to A/A; repeated audio must restart for the second occurrence.
  sourceTracks = [song('A'), song('A')];
  await page.goto(origin + '/#/library');
  await page.click('#playlist-import-open');
  await page.fill('#playlist-import-input', 'https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm');
  await page.click('#playlist-import-inspect'); await page.waitForSelector('#playlist-sync-ack-group:not([hidden])');
  assert.match(await page.locator('#playlist-import-status').textContent(), /1 novas e 1 removidas/);
  await page.check('#playlist-sync-ack'); await page.click('#playlist-import-confirm');
  await page.click('#playlist-play'); await waitPlaying('Song A');
  await page.evaluate(() => { document.querySelector('#audio-player').currentTime = 8; });
  await page.waitForFunction(() => document.querySelector('#audio-player').currentTime >= 7);
  await page.click('#player-next');
  await page.click('#queue-toggle');
  await page.waitForFunction(() => [...document.querySelector('#queue-list').children].findIndex(row => row.classList.contains('is-current')) === 1);
  assert.ok(await page.locator('#audio-player').evaluate(audio => audio.currentTime < 2), 'same recording in a new occurrence restarts');
  await page.click('#player-repeat');
  await page.evaluate(() => { const audio = document.querySelector('#audio-player'); audio.pause(); audio.currentTime = 29.99; audio.dispatchEvent(new Event('ended')); });
  await page.waitForFunction(() => [...document.querySelector('#queue-list').children].findIndex(row => row.classList.contains('is-current')) === 0);
  await page.evaluate(() => window.Spicetify.removeFromQueue('fixture:A'));
  assert.equal(await page.locator('#queue-list .queue-item').count(), 1, 'legacy URI removes a noncurrent occurrence without deleting the current one');
  assert.equal(await current(), 0);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ok: true, fixtureOnly: true, checks: ['link-preview-A-B-A', 'three-playlist-entries', 'next-to-second-A', 'single-current-row', 'restore-second-A-position', 'queue-remove-one-occurrence', 'playlist-remove-one-occurrence', 'sync-counts-occurrences', 'A-A-restarts', 'repeat-all-wraps', 'legacy-URI-removal', 'no-browser-errors'] }));
} finally { await browser?.close(); server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
