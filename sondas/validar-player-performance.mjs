// Reprodução real em Chromium, com áudio WAV e resoluções locais determinísticas.
// Não usa contas, credenciais, serviços externos nem o perfil do navegador do usuário.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = new URL('../', import.meta.url);
const seconds = 30;
const wav = Buffer.alloc(44 + 16000 * seconds);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const fixture = (id, extra = {}) => ({ id: `fixture:${id}`, name: `Fixture ${id}`, creator: 'Roquetify', source: 'fixture', streamUrl: `/api/fixture-audio?id=${id}`, playbackType: 'audio', playbackScope: 'full', durationSeconds: seconds, ...extra });
const tracks = [fixture('A'), fixture('B', { streamUrl: 'resolve:B', playbackType: 'youtube-resolve' }), fixture('C'), fixture('S', { source: 'spotify', streamUrl: 'spotify:track:1111111111111111111111', spotifyUri: 'spotify:track:1111111111111111111111', playbackType: 'spotify-embed' }), fixture('D', { streamUrl: 'resolve:D', playbackType: 'youtube-resolve' }), fixture('F', { source: 'soundcloud', streamUrl: 'soundcloud:328183318' }), fixture('Y', { source: 'youtube', streamUrl: 'youtube:abcdefghijk', playbackType: 'youtube', videoId: 'abcdefghijk' })];
tracks.splice(tracks.length - 1, 0, fixture('P', { streamUrl: 'resolve:P', playbackType: 'youtube-resolve', fullOnly: true }));
const requestedTitles = [];
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;
  if (path === '/api/fixture-audio') {
    res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': wav.length, 'accept-ranges': 'bytes' }); return res.end(wav);
  }
  if (path === '/api/music-resolve') {
    const title = url.searchParams.get('title'); requestedTitles.push(title);
    if (title === 'Fixture F' || title === 'Fixture P') { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ item: fixture(title.at(-1), title === 'Fixture P' ? { playbackScope: 'preview', previewSeconds: 30 } : {}) })); return; }
    // An old, delayed failure must not replace the newer track/status.
    setTimeout(() => { if (!res.destroyed) {
      res.writeHead(title === 'Fixture D' ? 200 : 503, { 'content-type': 'application/json' });
      res.end(JSON.stringify(title === 'Fixture D' ? { item: fixture('D') } : { error: 'STALE_FIXTURE_ERROR' }));
    } }, 300);
    return;
  }
  if (path === '/api/soundcloud-status') { res.writeHead(422, { 'content-type': 'application/json' }); res.end(JSON.stringify({ code: 'SOUNDCLOUD_ENCRYPTED_ONLY', error: 'Fonte protegida não compatível.' })); return; }
  if (path === '/api/music-search') {
    setTimeout(() => { if (!res.destroyed) { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ items: [fixture('Z')], sections: {}, providers: [] })); } }, 150);
    return;
  }
  if (path.startsWith('/api/')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ providers: [], items: [], tracks: [], sections: {} })); }
  if (path.includes('..')) { res.writeHead(400); return res.end(); }
  try {
    const body = await readFile(new URL(`.${path === '/' ? '/index.html' : path}`, root));
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
    res.writeHead(200, { 'content-type': types[extname(path)] || (path === '/' ? 'text/html' : 'application/octet-stream'), 'cache-control': 'no-store' }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript((items) => {
    localStorage.setItem('roquetify:favorites', JSON.stringify(items));
    const original = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
    window.fixtureSeekWrites = [];
    Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', { ...original, set(value) { window.fixtureSeekWrites.push(value); original.set.call(this, value); } });
  }, tracks);
  const page = await context.newPage();
  await page.route('https://open.spotify.com/embed/iframe-api/v1', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `setTimeout(() => window.onSpotifyIframeApiReady({ createController(element, options, ready) {
      const listeners = {}; window.fixtureSpotifyPlays = 0;
      const controller = { addListener(name, fn) { listeners[name] = fn; }, loadEntity() {},
        play() { window.fixtureSpotifyPlays++; listeners.playback_update?.({ data: { isPaused: false, position: 0, duration: 30000 } }); },
        pause() {}, seek() {}, resume() { this.play(); }, restart() { this.play(); } };
      window.fixtureSpotifyEnd = () => listeners.playback_update?.({ data: { isPaused: true, position: 30000, duration: 30000 } });
      ready(controller);
    } }), 200);`
  }));
  await page.route('https://www.youtube.com/iframe_api', (route) => route.fulfill({
    contentType: 'text/javascript',
    body: `window.fixtureYouTube = { constructed: false, plays: 0, paused: true };
      window.YT = { PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 }, Player: class {
        constructor(element, options) {
          this.options = options; this.video = options.videoId || ''; this.state = 2;
          window.fixtureYouTube.constructed = true;
          window.fixtureYouTube.instance = this;
          if (options.playerVars?.autoplay === 1 && this.video) setTimeout(() => this.playVideo(), 40);
          setTimeout(() => options.events.onReady({ target: this }), 220);
        }
        setVolume() {} getCurrentTime() { return 0; } getDuration() { return 30; }
        getPlayerState() { return this.state; } getVideoData() { return { video_id: this.video }; }
        pauseVideo() { this.state = 2; window.fixtureYouTube.paused = true; }
        seekTo() {}
        loadVideoById(id) { this.video = typeof id === 'string' ? id : id.videoId; this.playVideo(); }
        playVideo() { this.state = 1; window.fixtureYouTube.plays++; window.fixtureYouTube.paused = false; this.options.events.onStateChange({ data: 1 }); }
        finish() { this.state = 0; this.options.events.onStateChange({ data: 0 }); }
      }}; window.onYouTubeIframeAPIReady();`
  }));
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/#/library`);
  await page.waitForFunction(() => window.Spicetify?.Player);
  const results = [];
  async function check(name, fn) {
    try { const detail = await fn(); results.push({ name, ok: true, ...detail }); }
    catch (error) { results.push({ name, ok: false, error: error.message }); }
  }
  async function playA() {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:A'));
    await page.waitForFunction(() => document.querySelector('#audio-player').readyState >= 1);
  }
  await check('invalid-ended-position-does-not-silently-advance-queue', async () => {
    await playA();
    await page.evaluate(() => {
      const audio = document.querySelector('#audio-player');
      Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => Infinity });
      try { audio.dispatchEvent(new Event('ended')); }
      finally { delete audio.currentTime; }
    });
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture A');
    assert.match(await page.locator('#source-status').textContent(), /posi[cç][aã]o.*verific|verific.*posi[cç][aã]o/i);
  });
  for (const [name, extra] of [['unknown-duration', {}], ['live', { isLive: true }], ['invalid-position-and-duration', {}]]) {
    await check(`${name}-ended-can-continue-without-completeness-proof`, async () => {
      const isolated = await browser.newContext({ serviceWorkers: 'block' });
      try {
        const items = [fixture('U', { durationSeconds: 0, ...extra }), fixture('N')];
        await isolated.addInitScript((items) => localStorage.setItem('roquetify:favorites', JSON.stringify(items)), items);
        const playback = await isolated.newPage();
        await playback.goto(`http://127.0.0.1:${server.address().port}/#/library`);
        await playback.waitForFunction(() => window.Spicetify?.Player);
        await playback.evaluate(() => window.Spicetify.Player.playUri('fixture:U'));
        await playback.waitForFunction(() => document.querySelector('#audio-player').readyState >= 1);
        await playback.evaluate((name) => {
          const audio = document.querySelector('#audio-player');
          Object.defineProperty(audio, 'duration', { configurable: true, get: () => Infinity });
          if (name === 'invalid-position-and-duration') Object.defineProperty(audio, 'currentTime', { configurable: true, get: () => Infinity });
          try { audio.dispatchEvent(new Event('ended')); }
          finally { delete audio.duration; delete audio.currentTime; }
        }, name);
        if (name === 'invalid-position-and-duration') {
          assert.equal(await playback.locator('#player-title').textContent(), 'Fixture U');
          assert.match(await playback.locator('#source-status').textContent(), /posi[cç][aã]o.*verific|verific.*posi[cç][aã]o/i);
          await playback.click('#player-next');
        }
        await playback.waitForFunction(() => document.querySelector('#player-title').textContent === 'Fixture N' && !document.querySelector('#audio-player').paused);
        return { syntheticEnded: true, next: 'Fixture N', manualRecovery: name === 'invalid-position-and-duration' };
      } finally { await isolated.close(); }
    });
  }
  await check('protected-source-offers-explicit-independent-full-audio-resolution', async () => {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:F'));
    assert.equal(await page.locator('#source-alternative').isVisible(), true);
    await page.click('#source-alternative');
    await page.waitForFunction(() => document.querySelector('#player-title').textContent === 'Fixture F' && !document.querySelector('#audio-player').paused);
  });
  await check('full-only-import-refuses-a-resolved-preview', async () => {
    await playA();
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:P'));
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture A', 'preview não pode substituir a faixa anterior');
    assert.match(await page.locator('#source-status').textContent(), /amostra|pr[eé]via|completa/i);
  });
  await check('svg-player-icons-follow-actual-playback-and-repeat-state', async () => {
    await playA();
    const visible = (selector) => page.locator(selector).evaluate((element) => getComputedStyle(element).display !== 'none');
    assert.equal(await visible('#player-toggle [data-icon="pause"]'), true);
    assert.equal(await visible('#player-toggle [data-icon="play"]'), false);
    await page.click('#player-toggle');
    assert.equal(await visible('#player-toggle [data-icon="play"]'), true, 'pause must show the play triangle');
    assert.equal(await visible('#player-toggle [data-icon="pause"]'), false);
    for (const state of ['all', 'one', 'off']) {
      await page.click('#player-repeat');
      assert.equal(await visible(`#player-repeat [data-icon="${state}"]`), true, `repeat ${state} visible`);
      assert.equal(await page.locator('#player-repeat [data-icon]:not([hidden])').count(), 1);
    }
    await page.click('#source-settings');
    await page.selectOption('#appearance-theme', 'soft');
    await page.click('#source-dialog-close');
    await page.evaluate(() => Promise.all(document.getAnimations().map(animation => animation.finished.catch(() => {}))));
    await page.screenshot({ path: fileURLToPath(new URL('player-soft-desktop.png', import.meta.url)) });
  });
  await check('youtube-ended-honors-repeat-one', async () => {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:Y'));
    await page.click('#player-repeat'); await page.click('#player-repeat');
    const before = await page.evaluate(() => window.fixtureYouTube.plays);
    await page.evaluate(() => {
      // The isolated SDK exposes its instance through the constructor hook.
      window.fixtureYouTube.instance.finish();
    });
    await page.waitForTimeout(50);
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture Y');
    assert.ok(await page.evaluate(() => window.fixtureYouTube.plays) > before);
    await page.click('#player-repeat');
  });
  await check('spotify-ended-honors-repeat-one', async () => {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:S'));
    await page.click('#player-repeat'); await page.click('#player-repeat');
    const before = await page.evaluate(() => window.fixtureSpotifyPlays);
    await page.evaluate(() => window.fixtureSpotifyEnd());
    assert.ok(await page.evaluate(() => window.fixtureSpotifyPlays) > before);
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture S');
    await page.click('#player-repeat');
  });
  await check('repeat-all-wraps-and-autoplay-adds-same-artist-after-queue-end', async () => {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:Y'));
    await page.click('#player-repeat');
    await page.evaluate(() => window.fixtureYouTube.instance.finish());
    await page.waitForFunction(() => document.querySelector('#player-title').textContent === 'Fixture A');
    await page.click('#player-repeat'); await page.click('#player-repeat');
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:Y'));
    await page.evaluate(() => window.fixtureYouTube.instance.finish());
    await page.waitForFunction(() => document.querySelector('#player-title').textContent === 'Fixture Z');
    assert.equal(await page.locator('#player-artist').textContent(), 'Roquetify · fixture');
  });
  await check('player-does-not-misattribute-unknown-source-to-audius', async () => {
    await playA();
    const artist = await page.locator('#player-artist').textContent();
    assert.ok(!artist.includes('Audius'), `fixture source incorrectly attributed: ${artist}`);
    assert.ok(artist.includes('fixture'), `actual source fallback missing: ${artist}`);
  });
  await check('restored-player-preserves-actual-source-label', async () => {
    const isolated = await browser.newContext({ serviceWorkers: 'block' });
    try {
      await isolated.addInitScript((track) => localStorage.setItem('roquetify:playback-session', JSON.stringify({ version: 1, currentTrack: track, queueTracks: [track], position: 1 })), tracks[0]);
      const restored = await isolated.newPage();
      await restored.goto(`http://127.0.0.1:${server.address().port}/#/library`);
      await restored.waitForFunction(() => window.Spicetify?.Player);
      assert.equal(await restored.locator('#player-title').textContent(), 'Fixture A');
      const artist = await restored.locator('#player-artist').textContent();
      assert.ok(!artist.includes('Audius'), `restored fixture incorrectly attributed: ${artist}`);
      assert.ok(artist.includes('fixture'), `restored actual source fallback missing: ${artist}`);
    } finally { await isolated.close(); }
  });
  await check('rapid-next-preserves-user-intent', async () => {
    await playA();
    await page.evaluate(() => { window.Spicetify.Player.next(); window.Spicetify.Player.next(); });
    await page.waitForTimeout(450);
    const actual = await page.locator('#player-title').textContent();
    assert.equal(actual, 'Fixture C', 'two Next actions must advance A → B → C even while B is resolving');
  });
  await check('stale-resolver-error-cannot-overwrite-current-track', async () => {
    await playA();
    await page.evaluate(() => { void window.Spicetify.Player.playUri('fixture:B'); });
    await page.waitForFunction(() => document.querySelector('#source-status').textContent.includes('Fixture B'));
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:C'));
    await page.waitForTimeout(450);
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture C');
    const status = await page.locator('#source-status').textContent();
    assert.ok(!status.includes('STALE_FIXTURE_ERROR'), `old failure leaked into current UI: ${status}`);
  });
  await check('seek-burst-coalesces-and-lands-on-final-position', async () => {
    await page.evaluate(() => window.Spicetify.Player.pause());
    await page.evaluate(() => {
      window.fixtureSeekWrites.length = 0;
      const range = document.querySelector('#player-progress');
      for (let n = 1; n <= 90; n++) { range.value = String(n); range.dispatchEvent(new Event('input', { bubbles: true })); }
      range.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await page.waitForTimeout(100);
    const observed = await page.evaluate(() => ({ writes: window.fixtureSeekWrites.length, position: document.querySelector('#audio-player').currentTime }));
    assert.ok(observed.writes <= 3, `90 slider samples triggered ${observed.writes} media seeks; expect ≤3`);
    assert.ok(Math.abs(observed.position - 27) < 0.2, `last seek did not land at 90%: ${observed.position}`);
    return observed;
  });
  await check('pointer-drag-previews-without-physical-seeks-until-release', async () => {
    const observed = await page.evaluate(async () => {
      const range = document.querySelector('#player-progress');
      const audio = document.querySelector('#audio-player');
      window.fixtureSeekWrites.length = 0;
      range.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
      for (let n = 1; n <= 90; n++) {
        range.value = String(n); range.dispatchEvent(new Event('input', { bubbles: true }));
        if (n % 10 === 0) await new Promise(requestAnimationFrame);
      }
      const during = window.fixtureSeekWrites.length;
      // A player update while dragging must not move the preview thumb backwards.
      audio.dispatchEvent(new Event('timeupdate'));
      const preview = Number(range.value);
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 1 }));
      range.dispatchEvent(new Event('change', { bubbles: true }));
      await new Promise(requestAnimationFrame);
      return { during, preview, after: window.fixtureSeekWrites.length, position: audio.currentTime };
    });
    assert.equal(observed.during, 0, 'dragging preview must not issue physical media seeks');
    assert.equal(observed.preview, 90, 'timeupdate must not fight the user thumb');
    assert.equal(observed.after, 1, 'release/change must commit exactly one physical seek');
    assert.ok(Math.abs(observed.position - 27) < 0.2);
    return observed;
  });
  await check('stale-embed-api-cannot-pause-newer-audio', async () => {
    // Keep this a cold SDK-load test even when earlier tests exercised Spotify.
    await page.reload();
    await page.waitForFunction(() => window.Spicetify?.Player);
    await page.evaluate(() => { void window.Spicetify.Player.playUri('fixture:S'); });
    await page.waitForFunction(() => document.querySelector('#player-title').textContent === 'Fixture S');
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:C'));
    await page.waitForTimeout(350);
    const observed = await page.evaluate(() => ({ title: document.querySelector('#player-title').textContent, paused: document.querySelector('#audio-player').paused, spotifyVisible: !document.querySelector('#spotify-stage').hidden, spotifyPlays: window.fixtureSpotifyPlays || 0 }));
    assert.equal(observed.title, 'Fixture C');
    assert.equal(observed.paused, false, 'delayed inactive embed must not pause the newer audio');
    assert.equal(observed.spotifyVisible, false, 'delayed inactive embed must not reveal its stage');
    assert.equal(observed.spotifyPlays, 0, 'delayed inactive embed must not start playback');
    return observed;
  });
  await check('inactive-audio-events-cannot-corrupt-embed-ui', async () => {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:S'));
    const before = await page.locator('#source-status').textContent();
    await page.evaluate(() => {
      const audio = document.querySelector('#audio-player');
      for (const type of ['pause', 'timeupdate', 'error']) audio.dispatchEvent(new Event(type));
    });
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture S');
    assert.equal(await page.locator('#player-toggle').getAttribute('aria-label'), 'Pausar', 'inactive audio.pause must not replace active embed state');
    assert.equal(await page.locator('#source-status').textContent(), before, 'inactive audio.error must not replace current source status');
  });
  await check('pause-cancels-pending-successful-resolution', async () => {
    await playA();
    await page.evaluate(() => { void window.Spicetify.Player.playUri('fixture:D'); });
    await page.waitForFunction(() => document.querySelector('#source-status').textContent.includes('Resolvendo Fixture D'));
    await page.evaluate(() => window.Spicetify.Player.pause());
    await page.waitForTimeout(400);
    const observed = await page.evaluate(() => ({ paused: document.querySelector('#audio-player').paused, title: document.querySelector('#player-title').textContent, busy: document.querySelector('#player-dock').getAttribute('aria-busy'), label: document.querySelector('#player-toggle').getAttribute('aria-label') }));
    assert.equal(observed.paused, true, 'pending successful resolve must not undo explicit pause');
    assert.notEqual(observed.title, 'Fixture D', 'cancelled resolution must not commit a newer track');
    assert.equal(observed.busy, 'false');
    assert.equal(observed.label, 'Continuar', 'cancelled resolution must display paused state');
    return observed;
  });
  await check('pause-cancels-pending-embed-api-load', async () => {
    // Fresh document ensures the iframe API is not already cached in the app.
    await page.reload();
    await page.waitForFunction(() => window.Spicetify?.Player);
    await playA();
    await page.evaluate(() => { void window.Spicetify.Player.playUri('fixture:S'); });
    await page.waitForFunction(() => document.querySelector('#player-title').textContent === 'Fixture S');
    await page.evaluate(() => window.Spicetify.Player.pause());
    await page.waitForTimeout(350);
    const observed = await page.evaluate(() => ({ spotifyPlays: window.fixtureSpotifyPlays || 0, busy: document.querySelector('#player-dock').getAttribute('aria-busy'), label: document.querySelector('#player-toggle').getAttribute('aria-label') }));
    assert.equal(observed.spotifyPlays, 0, 'explicit pause while API is loading must prevent later autoplay');
    assert.equal(observed.busy, 'false');
    assert.equal(observed.label, 'Continuar', 'cancelled embed loading must display paused state');
    return observed;
  });
  await check('stale-youtube-construction-must-not-autoplay', async () => {
    await playA();
    await page.evaluate(() => { void window.Spicetify.Player.playUri('fixture:Y'); });
    await page.waitForFunction(() => window.fixtureYouTube?.constructed);
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:C'));
    await page.waitForTimeout(350);
    const observed = await page.evaluate(() => ({ ...window.fixtureYouTube, title: document.querySelector('#player-title').textContent, audioPaused: document.querySelector('#audio-player').paused }));
    assert.equal(observed.title, 'Fixture C');
    assert.equal(observed.plays, 0, 'constructing the previous YouTube iframe must not schedule stale autoplay');
    assert.equal(observed.audioPaused, false);
    return observed;
  });
  await check('invalid-stored-volume-must-not-abort-startup', async () => {
    const isolated = await browser.newContext({ serviceWorkers: 'block' });
    const startupErrors = [];
    try {
      await isolated.addInitScript(() => localStorage.setItem('roquetify:volume', 'invalid'));
      const startup = await isolated.newPage();
      startup.on('pageerror', (error) => startupErrors.push(error.message));
      await startup.goto(`http://127.0.0.1:${server.address().port}/#/library`);
      try { await startup.waitForFunction(() => window.Spicetify?.Player, null, { timeout: 1500 }); }
      catch { assert.fail(`invalid stored volume prevented app startup: ${JSON.stringify(startupErrors)}`); }
      const volume = await startup.locator('#audio-player').evaluate((audio) => audio.volume);
      assert.ok(Number.isFinite(volume) && volume >= 0 && volume <= 1);
      assert.deepEqual(startupErrors, []);
      return { volume };
    } finally { await isolated.close(); }
  });
  await check('mobile-player-controls-remain-accessible', async () => {
    await page.evaluate(() => window.Spicetify.Player.playUri('fixture:C'));
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      const required = ['#player-previous', '#player-next', '#player-toggle', '#player-progress', '#lyrics-toggle', '#player-download'];
      for (const selector of required) {
        const control = page.locator(selector);
        assert.ok(await control.isVisible(), `${selector} is hidden at ${width}px`);
        const box = await control.boundingBox();
        assert.ok(box.x >= -1 && box.x + box.width <= width + 1, `${selector} extends outside ${width}px viewport: ${JSON.stringify(box)}`);
      }
      const size = await page.evaluate(() => ({ width: innerWidth, scrollWidth: document.documentElement.scrollWidth }));
      assert.ok(size.scrollWidth <= size.width + 1, `mobile horizontal overflow: ${size.scrollWidth}/${size.width}`);
      await page.click('#lyrics-toggle');
      assert.ok(await page.locator('#lyrics-panel').isVisible());
      await page.click('#lyrics-close');
      await page.screenshot({ path: fileURLToPath(new URL(`player-${width}.png`, import.meta.url)), fullPage: true });
    }
    await page.setViewportSize({ width: 1280, height: 900 });
  });
  await check('reduced-motion-computed-styles', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const styles = await page.evaluate(() => ['.player-toggle', '.playlist-create', '.lyrics-line', '.skeleton', '.album-card'].map((selector) => {
      const element = document.querySelector(selector) || document.createElement('div');
      const detached = !element.isConnected;
      if (detached) { element.className = selector.slice(1); document.body.append(element); }
      const css = getComputedStyle(element);
      const result = { selector, animation: css.animationDuration, transition: css.transitionDuration, scroll: css.scrollBehavior };
      if (detached) element.remove();
      return result;
    }));
    for (const style of styles) {
      const timings = `${style.animation},${style.transition}`.split(',').map((time) => time.trim().endsWith('ms') ? parseFloat(time) / 1000 : parseFloat(time));
      assert.ok(timings.every((time) => time <= 0.001), `${style.selector} still animates under reduced-motion: ${JSON.stringify(style)}`);
      assert.equal(style.scroll, 'auto');
    }
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    return { styles };
  });
  await check('hundred-switches-observe-latency-and-memory', async () => {
    await playA();
    // CDP values are diagnostic counters, not OS RAM usage nor a before/after
    // optimization benchmark. GC makes retained JS heap more comparable.
    const cdp = await context.newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const before = { dom: await cdp.send('Memory.getDOMCounters'), heap: await cdp.send('Runtime.getHeapUsage') };
    const queueLength = () => page.evaluate(() => window.Spicetify.Queue.prevTracks.length + window.Spicetify.Queue.nextTracks.length + (window.Spicetify.Queue.current ? 1 : 0));
    const beforeQueue = await queueLength();
    const latencies = await page.evaluate(async () => {
      const timings = [];
      for (let index = 0; index < 100; index++) {
        const start = performance.now();
        await window.Spicetify.Player.playUri(index % 2 === 0 ? 'fixture:C' : 'fixture:A');
        timings.push(performance.now() - start);
      }
      window.Spicetify.Player.pause();
      return timings.sort((a, b) => a - b);
    });
    await page.waitForTimeout(250);
    await cdp.send('HeapProfiler.collectGarbage');
    const after = { dom: await cdp.send('Memory.getDOMCounters'), heap: await cdp.send('Runtime.getHeapUsage') };
    await cdp.detach();
    assert.equal(await page.locator('#player-title').textContent(), 'Fixture A');
    assert.equal(await queueLength(), beforeQueue, 'playUri must not append an occurrence on every switch');
    assert.ok(after.dom.nodes <= before.dom.nodes + 3, '100 switches must not retain a growing queue DOM');
    assert.ok(after.dom.jsEventListeners <= before.dom.jsEventListeners, '100 switches must not accumulate queue listeners');
    return { switches: 100, fixtureLatencyMs: { median: latencies[49], p95: latencies[94], max: latencies[99] }, before, after, delta: { nodes: after.dom.nodes - before.dom.nodes, listeners: after.dom.jsEventListeners - before.dom.jsEventListeners, retainedJsHeapBytes: after.heap.usedSize - before.heap.usedSize }, measurementLimit: 'single-run local fixtures; not provider latency or OS RAM; no baseline comparison' };
  });
  for (const provider of ['spotify', 'youtube']) await check(`${provider}-embed-retries-transient-script-failure`, async () => {
    const isolated = await browser.newContext({ serviceWorkers: 'block' });
    const retryErrors = [];
    let requests = 0;
    const endpoint = provider === 'spotify' ? 'https://open.spotify.com/embed/iframe-api/v1' : 'https://www.youtube.com/iframe_api';
    const script = provider === 'spotify' ? `window.onSpotifyIframeApiReady({ createController(element, options, ready) {
      const listeners = {};
      ready({ addListener(name, fn) { listeners[name] = fn; }, loadEntity() {}, pause() {},
        play() { window.fixtureRetriedProvider = true; listeners.playback_update?.({ data: { isPaused: false, position: 0, duration: 30000 } }); } });
    }});` : `window.YT = { PlayerState: { PLAYING: 1, PAUSED: 2, ENDED: 0 }, Player: class {
      constructor(element, options) { this.options = options; this.video = options.videoId || ''; setTimeout(() => options.events.onReady({ target: this }), 0); }
      setVolume() {} getCurrentTime() { return 0; } getDuration() { return 30; } getPlayerState() { return 1; }
      getVideoData() { return { video_id: this.video }; } pauseVideo() {}
      loadVideoById(id) { this.video = typeof id === 'string' ? id : id.videoId; this.playVideo(); }
      playVideo() { window.fixtureRetriedProvider = true; this.options.events.onStateChange({ data: 1 }); }
    }}; window.onYouTubeIframeAPIReady();`;
    try {
      await isolated.addInitScript((items) => localStorage.setItem('roquetify:favorites', JSON.stringify(items)), tracks);
      const retry = await isolated.newPage();
      retry.on('pageerror', (error) => retryErrors.push(error.message));
      await retry.route(endpoint, (route) => { requests++; return requests === 1 ? route.abort('failed') : route.fulfill({ contentType: 'text/javascript', body: script }); });
      await retry.goto(`http://127.0.0.1:${server.address().port}/#/library`);
      await retry.waitForFunction(() => window.Spicetify?.Player);
      const id = provider === 'spotify' ? 'fixture:S' : 'fixture:Y';
      await retry.evaluate((uri) => window.Spicetify.Player.playUri(uri), id);
      assert.equal(requests, 1, 'first API script request must fail deterministically');
      assert.match(await retry.locator('#source-status').textContent(), /bloqueada/, 'failed script must leave retryable user-visible state');
      await retry.evaluate((uri) => window.Spicetify.Player.playUri(uri), id);
      assert.equal(requests, 2, 'second playback intent must retry the failed script rather than reuse a poisoned promise');
      await retry.waitForFunction(() => window.fixtureRetriedProvider === true, null, { timeout: 1500 });
      assert.equal(await retry.locator('#player-toggle').getAttribute('aria-label'), 'Pausar');
      assert.deepEqual(retryErrors, []);
      return { requests, recovered: true };
    } finally { await isolated.close(); }
  });
  await check('no-uncaught-browser-errors', async () => assert.deepEqual(errors, []));
  console.log(JSON.stringify({ ok: results.every((item) => item.ok), fixtureOnly: true, requestedTitles, results, errors }));
  if (results.some((item) => !item.ok)) process.exitCode = 1;
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
}
