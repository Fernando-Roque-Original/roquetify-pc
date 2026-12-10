import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSpotifyAuth } from '../src/spotify-auth.mjs';
import { createYouTubeAuth } from '../src/youtube-auth.mjs';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';
import { createRoquetifyServer } from '../server.mjs';

const APP_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SPOTIFY_CLIENT_ID = 'b'.repeat(32);
const YT_CLIENT_ID = '123456789012-onda7test.apps.googleusercontent.com';
const ORIGIN = 'http://127.0.0.1:4173';
const PLAYLIST_ID = '37i9dQZF1DXcBWIGoYBM5M';

const cookiePair = (setCookie) => String(setCookie ?? '').split(';')[0];
const hmacSha1 = (chave, msg) =>
  new Uint8Array(createHmac('sha1', Buffer.from(chave)).update(Buffer.from(msg)).digest());

function makePathfinderTrack(index) {
  const idSuffix = String(index).padStart(10, '0');
  return {
    itemV2: {
      data: {
        uri: `spotify:track:aaaaaaaaaaaa${idSuffix}`,
        name: `Faixa ${index + 1}`,
        trackDuration: { totalMilliseconds: 185000 },
        artists: { items: [{ profile: { name: `Artista ${index + 1}` } }] },
        albumOfTrack: {
          coverArt: {
            sources: [
              { url: `https://i.scdn.co/image/t${index}_64`, width: 64, height: 64 },
              { url: `https://i.scdn.co/image/t${index}_640`, width: 640, height: 640 }
            ]
          }
        }
      }
    }
  };
}

test('createSpotifyAuth: externalBrowser true dispensa cookie no callback, usa Max-Age=43200 e autentica cookie do Electron', async () => {
  let now = 1_700_000_000_000;
  const auth = createSpotifyAuth({
    clientId: SPOTIFY_CLIENT_ID,
    now: () => now,
    fetchImpl: async () => Response.json({
      access_token: 'SPOTIFY-EXT-ACCESS',
      refresh_token: 'SPOTIFY-EXT-REFRESH',
      expires_in: 3600
    })
  });

  // Modo externo (RFC 8252)
  const started = auth.begin({ origin: ORIGIN, externalBrowser: true });
  assert.match(started.cookie, /Max-Age=43200/);
  const electronCookie = cookiePair(started.cookie);
  const state = new URL(started.url).searchParams.get('state');

  assert.equal(auth.connected(electronCookie), false);

  // Callback chega do Chrome/Edge SEM o cookie do Electron
  const finished = await auth.finish({ origin: ORIGIN, state, code: 'ext-code-1', cookie: '' });
  assert.equal(finished.connected, true);
  assert.equal(finished.externalBrowser, true);
  assert.equal(cookiePair(finished.cookie), electronCookie);

  // O cookie que o Electron ja guardava agora esta autenticado
  assert.equal(auth.connected(electronCookie), true);
  assert.equal(await auth.token(electronCookie), 'SPOTIFY-EXT-ACCESS');

  // State de uso unico bloqueia replay
  await assert.rejects(
    auth.finish({ origin: ORIGIN, state, code: 'ext-code-1', cookie: '' }),
    /inválida ou expirada/i
  );

  // Erro no modo externo carrega externalBrowser: true (expirado e recusado)
  const deniedStart = auth.begin({ origin: ORIGIN, externalBrowser: true });
  const deniedState = new URL(deniedStart.url).searchParams.get('state');
  await assert.rejects(
    auth.finish({ origin: ORIGIN, state: deniedState, error: 'access_denied', cookie: '' }),
    (err) => err.externalBrowser === true
  );

  const expStart = auth.begin({ origin: ORIGIN, externalBrowser: true });
  const expState = new URL(expStart.url).searchParams.get('state');
  now += 601_000;
  await assert.rejects(
    auth.finish({ origin: ORIGIN, state: expState, code: 'late-code', cookie: '' }),
    (err) => err.externalBrowser === true && /inválida ou expirada/i.test(err.message)
  );

  // Modo navegador padrao (externalBrowser: false) mantem Max-Age=600 e exige cookie
  const normalStart = auth.begin({ origin: ORIGIN, externalBrowser: false });
  assert.match(normalStart.cookie, /Max-Age=600/);
  const normalState = new URL(normalStart.url).searchParams.get('state');
  await assert.rejects(
    auth.finish({ origin: ORIGIN, state: normalState, code: 'code-no-cookie', cookie: '' }),
    (err) => err.externalBrowser === undefined && /inválida ou expirada/i.test(err.message)
  );
});

