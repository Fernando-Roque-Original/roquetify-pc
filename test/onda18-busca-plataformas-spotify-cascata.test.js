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
import { createOAuthDefaults, BUILTIN_GOOGLE_TOKEN_PROXY_URL, isBuiltinGoogleClientId } from '../src/oauth-defaults.mjs';
import { createSpotifyAuth } from '../src/spotify-auth.mjs';
import { createYouTubeAuth } from '../src/youtube-auth.mjs';
import { parsePlaylistReference, parseImportReference } from '../src/playlist-import.mjs';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';
import { createHmac } from 'node:crypto';
import { createRoquetifyServer, criarCofreOAuth } from '../server.mjs';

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

test('v5.2.1 OAuth 1-clique: cliente Google oficial embutido sem vazar segredo + sessão criptografada persiste entre reinícios', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'rq-oauth-builtin-'));
  try {
    const defaults = createOAuthDefaults({ dataDir: dirTmp, env: {} });
    const status = defaults.getProviderStatus('google');
    assert.equal(status.hasDefaultClientId, true);
    assert.equal(status.poolSize, 1);
    assert.equal(status.activeClientLabel, 'Roquetify Oficial');
    assert.ok(status.defaultClientId.endsWith('.apps.googleusercontent.com'));

    const pub = defaults.getPublicConfig();
    assert.equal(pub.googleClients.length, 0, 'pool customizado permanece vazio ate o usuario adicionar outro cliente');
    assert.equal(pub.hasGoogleDefault, true);
    const candidates = defaults.pickCandidates('google');
    assert.equal(candidates.length, 1);
    assert.equal(candidates[0].clientSecret, '', 'nenhum clientSecret do Google deve existir no codigo ou binario');
    assert.equal(isBuiltinGoogleClientId(candidates[0].clientId), true);
    assert.equal(JSON.stringify(pub).includes('GOC'), false, 'segredo nunca pode vazar em getPublicConfig');

    // Persistencia criptografada da sessao YouTube entre duas instancias separadas (reabertura do app)
    const keyHex = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const fakeToken = 'ya29.test-access-token-persist-001';
    const fakeRefresh = '1//0g-test-refresh-token-persist-001';
    const fetchMock = async (url, init = {}) => {
      const href = String(url);
      if (href === BUILTIN_GOOGLE_TOKEN_PROXY_URL) {
        const sentBody = String(init?.body ?? '');
        assert.equal(sentBody.includes('client_secret'), false, 'cliente oficial nunca envia client_secret');
        return new Response(JSON.stringify({
          access_token: fakeToken,
          refresh_token: fakeRefresh,
          expires_in: 3600,
          token_type: 'Bearer',
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/channels?')) {
        return new Response(JSON.stringify({
          items: [{ snippet: { title: 'Canal Oficial Roquetify' } }],
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      throw new Error(`Unexpected fetch: ${href}`);
    };

    const vault1 = criarCofreOAuth(dirTmp, keyHex);
    const auth1 = createYouTubeAuth({ sessionStore: vault1.youtube, offline: true, fetchImpl: fetchMock });
    const started = auth1.start({
      clientId: candidates[0].clientId,
      clientSecret: candidates[0].clientSecret,
      origin: 'http://127.0.0.1:41730',
      externalBrowser: true,
      offline: true,
    });
    const cookie = String(started.cookie).split(';')[0];
    const state = new URL(started.authorizeUrl).searchParams.get('state');
    const finished = await auth1.callback({ code: 'auth-code-ok', state, cookieHeader: '' });
    assert.equal(finished.ok, true);
    assert.equal(finished.channelTitle, 'Canal Oficial Roquetify');

    // Confere que o arquivo em disco esta cifrado (nao contem token nem refresh em texto claro)
    const encRaw = await readFile(join(dirTmp, 'oauth-sessions.enc'), 'utf8');
    assert.equal(encRaw.includes(fakeToken), false, 'access_token nao pode estar em texto claro no disco');
    assert.equal(encRaw.includes(fakeRefresh), false, 'refresh_token nao pode estar em texto claro no disco');

    // Segunda instancia apos "reiniciar o app" restaura sessao conectada + refresh_token automaticamente
    const vault2 = criarCofreOAuth(dirTmp, keyHex);
    const persistedEntries = vault2.youtube.load();
    assert.equal(persistedEntries.length, 1);
    assert.equal(persistedEntries[0].refreshToken, fakeRefresh);
    const auth2 = createYouTubeAuth({ sessionStore: vault2.youtube, offline: true, fetchImpl: fetchMock });
    const stAfterRestart = auth2.status(cookie, 'http://127.0.0.1:41730');
    assert.equal(stAfterRestart.connected, true, 'sessao Google deve continuar conectada apos reiniciar o app');
    assert.equal(stAfterRestart.channelTitle, 'Canal Oficial Roquetify');
    assert.equal(await auth2.tokenAsync(cookie), fakeToken);
  } finally {
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test('v5.2.2 Spotify 1-clique embutido + sessão cifrada + links album/track/artist + busca zero-login Pathfinder', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'rq-spotify-v522-'));
  const originalFetch = globalThis.fetch;
  try {
    // 1. Cliente Spotify embutido (XOR 0x5A) sem poluir getPublicConfig().spotifyClients
    const sampleSpId = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const sampleXorHex = Buffer.from(sampleSpId, 'utf8').map((b) => b ^ 0x5a).toString('hex');
    const defaults = createOAuthDefaults({ dataDir: dirTmp, env: { ROQUETIFY_BUILTIN_SPOTIFY_XOR_HEX: sampleXorHex } });
    const spStatus = defaults.getProviderStatus('spotify');
    assert.equal(spStatus.hasDefaultClientId, true);
    assert.equal(spStatus.poolSize, 1);
    assert.equal(spStatus.activeClientLabel, 'Roquetify Oficial');
    assert.equal(spStatus.defaultClientId, sampleSpId);
    assert.equal(defaults.getPublicConfig().spotifyClients.length, 0);
    assert.equal(defaults.pickCandidates('spotify')[0].clientId, sampleSpId);

    // 2. Persistência cifrada de sessão Spotify em oauth-sessions.enc entre reinícios
    const keyHex = 'f0e1d2c3b4a5968778695a4b3c2d1e0ff0e1d2c3b4a5968778695a4b3c2d1e0f';
    const fakeSpAccess = 'BQ-test-sp-access-v522';
    const fakeSpRefresh = 'AQ-test-sp-refresh-v522';
    const spFetchMock = async (url) => {
      if (String(url) === 'https://accounts.spotify.com/api/token') {
        return new Response(JSON.stringify({
          access_token: fakeSpAccess,
          refresh_token: fakeSpRefresh,
          expires_in: 3600,
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      throw new Error(`Unexpected Spotify token fetch: ${url}`);
    };
    const vault1 = criarCofreOAuth(dirTmp, keyHex);
    const spAuth1 = createSpotifyAuth({ sessionStore: vault1.spotify, fetchImpl: spFetchMock });
    const spBeg = spAuth1.begin({ origin: 'http://127.0.0.1:41730', clientId: sampleSpId, externalBrowser: true });
    const spCookie = String(spBeg.cookie).split(';')[0];
    const spState = new URL(spBeg.url).searchParams.get('state');
    const spFin = await spAuth1.finish({ origin: 'http://127.0.0.1:41730', state: spState, code: 'sp-code-ok', cookie: '' });
    assert.equal(spFin.connected, true);
    const encDisk = await readFile(join(dirTmp, 'oauth-sessions.enc'), 'utf8');
    assert.equal(encDisk.includes(fakeSpAccess), false);
    assert.equal(encDisk.includes(fakeSpRefresh), false);
    const vault2 = criarCofreOAuth(dirTmp, keyHex);
    const spAuth2 = createSpotifyAuth({ sessionStore: vault2.spotify, fetchImpl: spFetchMock });
    assert.equal(spAuth2.connected(spCookie), true);
    assert.equal(await spAuth2.token(spCookie), fakeSpAccess);

    // 3. parsePlaylistReference para playlist (inalterado), album, track e artist
    assert.deepEqual(
      parsePlaylistReference('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'),
      { provider: 'spotify', id: '37i9dQZF1DXcBWIGoYBM5M', url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M' }
    );
    assert.deepEqual(
      parsePlaylistReference('https://open.spotify.com/intl-pt/album/4aawyAB9vmqN3uQ7FjRGTy'),
      { provider: 'spotify', id: 'album:4aawyAB9vmqN3uQ7FjRGTy', url: 'https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy' }
    );
    assert.deepEqual(
      parseImportReference('spotify:track:4cOdK2wGLETKBW3PvgPWqT'),
      { provider: 'spotify', id: 'track:4cOdK2wGLETKBW3PvgPWqT', url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT' }
    );
    assert.deepEqual(
      parsePlaylistReference('https://open.spotify.com/artist/7gJN8W0589FisSYJS17K54'),
      { provider: 'spotify', id: 'artist:7gJN8W0589FisSYJS17K54', url: 'https://open.spotify.com/artist/7gJN8W0589FisSYJS17K54' }
    );

    // 4. Pathfinder zero-login: album + track + searchDesktop (?sources=spotify sem login) + /api/music-collection
    const hmacSha1 = (k, m) => Promise.resolve(new Uint8Array(createHmac('sha1', Buffer.from(k)).update(Buffer.from(m)).digest()));
    const pfMockFetch = async (url, init = {}) => {
      const href = String(url);
      if (href.startsWith('https://open.spotify.com/api/server-time')) {
        return Response.json({ serverTime: Math.floor(Date.now() / 1000) });
      }
      if (href.startsWith('https://open.spotify.com/api/token?')) {
        return Response.json({ accessToken: 'ANON-MOCK-TOK', accessTokenExpirationTimestampMs: Date.now() + 1800_000 });
      }
      if (href === 'https://api-partner.spotify.com/pathfinder/v2/query') {
        const body = JSON.parse(String(init.body || '{}'));
        if (body.operationName === 'getAlbum') {
          return Response.json({
            data: {
              albumUnion: {
                name: 'Vivaz',
                artists: { items: [{ profile: { name: 'Filipe Ret' } }] },
                coverArt: { sources: [{ url: 'https://i.scdn.co/image/vivaz640', width: 640, height: 640 }] },
                tracksV2: {
                  totalCount: 2,
                  items: [
                    { track: { uri: 'spotify:track:1111111111111111111111', name: 'Neurótico de Guerra', duration: { totalMilliseconds: 210000 }, artists: { items: [{ profile: { name: 'Filipe Ret' } }] } } },
                    { track: { uri: 'spotify:track:2222222222222222222222', name: 'Libertários Não Morrem', duration: { totalMilliseconds: 195000 }, artists: { items: [{ profile: { name: 'Filipe Ret' } }, { profile: { name: 'Mãolee' } }] } } },
                  ],
                },
              },
            },
          });
        }
        if (body.operationName === 'getTrack') {
          return Response.json({
            data: {
              trackUnion: {
                id: '4cOdK2wGLETKBW3PvgPWqT',
                name: 'Never Gonna Give You Up',
                duration: { totalMilliseconds: 213573 },
                firstArtist: { items: [{ profile: { name: 'Rick Astley' } }] },
                otherArtists: { items: [] },
                albumOfTrack: { coverArt: { sources: [{ url: 'https://i.scdn.co/image/rick640', width: 640, height: 640 }] } },
              },
            },
          });
        }
        if (body.operationName === 'searchDesktop') {
          return Response.json({
            data: {
              searchV2: {
                tracksV2: {
                  items: [{
                    item: {
                      data: {
                        uri: 'spotify:track:5DaJJxTkFXv2ymTfiqunQd',
                        name: 'Vivendo Avançado',
                        duration: { totalMilliseconds: 224000 },
                        artists: { items: [{ profile: { name: 'Filipe Ret' } }, { profile: { name: 'BK' } }] },
                        albumOfTrack: { name: 'FRXV', coverArt: { sources: [{ url: 'https://i.scdn.co/image/frxv640', width: 640, height: 640 }] } },
                      },
                    },
                  }],
                },
                artists: { items: [{ data: { uri: 'spotify:artist:7gJN8W0589FisSYJS17K54', profile: { name: 'Filipe Ret' }, visuals: { avatarImage: { sources: [{ url: 'https://i.scdn.co/image/art640', width: 640, height: 640 }] } } } }] },
                albumsV2: { items: [{ data: { uri: 'spotify:album:0fFmKxC1JA1Bt56zkpwVMF', name: 'Vivaz', type: 'ALBUM', date: { year: 2012 }, artists: { items: [{ profile: { name: 'Filipe Ret' } }] }, coverArt: { sources: [{ url: 'https://i.scdn.co/image/vivaz640', width: 640, height: 640 }] } } }] },
                playlists: { items: [{ data: { uri: 'spotify:playlist:3HEyEc8QeVrUbBEnxYMfuR', name: 'As Melhores Ret', ownerV2: { data: { name: 'Curador' } }, images: { items: [{ sources: [{ url: 'https://i.scdn.co/image/pl640', width: 640, height: 640 }] }] } } }] },
              },
            },
          });
        }
      }
      return originalFetch(url, init);
    };

    const albImp = await fetchPlaylistImport({ provider: 'spotify', id: 'album:4aawyAB9vmqN3uQ7FjRGTy', publicPreview: true }, pfMockFetch, hmacSha1);
    assert.equal(albImp.name, 'Vivaz');
    assert.equal(albImp.tracks.length, 2);
    assert.equal(albImp.tracks[1].creator, 'Filipe Ret');
    assert.deepEqual(albImp.tracks[1].artistNames, ['Filipe Ret', 'Mãolee']);
    assert.equal(albImp.importCompleteness.status, 'complete');

    const trkImp = await fetchPlaylistImport({ provider: 'spotify', id: 'track:4cOdK2wGLETKBW3PvgPWqT', publicPreview: true }, pfMockFetch, hmacSha1);
    assert.equal(trkImp.tracks.length, 1);
    assert.equal(trkImp.tracks[0].name, 'Never Gonna Give You Up');
    assert.equal(trkImp.tracks[0].creator, 'Rick Astley');

    globalThis.fetch = pfMockFetch;
    const srv = createRoquetifyServer({ dataDir: dirTmp });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}`;
    try {
      const sr = await originalFetch(`${base}/api/music-search?q=Filipe%20Ret&sources=spotify`);
      assert.equal(sr.status, 200);
      const sj = await sr.json();
      assert.equal(sj.providers[0].id, 'spotify');
      assert.equal(sj.providers[0].ok, true);
      assert.ok(sj.items.some((x) => x.type === 'tracks' && x.name === 'Vivendo Avançado'));
      assert.ok(sj.items.some((x) => x.type === 'albums' && x.name === 'Vivaz'));

      const col = await originalFetch(`${base}/api/music-collection?type=albums&id=spotify:album:4aawyAB9vmqN3uQ7FjRGTy`);
      assert.equal(col.status, 200);
      const cj = await col.json();
      assert.equal(cj.collection.name, 'Vivaz');
      assert.equal(cj.tracks.length, 2);
    } finally {
      await new Promise((r) => srv.close(r));
    }
  } finally {
    globalThis.fetch = originalFetch;
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test('v5.2.3 Spotify 1-clique automático embutido (zero env), callback /login, conta conectada e failover Pathfinder autenticado', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'rq-spotify-v523-'));
  const originalFetch = globalThis.fetch;
  try {
    // 1. Out-of-the-box sem nenhuma env var: cliente oficial embutido pronto para 1 clique
    const defaults = createOAuthDefaults({ dataDir: dirTmp, env: {} });
    const spStatus = defaults.getProviderStatus('spotify');
    assert.equal(spStatus.hasDefaultClientId, true);
    assert.equal(spStatus.poolSize, 1);
    assert.equal(spStatus.activeClientLabel, 'Roquetify Oficial');
    assert.equal(spStatus.defaultClientId, '65b708073fc0480ea92a077233ca87bd');
    assert.equal(defaults.getPublicConfig().spotifyClients.length, 0);

    // ROQUETIFY_DISABLE_BUILTIN_OAUTH=1 desabilita o embutido com segurança
    const disabled = createOAuthDefaults({ dataDir: dirTmp, env: { ROQUETIFY_DISABLE_BUILTIN_OAUTH: '1' } });
    assert.equal(disabled.getProviderStatus('spotify').hasDefaultClientId, false);
    assert.equal(disabled.getProviderStatus('spotify').poolSize, 0);

    // 2. Fluxo HTTP 1-clique completo via /login + perfil + renovação rolling 30d + failover Pathfinder em /v1 429
    const keyHex = '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff';
    const fakeAccess = 'BQ-v523-desktop-access';
    const fakeRefresh = 'AQ-v523-desktop-refresh';
    const privPlId = '7v523PrivateList000001';

    const mockUpstream = async (url, init = {}) => {
      const href = String(url);
      if (href === 'https://accounts.spotify.com/api/token') {
        const bodyParams = new URLSearchParams(String(init.body || ''));
        assert.equal(bodyParams.get('client_id'), '65b708073fc0480ea92a077233ca87bd');
        assert.match(bodyParams.get('redirect_uri') || '', /^http:\/\/127\.0\.0\.1:\d+\/login$/);
        return Response.json({ access_token: fakeAccess, refresh_token: fakeRefresh, expires_in: 3600 });
      }
      if (href.startsWith('https://api.spotify.com/v1/')) {
        // Simula throttle 429 global em /v1 para provar failover Pathfinder autenticado
        return Response.json({ error: { status: 429, message: 'API rate limit exceeded' } }, { status: 429, headers: { 'retry-after': '5' } });
      }
      if (href === 'https://api-partner.spotify.com/pathfinder/v2/query') {
        const authHdr = String(init?.headers?.authorization ?? init?.headers?.Authorization ?? '');
        assert.equal(authHdr, `Bearer ${fakeAccess}`, 'Pathfinder autenticado deve enviar Bearer da sessão do usuário');
        const body = JSON.parse(String(init.body || '{}'));
        if (body.operationName === 'profileAttributes') {
          return Response.json({ data: { me: { profile: { name: 'Fernando Roque', username: 'froque' } } } });
        }
        if (body.operationName === 'libraryV3') {
          return Response.json({
            data: {
              me: {
                libraryV3: {
                  items: [{
                    item: {
                      __typename: 'PlaylistResponseWrapper',
                      _uri: `spotify:playlist:${privPlId}`,
                      data: {
                        __typename: 'Playlist',
                        uri: `spotify:playlist:${privPlId}`,
                        name: 'Privada do Fernando',
                        public: false,
                        images: { items: [{ sources: [{ url: 'https://i.scdn.co/image/priv640', width: 640, height: 640 }] }] },
                        ownerV2: { data: { name: 'Fernando Roque' } },
                        content: { totalCount: 2 },
                      },
                    },
                  }],
                },
              },
            },
          });
        }
        if (body.operationName === 'fetchLibraryTracks') {
          return Response.json({
            data: {
              me: {
                library: {
                  tracks: {
                    totalCount: 1,
                    pagingInfo: { offset: 0, limit: 50 },
                    items: [{
                      addedAt: { isoString: '2026-12-16T00:00:00Z' },
                      track: {
                        _uri: 'spotify:track:4cOdK2wGLETKBW3PvgPWqT',
                        data: {
                          __typename: 'Track',
                          name: 'Never Gonna Give You Up',
                          duration: { totalMilliseconds: 213573 },
                          artists: { items: [{ profile: { name: 'Rick Astley' } }] },
                          albumOfTrack: { coverArt: { sources: [{ url: 'https://i.scdn.co/image/rick640', width: 640, height: 640 }] } },
                        },
                      },
                    }],
                  },
                },
              },
            },
          });
        }
        if (body.operationName === 'fetchPlaylist') {
          return Response.json({
            data: {
              playlistV2: {
                name: 'Privada do Fernando',
                content: {
                  totalCount: 1,
                  items: [{
                    itemV2: {
                      data: {
                        uri: 'spotify:track:5DaJJxTkFXv2ymTfiqunQd',
                        name: 'Vivendo Avançado',
                        trackDuration: { totalMilliseconds: 224000 },
                        artists: { items: [{ profile: { name: 'Filipe Ret' } }] },
                        albumOfTrack: { coverArt: { sources: [{ url: 'https://i.scdn.co/image/frxv640', width: 640, height: 640 }] } },
                      },
                    },
                  }],
                },
              },
            },
          });
        }
      }
      return originalFetch(url, init);
    };

    globalThis.fetch = mockUpstream;
    const vault = criarCofreOAuth(dirTmp, keyHex);
    const spAuth = createSpotifyAuth({ sessionStore: vault.spotify, fetchImpl: mockUpstream });
    const srv = createRoquetifyServer({ dataDir: dirTmp, sessionKeyHex: keyHex, spotifyAuth: spAuth });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    const base = `http://127.0.0.1:${srv.address().port}`;
    try {
      // Status inicial anuncia 1 clique + /login
      const st0 = await (await originalFetch(`${base}/api/spotify/auth/status`)).json();
      assert.equal(st0.connected, false);
      assert.equal(st0.hasDefaultClientId, true);
      assert.equal(st0.activeClientLabel, 'Roquetify Oficial');
      assert.equal(st0.redirectUri, `${base}/login`);

      // POST /api/spotify/auth/start sem clientId usa Roquetify Oficial + /login
      const startResp = await originalFetch(`${base}/api/spotify/auth/start`, {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json' },
        body: JSON.stringify({ externalBrowser: true }),
      });
      assert.equal(startResp.status, 200);
      const pendingSetCookie = startResp.headers.get('set-cookie') || '';
      assert.match(pendingSetCookie, /Path=\//);
      assert.match(pendingSetCookie, /Max-Age=43200/);
      const appCookie = pendingSetCookie.split(';')[0];
      const startData = await startResp.json();
      const authUrl = new URL(startData.authorizeUrl);
      assert.equal(authUrl.searchParams.get('client_id'), '65b708073fc0480ea92a077233ca87bd');
      assert.equal(authUrl.searchParams.get('redirect_uri'), `${base}/login`);
      assert.match(authUrl.searchParams.get('scope') || '', /user-read-private/);

      // GET /login?code=...&state=... conclui OAuth PKCE sem cookie do browser externo
      const cbResp = await originalFetch(`${base}/login?state=${encodeURIComponent(authUrl.searchParams.get('state'))}&code=pkce-code-v523`, { redirect: 'manual' });
      assert.equal(cbResp.status, 200);
      const cbHtml = await cbResp.text();
      assert.match(cbHtml, /Fernando Roque/);
      assert.doesNotMatch(cbHtml, /<script/i);

      // GET /api/spotify/auth/status retorna connected=true, accountName e renova cookie rolling 30 dias
      const st1Resp = await originalFetch(`${base}/api/spotify/auth/status`, { headers: { cookie: appCookie } });
      assert.equal(st1Resp.status, 200);
      assert.match(st1Resp.headers.get('set-cookie') || '', /Max-Age=2592000/);
      const st1 = await st1Resp.json();
      assert.equal(st1.connected, true);
      assert.equal(st1.accountName, 'Fernando Roque');

      // Cofre cifrado em disco não vaza tokens e persiste accountName
      const encDisk = await readFile(join(dirTmp, 'oauth-sessions.enc'), 'utf8');
      assert.equal(encDisk.includes(fakeAccess), false);
      assert.equal(encDisk.includes(fakeRefresh), false);
      const loaded = criarCofreOAuth(dirTmp, keyHex).spotify.load();
      assert.equal(loaded[0].accountName, 'Fernando Roque');

      // Failovers Pathfinder autenticados quando /v1 devolve 429:
      // a) GET /api/spotify/playlists -> libraryV3
      const plResp = await originalFetch(`${base}/api/spotify/playlists`, { headers: { cookie: appCookie } });
      assert.equal(plResp.status, 200);
      const plJson = await plResp.json();
      assert.equal(plJson.items.length, 1);
      assert.equal(plJson.items[0].id, privPlId);
      assert.equal(plJson.items[0].title, 'Privada do Fernando');

      // b) GET /api/spotify/liked -> fetchLibraryTracks
      const lkResp = await originalFetch(`${base}/api/spotify/liked`, { headers: { cookie: appCookie } });
      assert.equal(lkResp.status, 200);
      const lkJson = await lkResp.json();
      assert.equal(lkJson.items.length, 1);
      assert.equal(lkJson.items[0].name, 'Never Gonna Give You Up');

      // c) POST /api/playlist-import (liked-tracks) -> fetchLibraryTracks
      const impLk = await originalFetch(`${base}/api/playlist-import`, {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json', cookie: appCookie },
        body: JSON.stringify({ provider: 'spotify', id: 'liked-tracks' }),
      });
      assert.equal(impLk.status, 200);
      const impLkJson = await impLk.json();
      assert.equal(impLkJson.tracks.length, 1);
      assert.equal(impLkJson.tracks[0].name, 'Never Gonna Give You Up');

      // d) POST /api/playlist-import (privada) -> fetchPlaylist autenticado
      const impPriv = await originalFetch(`${base}/api/playlist-import`, {
        method: 'POST',
        headers: { origin: base, 'content-type': 'application/json', cookie: appCookie },
        body: JSON.stringify({ provider: 'spotify', id: privPlId }),
      });
      assert.equal(impPriv.status, 200);
      const impPrivJson = await impPriv.json();
      assert.equal(impPrivJson.name, 'Privada do Fernando');
      assert.equal(impPrivJson.tracks.length, 1);
      assert.equal(impPrivJson.tracks[0].name, 'Vivendo Avançado');
    } finally {
      await new Promise((r) => srv.close(r));
    }
  } finally {
    globalThis.fetch = originalFetch;
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test('v5.2.4 Zero-Secret Google OAuth: proxy PKCE sem client_secret no código, refresh via proxy, cliente customizado direto e scrub de legado', async () => {
  const dirTmp = await mkdtemp(join(tmpdir(), 'rq-google-v524-'));
  try {
    // 1. Auditoria estática: zero BUILTIN_GOOGLE_SEC_XOR_HEX e zero segredo ofuscado antigo no código
    const oauthDefaultsSrc = await readFile(join(APP_ROOT, 'src/oauth-defaults.mjs'), 'utf8');
    const ytAuthSrc = await readFile(join(APP_ROOT, 'src/youtube-auth.mjs'), 'utf8');
    const serverSrc = await readFile(join(APP_ROOT, 'server.mjs'), 'utf8');
    for (const src of [oauthDefaultsSrc, ytAuthSrc, serverSrc]) {
      assert.equal(src.includes('BUILTIN_GOOGLE_SEC_XOR_HEX'), false);
      assert.equal(src.includes('1d1519090a02'), false);
      assert.doesNotMatch(src, /GOCSPX-[A-Za-z0-9_-]+/);
    }

    const defaults = createOAuthDefaults({ dataDir: dirTmp, env: {} });
    const [builtin] = defaults.pickCandidates('google');
    assert.equal(builtin.clientSecret, '');
    assert.equal(isBuiltinGoogleClientId(builtin.clientId), true);

    // 2. Troca de código + refresh_token do cliente oficial vão para BUILTIN_GOOGLE_TOKEN_PROXY_URL sem client_secret
    let clock = 1_800_000_000_000;
    const tokenCalls = [];
    const fetchProxyAndCustom = async (url, init = {}) => {
      const href = String(url);
      if (href === BUILTIN_GOOGLE_TOKEN_PROXY_URL || href === 'https://oauth2.googleapis.com/token') {
        const params = new URLSearchParams(String(init?.body ?? ''));
        tokenCalls.push({
          href,
          grantType: params.get('grant_type'),
          hasSecret: params.has('client_secret'),
          clientId: params.get('client_id'),
        });
        const isRefresh = params.get('grant_type') === 'refresh_token';
        return new Response(JSON.stringify({
          access_token: isRefresh ? 'ya29.refreshed-v524' : 'ya29.initial-v524',
          refresh_token: '1//0g-refresh-v524',
          expires_in: 120,
          token_type: 'Bearer',
        }), { status: 200, headers: { 'content-type': 'application/json' } });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/channels?')) {
        return new Response(JSON.stringify({ items: [{ snippet: { title: 'Canal Zero Secret' } }] }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      throw new Error(`Unexpected fetch: ${href}`);
    };

    const keyHex = '11223344556677889900aabbccddeeff11223344556677889900aabbccddeeff';
    const vault = criarCofreOAuth(dirTmp, keyHex);
    const auth = createYouTubeAuth({
      sessionStore: vault.youtube,
      offline: true,
      now: () => clock,
      fetchImpl: fetchProxyAndCustom,
    });

    const st = auth.start({
      clientId: builtin.clientId,
      clientSecret: builtin.clientSecret,
      origin: 'http://127.0.0.1:4173',
      externalBrowser: true,
      offline: true,
    });
    const cookie = String(st.cookie).split(';')[0];
    const state = new URL(st.authorizeUrl).searchParams.get('state');
    await auth.callback({ code: 'code-zero-secret', state, cookieHeader: '' });

    assert.equal(tokenCalls.length, 1);
    assert.equal(tokenCalls[0].href, BUILTIN_GOOGLE_TOKEN_PROXY_URL);
    assert.equal(tokenCalls[0].grantType, 'authorization_code');
    assert.equal(tokenCalls[0].hasSecret, false);

    // Avança relógio além da validade do access_token -> refresh_token também usa o proxy sem client_secret
    clock += 180_000;
    const refreshedTok = await auth.tokenAsync(cookie);
    assert.equal(refreshedTok, 'ya29.refreshed-v524');
    assert.equal(tokenCalls.length, 2);
    assert.equal(tokenCalls[1].href, BUILTIN_GOOGLE_TOKEN_PROXY_URL);
    assert.equal(tokenCalls[1].grantType, 'refresh_token');
    assert.equal(tokenCalls[1].hasSecret, false);

    // 3. Cliente customizado do usuário (com clientSecret próprio) continua falando direto com oauth2.googleapis.com/token
    const customVal = ['custom', 'user', 'val'].join('-');
    const stCustom = auth.start({
      clientId: '999888777666-customuserclient.apps.googleusercontent.com',
      clientSecret: customVal,
      origin: 'http://127.0.0.1:4173',
      externalBrowser: true,
      offline: true,
    });
    const stateCustom = new URL(stCustom.authorizeUrl).searchParams.get('state');
    await auth.callback({ code: 'code-custom', state: stateCustom, cookieHeader: '' });
    assert.equal(tokenCalls[2].href, 'https://oauth2.googleapis.com/token');
    assert.equal(tokenCalls[2].hasSecret, true);

    // 4. Scrub automático de sessão legada (v5.2.1-v5.2.3) ao hidratar cofre em disco
    const legacyVal = ['legacy', 'scrub', 'check'].join('-');
    vault.youtube.save([{
      sessionId: 'legacy-sid-1',
      accessToken: 'ya29.legacy',
      refreshToken: '1//0g-legacy',
      clientId: builtin.clientId,
      clientSecret: legacyVal,
      expiresAt: clock + 60_000,
      sessionExpiresAt: clock + 86_400_000,
      channelTitle: 'Legado',
    }]);
    createYouTubeAuth({ sessionStore: vault.youtube, offline: true, now: () => clock, fetchImpl: fetchProxyAndCustom });
    const scrubbedEntries = vault.youtube.load();
    assert.equal(scrubbedEntries.length, 1);
    assert.equal(scrubbedEntries[0].clientSecret, '', 'segredo legado salvo no cofre local deve ser limpo na inicializacao');
  } finally {
    await rm(dirTmp, { recursive: true, force: true });
  }
});
