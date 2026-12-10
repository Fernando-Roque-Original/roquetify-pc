import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLATFORM_FILTERS,
  normalizarFontesBusca,
  serializarFontesBusca,
  extrairAtalhoPlataformaDaBusca,
  modoDeduplicacaoParaFontes,
  alternarFonteNaBarra,
} from '../src/search-sources.mjs';
import {
  ehUrlStreamHearthisValida,
  mapHearthisTrack,
  limparCacheHearthis,
} from '../src/hearthis.mjs';
import {
  mapMusicBrainzRecording,
  mapSpotifyTrack,
} from '../src/providers.js';
import { mapSoundCloudTrack } from '../src/soundcloud.mjs';
import { createAppUpdater, ehUrlAtualizacaoPermitida } from '../src/app-updater.mjs';
import { createRoquetifyServer } from '../server.mjs';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('Onda 18 search-sources: normalização, @atalhos, alternância híbrida e dedup intra-provider', () => {
  assert.ok(PLATFORM_FILTERS.length >= 12);
  assert.deepEqual(normalizarFontesBusca('sc,bc,yt'), ['youtube-music', 'soundcloud', 'bandcamp']);
  assert.deepEqual(normalizarFontesBusca('all,soundcloud'), []);
  assert.equal(serializarFontesBusca(['bc', 'sc']), 'soundcloud,bandcamp');

  assert.deepEqual(extrairAtalhoPlataformaDaBusca('@sc lofi beats'), {
    query: 'lofi beats',
    sources: ['soundcloud'],
    hadShortcut: true,
  });
  assert.deepEqual(extrairAtalhoPlataformaDaBusca('@sp @dz Filipe Ret'), {
    query: 'Filipe Ret',
    sources: ['spotify', 'deezer'],
    hadShortcut: true,
  });
  assert.deepEqual(extrairAtalhoPlataformaDaBusca('@ht techno set'), {
    query: 'techno set',
    sources: ['hearthis'],
    hadShortcut: true,
  });
  assert.deepEqual(extrairAtalhoPlataformaDaBusca('@local minhas gravacoes'), {
    query: 'minhas gravacoes',
    sources: ['local'],
    hadShortcut: true,
  });
  // URLs, letra: e @ sem termo restante não viram filtro
  assert.equal(extrairAtalhoPlataformaDaBusca('https://open.spotify.com/track/123').hadShortcut, false);
  assert.equal(extrairAtalhoPlataformaDaBusca('letra: @sc teste').hadShortcut, false);
  assert.equal(extrairAtalhoPlataformaDaBusca('@sc').hadShortcut, false);

  assert.equal(modoDeduplicacaoParaFontes(['soundcloud']), 'intra-provider');
  assert.equal(modoDeduplicacaoParaFontes(['soundcloud', 'bandcamp']), 'cross-provider');
  assert.equal(modoDeduplicacaoParaFontes([]), 'cross-provider');

  // Clique simples (Choice Chip) vs Ctrl+clique / Combinar (Filter Chip)
  assert.deepEqual(alternarFonteNaBarra([], 'soundcloud'), ['soundcloud']);
  assert.deepEqual(alternarFonteNaBarra(['soundcloud'], 'soundcloud'), []);
  assert.deepEqual(alternarFonteNaBarra(['soundcloud'], 'bandcamp'), ['bandcamp']);
  assert.deepEqual(alternarFonteNaBarra(['soundcloud'], 'bandcamp', { multi: true }), ['soundcloud', 'bandcamp']);
  assert.deepEqual(alternarFonteNaBarra(['soundcloud', 'bandcamp'], 'soundcloud', { multi: true }), ['bandcamp']);
  assert.deepEqual(alternarFonteNaBarra(['soundcloud'], 'all', { multi: true }), []);
});