test('createYouTubeAuth: externalBrowser true dispensa cookie no callback e autentica sessao do Electron; false mantem validacao estrita', async () => {
  let now = 1_700_000_000_000;
  const auth = createYouTubeAuth({
    now: () => now,
    fetchImpl: async (url) => {
      const href = String(url);
      if (href === 'https://oauth2.googleapis.com/token') {
        return Response.json({ access_token: 'YT-EXT-TOKEN', expires_in: 3600 });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/channels?')) {
        return Response.json({ items: [{ snippet: { title: 'Canal Desktop RFC8252' } }] });
      }
      throw new Error(`Unexpected URL: ${href}`);
    }
  });

  // Modo externo
  const started = auth.start({ clientId: YT_CLIENT_ID, origin: ORIGIN, externalBrowser: true });
  assert.match(started.cookie, /^roquetify_yt_session=[A-Za-z0-9_-]+; HttpOnly; SameSite=Lax; Path=\/$/);
  const electronCookie = cookiePair(started.cookie);
  const state = new URL(started.authorizeUrl).searchParams.get('state');

  assert.equal(auth.status(electronCookie, ORIGIN).connected, false);

  // Callback sem cookieHeader (navegador externo)
  const cb = await auth.callback({ code: 'yt-ext-code', state, cookieHeader: '' });
  assert.deepEqual(cb, { ok: true, channelTitle: 'Canal Desktop RFC8252', externalBrowser: true });

  // Cookie do Electron agora autenticado
  assert.deepEqual(auth.status(electronCookie, ORIGIN), {
    connected: true,
    redirectUri: `${ORIGIN}/api/youtube/callback`,
    channelTitle: 'Canal Desktop RFC8252'
  });
  assert.equal(auth.token(electronCookie), 'YT-EXT-TOKEN');

  // Replay bloqueado
  await assert.rejects(
    auth.callback({ code: 'yt-ext-code', state, cookieHeader: '' }),
    /inválida ou expirada/i
  );

  // Erro de recusa em externalBrowser anexa externalBrowser: true
  const denied = auth.start({ clientId: YT_CLIENT_ID, origin: ORIGIN, externalBrowser: true });
  await assert.rejects(
    auth.callback({
      error: 'access_denied',
      state: new URL(denied.authorizeUrl).searchParams.get('state'),
      cookieHeader: ''
    }),
    (err) => err.externalBrowser === true && /cancelada|recusada/i.test(err.message)
  );

  // Expirado em externalBrowser anexa externalBrowser: true
  const exp = auth.start({ clientId: YT_CLIENT_ID, origin: ORIGIN, externalBrowser: true });
  now += 10 * 60 * 1000 + 1;
  await assert.rejects(
    auth.callback({
      code: 'late',
      state: new URL(exp.authorizeUrl).searchParams.get('state'),
      cookieHeader: ''
    }),
    (err) => err.externalBrowser === true && /inválida ou expirada/i.test(err.message)
  );

  // Modo navegador (externalBrowser: false) continua exigindo cookieHeader
  const normal = auth.start({ clientId: YT_CLIENT_ID, origin: ORIGIN, externalBrowser: false });
  await assert.rejects(
    auth.callback({
      code: 'normal-code',
      state: new URL(normal.authorizeUrl).searchParams.get('state'),
      cookieHeader: ''
    }),
    (err) => err.externalBrowser === undefined && /inválida ou expirada/i.test(err.message)
  );
});

