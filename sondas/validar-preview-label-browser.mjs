// Classificação visual real; áudio e provedores sintéticos, sem contas nem rede externa.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createRoquetifyServer } from '../server.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.ROQUETIFY_PLAYWRIGHT_MODULE || 'C:/Users/ferna/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const base = { type: 'tracks', creator: 'Fixture', durationSeconds: 175 };
const tracks = ['deezer', 'itunes', 'spotify'].map((source, i) => ({ ...base, id: `fixture:${i}`,
  name: `Resolver ${source}`, source, sourceLabel: source === 'deezer' ? 'Deezer · prévia oficial de 30 s' : `${source} · resolver ao tocar`, playbackType: 'youtube-resolve',
  streamUrl: `resolve:${i}`, playbackScope: 'preview', previewSeconds: 30 }));
tracks.push({ ...base, id: 'fixture:preview', name: 'Prévia real', source: 'deezer',
  sourceLabel: 'Deezer', playbackType: 'audio', streamUrl: '/api/fixture-audio', playbackScope: 'preview', previewSeconds: 30 });
tracks.push({ ...base, id: 'fixture:full', name: 'Full resolvida', source: 'deezer', catalogSource: 'deezer',
  sourceLabel: 'YouTube Music', playbackSource: 'youtube-music', playbackType: 'audio',
  streamUrl: '/api/fixture-audio', playbackScope: 'full', previewSeconds: 0 });
const wav = Buffer.alloc(44 + 16000 * 175);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(16000, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.ROQUETIFY_CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
  const context = await browser.newContext({ serviceWorkers: 'block' });
  await context.addInitScript(tracks => {
    localStorage.setItem('roquetify:favorites', JSON.stringify(tracks));
    localStorage.setItem('roquetify:autoplay', 'false');
  }, tracks);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/fixture-audio') return route.fulfill({ contentType: 'audio/wav', body: wav });
    if (path === '/api/providers') return route.fulfill({ json: { providers: ['deezer', 'itunes', 'spotify'].map(id =>
      ({ id, label: id, configured: true, audioScope: 'preview', previewSeconds: 30, seekable: false })) } });
    if (path === '/api/music-resolve') return route.fulfill({ json: { item: { ...tracks.at(-1), seekable: true } } });
    return route.fulfill({ json: { items: [], tracks: [], sections: {}, providers: [] } });
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/#/library`);
  await page.waitForFunction(() => window.Spicetify?.Player);
  await page.waitForFunction(() => document.querySelectorAll('.library-row-source').length === 5);
  const labels = await page.locator('.library-row-source').evaluateAll(nodes => nodes.map(n =>
    ({ text: n.textContent, title: n.title, preview: n.classList.contains('library-row-source--preview') })));
  assert.deepEqual(labels.map(x => x.preview), [false, false, false, true, false]);
  for (const index of [0, 1, 2, 4]) assert.doesNotMatch(`${labels[index].text} ${labels[index].title}`, /amostra|pr[eé]via|30\s?s/i);
  assert.match(labels[3].text, /amostra 30s/);
  assert.match(labels[3].title, /Amostra de 30s/);
  await page.evaluate(async () => {
    document.querySelector('#audio-player').muted = true;
    await window.Spicetify.Player.playUri('fixture:0');
  });
  await page.waitForFunction(() => !document.querySelector('#audio-player').paused);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('roquetify:playback-session') || 'null')?.currentTrack?.playbackScope === 'full');
  const playing = await page.evaluate(() => ({ scope: JSON.parse(localStorage.getItem('roquetify:playback-session') || 'null')?.currentTrack?.playbackScope,
    duration: document.querySelector('#audio-player').duration }));
  assert.equal(playing.duration, 175);
  assert.equal(playing.scope, 'full');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ synthetic: true, labels, playing, errors }));
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