test('Onda 18 hearthis + providers + soundcloud: SSRF, ISRC objeto, artistNames e rejeição SNIP Go+', () => {
  limparCacheHearthis();
  assert.equal(ehUrlStreamHearthisValida('https://listen.hearthis.at/track.mp3'), true);
  assert.equal(ehUrlStreamHearthisValida('https://evil.example.com/track.mp3'), false);
  assert.equal(ehUrlStreamHearthisValida('http://listen.hearthis.at/track.mp3'), false);

  const ht = mapHearthisTrack({
    id: '987654',
    title: 'Deep House Live Set',
    duration: '3600',
    stream_url: 'https://listen.hearthis.at/987654/stream.mp3',
    artwork_url_retina: 'https://images.hearthis.at/987654.jpg',
    permalink_url: 'https://hearthis.at/dj/deep-house/',
    user: { username: 'DJ Test' },
    genre: 'Deep House',
  });
  assert.ok(ht);
  assert.equal(ht.id, 'hearthis:987654');
  assert.equal(ht.streamUrl, '/api/hearthis-stream?id=987654');
  assert.equal(ht.playbackScope, 'full');
  assert.equal(ht.durationSeconds, 3600);

  // MusicBrainz ISRC como objeto não vira "[object Object]"
  const mb = mapMusicBrainzRecording({
    id: 'mb-1',
    title: 'Teste MB',
    'artist-credit': [{ name: 'Artista X' }],
    isrcs: [{ id: 'BRABC2600001' }],
  });
  assert.ok(mb);
  assert.ok(mb.tags.includes('BRABC2600001'));
  assert.equal(mb.tags.includes('[object Object]'), false);

  // Spotify preserva artistNames estruturado para casar colaborações
  const sp = mapSpotifyTrack({
    id: '4cOdK2wGLETKBW3PvgPWqT',
    name: 'SOLTO',
    duration_ms: 220000,
    artists: [{ name: 'Djonga' }, { name: 'Hot' }, { name: 'Coyote Beatz' }],
    external_ids: { isrc: 'BRABC2000123' },
    album: { name: 'Ladrão', images: [{ url: 'https://i.scdn.co/image/abc', width: 640 }] },
  });
  assert.ok(sp);
  assert.equal(sp.creator, 'Djonga, Hot, Coyote Beatz');
  assert.deepEqual(sp.artistNames, ['Djonga', 'Hot', 'Coyote Beatz']);
  assert.equal(sp.isrc, 'BRABC2000123');

  // SoundCloud rejeita prévia 30s Go+ (policy SNIP ou full_duration >> duration) e extrai ISRC
  assert.equal(mapSoundCloudTrack({ id: 10, title: 'Go+ Track', policy: 'SNIP', duration: 30000, full_duration: 210000 }), null);
  assert.equal(mapSoundCloudTrack({ id: 11, title: 'Snipped Track', duration: 30000, full_duration: 240000 }), null);
  const scFull = mapSoundCloudTrack({
    id: 12,
    title: 'Full Remix',
    duration: 215000,
    full_duration: 215000,
    user: { username: 'Beatmaker' },
    publisher_metadata: { isrc: 'USRC17607839' },
  });
  assert.ok(scFull);
  assert.equal(scFull.isrc, 'USRC17607839');

  // Allowlist GitHub S3 redirect asset
  assert.equal(
    ehUrlAtualizacaoPermitida('https://github-production-release-asset-2e65be.s3.amazonaws.com/12345?sig=abc', 'roquetify-pc'),
    true
  );
  assert.equal(
    ehUrlAtualizacaoPermitida('https://other-bucket.s3.amazonaws.com/12345', 'roquetify-pc'),
    false
  );
});