test('spotifyAuth.listPlaylists: exige autenticacao 401 e mapeia playlists, capas, contagem e privacidade', async () => {
  const calls = [];
  let playlistsStatus = 200;
  const auth = createSpotifyAuth({
    clientId: SPOTIFY_CLIENT_ID,
    fetchImpl: async (url, init) => {
      const href = String(url);
      calls.push({ url: href, init });
      if (href === 'https://accounts.spotify.com/api/token') {
        return Response.json({ access_token: 'SECRET-SP-TOKEN', refresh_token: 'SECRET-RF', expires_in: 3600 });
      }
      if (href === 'https://api.spotify.com/v1/me/playlists?limit=50') {
        if (playlistsStatus !== 200) {
          return new Response('upstream secret error', { status: playlistsStatus });
        }
        return Response.json({
          items: [
            {
              id: 'plPrivate123',
              name: 'Treino Privado',
              public: false,
              collaborative: false,
              items: { total: 42 },
              owner: { display_name: 'Fernando' },
              images: [
                { url: 'https://i.scdn.co/image/small64', width: 64, height: 64 },
                { url: 'https://i.scdn.co/image/big640', width: 640, height: 640 },
                { url: 'https://i.scdn.co/image/med300', width: 300, height: 300 }
              ]
            },
            {
              id: 'plCollab456',
              name: 'Churrasco Collab',
              public: true,
              collaborative: true,
              tracks: { total: 17 },
              owner: { display_name: 'Galera' },
              images: [{ url: 'https://i.scdn.co/image/collab300', width: 300 }]
            },
            {
              id: 'plPublic789',
              name: '',
              public: true,
              collaborative: false,
              tracks: { total: 0 },
              owner: {},
              images: []
            }
          ]
        });
      }
      throw new Error(`Unexpected fetch URL: ${href}`);
    }
  });

  // Sem sessao -> 401
  await assert.rejects(
    auth.listPlaylists(''),
    (err) => err.httpStatus === 401 && /Conecte sua conta Spotify/i.test(err.message)
  );

  // Autentica
  const started = auth.begin({ origin: ORIGIN });
  const pendingCookie = cookiePair(started.cookie);
  const done = await auth.finish({
    origin: ORIGIN,
    state: new URL(started.url).searchParams.get('state'),
    code: 'code-ok',
    cookie: pendingCookie
  });
  const sessionCookie = cookiePair(done.cookie);

  const listed = await auth.listPlaylists(sessionCookie);
  assert.equal(JSON.stringify(listed).includes('SECRET-SP-TOKEN'), false);
  assert.deepEqual(listed, {
    items: [
      {
        id: 'plPrivate123',
        title: 'Treino Privado',
        itemCount: 42,
        thumbnailUrl: 'https://i.scdn.co/image/big640',
        privacy: 'private',
        owner: 'Fernando',
        url: 'https://open.spotify.com/playlist/plPrivate123'
      },
      {
        id: 'plCollab456',
        title: 'Churrasco Collab',
        itemCount: 17,
        thumbnailUrl: 'https://i.scdn.co/image/collab300',
        privacy: 'collaborative',
        owner: 'Galera',
        url: 'https://open.spotify.com/playlist/plCollab456'
      },
      {
        id: 'plPublic789',
        title: 'Playlist Spotify',
        itemCount: 0,
        thumbnailUrl: '',
        privacy: 'public',
        owner: '',
        url: 'https://open.spotify.com/playlist/plPublic789'
      }
    ]
  });

  const apiCall = calls.find((c) => c.url.includes('/v1/me/playlists'));
  assert.equal(apiCall.init.headers.authorization, 'Bearer SECRET-SP-TOKEN');
  assert.equal(apiCall.init.redirect, 'error');

  // Erros upstream sanitizados
  for (const [upstreamStatus, expectedStatus] of [[401, 401], [403, 403], [429, 429], [500, 502]]) {
    playlistsStatus = upstreamStatus;
    await assert.rejects(
      auth.listPlaylists(sessionCookie),
      (err) => err.httpStatus === expectedStatus && !err.message.includes('SECRET-SP-TOKEN') && !err.message.includes('upstream secret')
    );
  }
});

test('server.mjs: fluxo HTTP externalBrowser (Spotify + YouTube), HTML sem scripts e GET /api/spotify/playlists', async () => {
  const spotifyAuth = createSpotifyAuth({
    clientId: SPOTIFY_CLIENT_ID,
    fetchImpl: async (url) => {
      const href = String(url);
      if (href === 'https://accounts.spotify.com/api/token') {
        return Response.json({ access_token: 'SP-HTTP-TOKEN', refresh_token: 'SP-RF', expires_in: 3600 });
      }
      if (href === 'https://api.spotify.com/v1/me/playlists?limit=50') {
        return Response.json({
          items: [{ id: 'plHttp1', name: 'Minha HTTP', public: false, items: { total: 9 }, owner: { display_name: 'User' }, images: [{ url: 'https://i.scdn.co/image/http640', width: 640 }] }]
        });
      }
      throw new Error(`Unexpected Spotify fetch: ${href}`);
    }
  });
  const youtubeAuth = createYouTubeAuth({
    fetchImpl: async (url) => {
      const href = String(url);
      if (href === 'https://oauth2.googleapis.com/token') {
        return Response.json({ access_token: 'YT-HTTP-TOKEN', expires_in: 3600 });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/channels?')) {
        return Response.json({ items: [{ snippet: { title: 'Canal HTTP' } }] });
      }
      throw new Error(`Unexpected YT fetch: ${href}`);
    }
  });

  const server = createRoquetifyServer({ spotifyAuth, youtubeAuth });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body = {}, extra = {}) => fetch(origin + path, {
    method: 'POST',
    headers: { origin, 'content-type': 'application/json', ...extra },
    body: JSON.stringify(body)
  });

  try {
    // 1. /api/spotify/playlists sem autenticacao -> 401
    const unauthPl = await fetch(origin + '/api/spotify/playlists');
    assert.equal(unauthPl.status, 401);

    // 2. /api/spotify/auth/start com clientId invalido -> 400 com mensagem especifica do begin()
    const badStart = await post('/api/spotify/auth/start', { clientId: 'curto' });
    assert.equal(badStart.status, 400);
    const badJson = await badStart.json();
    assert.match(badJson.error, /Client ID/i);

    // 3. Spotify externalBrowser: true -> callback sem cookie devolve HTML 200 limpo e autentica Electron
    const spStart = await post('/api/spotify/auth/start', { externalBrowser: true });
    assert.equal(spStart.status, 200);
    const spSetCookie = spStart.headers.get('set-cookie');
    assert.match(spSetCookie, /Max-Age=43200/);
    const spElectronCookie = cookiePair(spSetCookie);
    const spStartJson = await spStart.json();
    assert.equal(spStartJson.url, spStartJson.authorizeUrl);
    const spState = new URL(spStartJson.url).searchParams.get('state');

    const spCb = await fetch(`${origin}/api/spotify/callback?state=${encodeURIComponent(spState)}&code=sp-ext-code`, { redirect: 'manual' });
    assert.equal(spCb.status, 200);
    assert.match(spCb.headers.get('content-type'), /^text\/html;\s*charset=utf-8/i);
    assert.equal(spCb.headers.get('cache-control'), 'no-store');
    const spHtml = await spCb.text();
    assert.match(spHtml, /Conta conectada ao Roquetify! Você já pode fechar esta guia e voltar para a janela do Roquetify\./);
    assert.doesNotMatch(spHtml, /<script/i);

    // Electron agora conectado e consegue listar playlists
    const spStatus = await (await fetch(origin + '/api/spotify/auth/status', { headers: { cookie: spElectronCookie } })).json();
    assert.equal(spStatus.connected, true);

    const spPlaylistsRes = await fetch(origin + '/api/spotify/playlists', { headers: { cookie: spElectronCookie } });
    assert.equal(spPlaylistsRes.status, 200);
    const spPlaylists = await spPlaylistsRes.json();
    assert.equal(spPlaylists.items.length, 1);
    assert.equal(spPlaylists.items[0].id, 'plHttp1');
    assert.equal(spPlaylists.items[0].thumbnailUrl, 'https://i.scdn.co/image/http640');

    // Spotify erro em externalBrowser -> HTML 400 sem scripts
    const spErrStart = await post('/api/spotify/auth/start', { externalBrowser: true });
    const spErrState = new URL((await spErrStart.json()).url).searchParams.get('state');
    const spErrCb = await fetch(`${origin}/api/spotify/callback?state=${encodeURIComponent(spErrState)}&error=access_denied`, { redirect: 'manual' });
    assert.equal(spErrCb.status, 400);
    assert.match(spErrCb.headers.get('content-type'), /^text\/html;\s*charset=utf-8/i);
    const spErrHtml = await spErrCb.text();
    assert.doesNotMatch(spErrHtml, /<script/i);

    // 4. YouTube externalBrowser: true -> callback sem cookie devolve HTML 200 limpo e autentica Electron
    const ytStart = await post('/api/youtube/auth/start', { clientId: YT_CLIENT_ID, externalBrowser: true });
    assert.equal(ytStart.status, 200);
    const ytElectronCookie = cookiePair(ytStart.headers.get('set-cookie'));
    const ytStartJson = await ytStart.json();
    assert.equal(ytStartJson.url, ytStartJson.authorizeUrl);
    const ytState = new URL(ytStartJson.url).searchParams.get('state');

    const ytCb = await fetch(`${origin}/api/youtube/callback?state=${encodeURIComponent(ytState)}&code=yt-ext-code`, { redirect: 'manual' });
    assert.equal(ytCb.status, 200);
    assert.match(ytCb.headers.get('content-type'), /^text\/html;\s*charset=utf-8/i);
    assert.equal(ytCb.headers.get('cache-control'), 'no-store');
    const ytHtml = await ytCb.text();
    assert.match(ytHtml, /Conta conectada ao Roquetify! Você já pode fechar esta guia e voltar para a janela do Roquetify\./);
    assert.doesNotMatch(ytHtml, /<script/i);

    const ytStatus = await (await fetch(origin + '/api/youtube/auth/status', { headers: { cookie: ytElectronCookie } })).json();
    assert.equal(ytStatus.connected, true);
    assert.equal(ytStatus.channelTitle, 'Canal HTTP');

    // YouTube erro em externalBrowser -> HTML 400 sem scripts
    const ytErrStart = await post('/api/youtube/auth/start', { clientId: YT_CLIENT_ID, externalBrowser: true });
    const ytErrState = new URL((await ytErrStart.json()).url).searchParams.get('state');
    const ytErrCb = await fetch(`${origin}/api/youtube/callback?state=${encodeURIComponent(ytErrState)}&error=access_denied`, { redirect: 'manual' });
    assert.equal(ytErrCb.status, 400);
    assert.match(ytErrCb.headers.get('content-type'), /^text\/html;\s*charset=utf-8/i);
    assert.doesNotMatch(await ytErrCb.text(), /<script/i);

    // 5. YouTube modo navegador (externalBrowser: false) mantem redirect 302
    const ytNormalStart = await post('/api/youtube/auth/start', { clientId: YT_CLIENT_ID, externalBrowser: false });
    const ytNormalCookie = cookiePair(ytNormalStart.headers.get('set-cookie'));
    const ytNormalState = new URL((await ytNormalStart.json()).url).searchParams.get('state');
    const ytNormalCb = await fetch(
      `${origin}/api/youtube/callback?state=${encodeURIComponent(ytNormalState)}&code=yt-normal-code`,
      { redirect: 'manual', headers: { cookie: ytNormalCookie } }
    );
    assert.equal(ytNormalCb.status, 302);
    assert.equal(ytNormalCb.headers.get('location'), '/?youtube=connected#/library');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Pathfinder pagina multi-pagina (> 500 faixas: 500 + 120 = 620) com status complete e provider-pagination', async () => {
  const allTracks = Array.from({ length: 620 }, (_, i) => makePathfinderTrack(i));
  const pathfinderRequests = [];
  const progressEvents = [];

  const fetchMock = async (url, init = {}) => {
    const href = String(url);
    if (href.includes('/api/server-time')) return Response.json({ serverTime: 1761600000 });
    if (href.includes('/api/token')) return Response.json({ accessToken: 'anon-token-620' });
    if (href.includes('api-partner.spotify.com/pathfinder/v2/query')) {
      const body = JSON.parse(init.body);
      const { offset, limit } = body.variables;
      pathfinderRequests.push({ offset, limit });
      const slice = allTracks.slice(offset, offset + limit);
      return Response.json({
        data: {
          playlistV2: {
            name: 'Mega Playlist 620',
            content: {
              totalCount: 620,
              items: slice
            }
          }
        }
      });
    }
    throw new Error(`Unexpected URL: ${href}`);
  };

  const result = await fetchPlaylistImport(
    {
      provider: 'spotify',
      id: PLAYLIST_ID,
      publicPreview: true,
      onProgress: (p) => progressEvents.push(p)
    },
    fetchMock,
    hmacSha1
  );

  assert.equal(result.name, 'Mega Playlist 620');
  assert.equal(result.tracks.length, 620);
  assert.equal(result.tracks[0].position, 0);
  assert.equal(result.tracks[499].position, 499);
  assert.equal(result.tracks[500].position, 500);
  assert.equal(result.tracks[619].position, 619);
  assert.equal(result.tracks[619].name, 'Faixa 620');
  assert.equal(result.tracks[619].artworkUrl, 'https://i.scdn.co/image/t619_640');
  assert.equal(result.warnings.length, 0);
  assert.deepEqual(result.importCompleteness, {
    status: 'complete',
    receivedCount: 620,
    sourceCount: 620,
    evidence: 'provider-pagination'
  });
  assert.deepEqual(pathfinderRequests, [
    { offset: 0, limit: 500 },
    { offset: 500, limit: 500 }
  ]);
  assert.deepEqual(progressEvents, [
    { provider: 'spotify', id: PLAYLIST_ID, pages: 1, loaded: 500 },
    { provider: 'spotify', id: PLAYLIST_ID, pages: 2, loaded: 620 }
  ]);
});