test('Onda 18 HTTP: ?sources=spotify usa sessão PKCE, ?sources=hearthis filtra provedor e GET / serve OTA no Windows', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'roquetify-o18-http-'));
  const otaDir = join(dirTmp, 'ota-web');
  await mkdir(otaDir, { recursive: true });
  await writeFile(join(otaDir, 'index.html'), '<!doctype html><html lang="pt-BR"><body><!-- OTA_ROOT_WIN_OK --></body></html>', 'utf8');
  await writeFile(join(otaDir, 'ota-meta.json'), JSON.stringify({ baseVersion: '5.2.0', commitSha: '1234567890abcdef' }), 'utf8');

  const originalFetch = globalThis.fetch;
  const fetchedUrls = [];
  globalThis.fetch = async (url, opts) => {
    const u = String(url);
    fetchedUrls.push(u);
    if (u.startsWith('https://api.spotify.com/v1/search')) {
      return new Response(JSON.stringify({
        tracks: {
          items: [{
            id: '4cOdK2wGLETKBW3PvgPWqT',
            name: 'Faixa Spotify PKCE',
            duration_ms: 195000,
            artists: [{ name: 'Artista PKCE' }],
            external_ids: { isrc: 'BRPKC2600001' },
            album: { name: 'Disco PKCE', images: [{ url: 'https://i.scdn.co/image/pkce', width: 640 }] },
          }],
        },
        artists: { items: [] },
        albums: { items: [] },
        playlists: { items: [] },
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.startsWith('https://api-v2.hearthis.at/search')) {
      return new Response(JSON.stringify([{
        id: '554433',
        title: 'Underground Flip',
        duration: '240',
        stream_url: 'https://listen.hearthis.at/554433/stream.mp3',
        artwork_url: 'https://images.hearthis.at/554433.jpg',
        user: { username: 'DJ Underground' },
      }]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    return originalFetch(url, opts);
  };

  const mockSpotifyAuth = {
    status: () => ({ connected: true, user: { displayName: 'Yonsko' } }),
    token: async () => 'pkce-live-token-123',
  };
  const updater = createAppUpdater({ dataDir: dirTmp, currentVersion: '5.2.0' });
  const server = createRoquetifyServer({ dataDir: dirTmp, spotifyAuth: mockSpotifyAuth, appUpdater: updater });

  try {
    await new Promise((res) => server.listen(0, '127.0.0.1', res));
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}`;

    // 1. GET / deve servir o index.html de ota-web mesmo no Windows (normalize('/') === '\\')
    const rootResp = await originalFetch(`${base}/`);
    const rootHtml = await rootResp.text();
    assert.equal(rootResp.status, 200);
    assert.ok(rootHtml.includes('OTA_ROOT_WIN_OK'), 'GET / precisa resolver ota-web/index.html no Windows');

    // 2. ?sources=spotify consulta somente Spotify usando token PKCE sem precisar de CLIENT_SECRET
    fetchedUrls.length = 0;
    const spResp = await originalFetch(`${base}/api/music-search?q=pkce%20test&sources=spotify`);
    assert.equal(spResp.status, 200);
    const spJson = await spResp.json();
    assert.equal(spJson.providers.length, 1);
    assert.equal(spJson.providers[0].id, 'spotify');
    assert.equal(spJson.providers[0].ok, true);
    assert.equal(spJson.items.length, 1);
    assert.equal(spJson.items[0].name, 'Faixa Spotify PKCE');
    assert.equal(spJson.dedupMode, 'intra-provider');
    assert.ok(fetchedUrls.every((u) => u.includes('api.spotify.com')));

    // 3. ?sources=hearthis consulta somente Hearthis.at
    fetchedUrls.length = 0;
    const htResp = await originalFetch(`${base}/api/music-search?q=underground%20flip&sources=hearthis`);
    assert.equal(htResp.status, 200);
    const htJson = await htResp.json();
    assert.equal(htJson.providers.length, 1);
    assert.equal(htJson.providers[0].id, 'hearthis');
    assert.equal(htJson.items[0].streamUrl, '/api/hearthis-stream?id=554433');
    assert.ok(fetchedUrls.every((u) => u.includes('api-v2.hearthis.at')));
  } finally {
    globalThis.fetch = originalFetch;
    await new Promise((res) => server.close(res));
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test('Onda 18 UI & SW: #platform-nav existe no index.html e search-sources.mjs está no sw.js', async () => {
  const html = await readFile(join(APP_ROOT, 'index.html'), 'utf8');
  const sw = await readFile(join(APP_ROOT, 'sw.js'), 'utf8');
  assert.ok(html.includes('id="platform-nav"'));
  assert.ok(sw.includes('./src/search-sources.mjs?v=1'));
  assert.ok(sw.includes('./src/search.js?v=71'));
  assert.ok(sw.includes('./src/app.js?v=200'));
  assert.ok(sw.includes('./src/theme.css?v=76'));
});