test('Pathfinder marca partial quando fonte interrompe antes do total e respeita cancelamento entre paginas', async () => {
  const firstPage = Array.from({ length: 500 }, (_, i) => makePathfinderTrack(i));

  // Caso 1: pagina 2 volta vazia embora totalCount seja 750 -> partial + aviso
  const partialResult = await fetchPlaylistImport(
    { provider: 'spotify', id: PLAYLIST_ID, publicPreview: true },
    async (url, init = {}) => {
      const href = String(url);
      if (href.includes('/api/server-time')) return Response.json({ serverTime: 1761600000 });
      if (href.includes('/api/token')) return Response.json({ accessToken: 'anon-partial' });
      if (href.includes('pathfinder')) {
        const { offset } = JSON.parse(init.body).variables;
        return Response.json({
          data: {
            playlistV2: {
              name: 'Parcial 750',
              content: { totalCount: 750, items: offset === 0 ? firstPage : [] }
            }
          }
        });
      }
      throw new Error(`Unexpected URL: ${href}`);
    },
    hmacSha1
  );
  assert.equal(partialResult.tracks.length, 500);
  assert.equal(partialResult.importCompleteness.status, 'partial');
  assert.equal(partialResult.importCompleteness.evidence, 'provider-pagination');
  assert.equal(partialResult.importCompleteness.sourceCount, 750);
  assert.ok(partialResult.warnings.some((w) => w.code === 'PLAYLIST_INCOMPLETE'));

  // Caso 2: cancelamento na pagina 1 nao solicita pagina 2 nem cai no embed
  const controller = new AbortController();
  let callsToPathfinder = 0;
  let calledEmbed = false;
  await assert.rejects(
    fetchPlaylistImport(
      {
        provider: 'spotify',
        id: PLAYLIST_ID,
        publicPreview: true,
        signal: controller.signal,
        onProgress: () => controller.abort()
      },
      async (url) => {
        const href = String(url);
        if (href.includes('/api/server-time')) return Response.json({ serverTime: 1761600000 });
        if (href.includes('/api/token')) return Response.json({ accessToken: 'anon-cancel' });
        if (href.includes('pathfinder')) {
          callsToPathfinder += 1;
          return Response.json({
            data: { playlistV2: { name: 'Cancelada', content: { totalCount: 900, items: firstPage } } }
          });
        }
        if (href.includes('/embed/')) calledEmbed = true;
        throw new Error(`Unexpected URL: ${href}`);
      },
      hmacSha1
    ),
    { name: 'AbortError' }
  );
  assert.equal(callsToPathfinder, 1);
  assert.equal(calledEmbed, false);
});

test('Fallback Embed do Spotify preserva artworkUrl em 100% das faixas (capa por faixa, imageUrl e fallback da playlist)', async () => {
  const nextData = {
    props: {
      pageProps: {
        state: {
          data: {
            entity: {
              type: 'playlist',
              id: PLAYLIST_ID,
              title: 'Embed Com Capas',
              visualIdentity: {
                image: [
                  { url: 'https://image-cdn-ak.spotifycdn.com/image/playlist_64', maxWidth: 64, maxHeight: 64 },
                  { url: 'https://image-cdn-ak.spotifycdn.com/image/playlist_640', maxWidth: 640, maxHeight: 640 }
                ]
              },
              trackList: [
                {
                  uri: 'spotify:track:1111111111111111111111',
                  title: 'Faixa Com CoverArt',
                  subtitle: 'Artista Um, Feat Dois',
                  duration: 210000,
                  coverArt: {
                    sources: [
                      { url: 'https://i.scdn.co/image/track1_64', width: 64, height: 64 },
                      { url: 'https://i.scdn.co/image/track1_640', width: 640, height: 640 }
                    ]
                  }
                },
                {
                  uri: 'spotify:track:2222222222222222222222',
                  title: 'Faixa Com ImageUrl',
                  subtitle: 'Artista Dois',
                  duration: 190000,
                  imageUrl: 'https://i.scdn.co/image/track2_direct'
                },
                {
                  uri: 'spotify:track:3333333333333333333333',
                  title: 'Faixa Sem Capa Propria',
                  subtitle: 'Artista Tres',
                  duration: 205000
                }
              ]
            }
          }
        }
      }
    }
  };
  const embedHtml = `<!doctype html><html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(nextData)}</script></body></html>`;

  const requestedUrls = [];
  const result = await fetchPlaylistImport(
    { provider: 'spotify', id: PLAYLIST_ID, publicPreview: true },
    async (url) => {
      const href = String(url);
      requestedUrls.push(href);
      if (href === `https://open.spotify.com/embed/playlist/${PLAYLIST_ID}`) {
        return new Response(embedHtml, { status: 200, headers: { 'content-type': 'text/html' } });
      }
      // Simula falha do Pathfinder para forcar fallback Embed
      return new Response('unavailable', { status: 503 });
    },
    hmacSha1
  );

  assert.ok(requestedUrls.includes(`https://open.spotify.com/embed/playlist/${PLAYLIST_ID}`));
  assert.equal(result.importCompleteness.evidence, 'public-embed');
  assert.equal(result.tracks.length, 3);
  assert.equal(result.tracks[0].artworkUrl, 'https://i.scdn.co/image/track1_640');
  assert.equal(result.tracks[1].artworkUrl, 'https://i.scdn.co/image/track2_direct');
  assert.equal(result.tracks[2].artworkUrl, 'https://image-cdn-ak.spotifycdn.com/image/playlist_640');
  assert.ok(result.tracks.every((t) => typeof t.artworkUrl === 'string' && t.artworkUrl.startsWith('https://')));
});

test('Electron IPC: preload expoe abrirUrlExterna/focarJanela e main protege canais com veioDoApp(event) + HTTPS', async () => {
  const preload = await readFile(join(APP_DIR, 'electron', 'preload.cjs'), 'utf8');
  const main = await readFile(join(APP_DIR, 'electron', 'main.mjs'), 'utf8');

  assert.match(preload, /abrirUrlExterna:\s*\(url\)\s*=>\s*ipcRenderer\.invoke\("roquetify:abrir-url-externa",\s*String\(url \|\| ""\)\)/);
  assert.match(preload, /focarJanela:\s*\(\)\s*=>\s*ipcRenderer\.invoke\("roquetify:focar-janela"\)/);

  assert.match(main, /ipcMain\.handle\("roquetify:abrir-url-externa",\s*async\s*\(event,\s*url\)/);
  assert.match(main, /veioDoApp\(event\)\) return recusarPorOrigem\("roquetify:abrir-url-externa"\)/);
  assert.match(main, /parsed\.protocol !== "https:"/);
  assert.match(main, /shell\.openExternal\(parsed\.href\)/);

  assert.match(main, /ipcMain\.handle\("roquetify:focar-janela",\s*async\s*\(event\)/);
  assert.match(main, /veioDoApp\(event\)\) return recusarPorOrigem\("roquetify:focar-janela"\)/);
  assert.match(main, /BrowserWindow\.fromWebContents\(event\.sender\)/);
  assert.match(main, /janela\.isMinimized\(\)\)\s*janela\.restore\(\)/);
  assert.match(main, /janela\.show\(\);\s*janela\.focus\(\);/);
});
