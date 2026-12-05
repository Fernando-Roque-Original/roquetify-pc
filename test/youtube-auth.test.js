import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createYouTubeAuth, parseYouTubeChannelInput } from '../src/youtube-auth.mjs';
import { parsePlaylistReference } from '../src/playlist-import.mjs';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';

const CLIENT_ID = '123456789012-roquetifytest.apps.googleusercontent.com';
const ORIGIN = 'http://127.0.0.1:4173';

function cookiePair(setCookieHeader) {
  return String(setCookieHeader).split(';')[0];
}

function createHarness({ channelFails = false, tokenResponse = null } = {}) {
  let currentTime = 1_700_000_000_000;
  const calls = [];
  const auth = createYouTubeAuth({
    now: () => currentTime,
    fetchImpl: async (url, init = {}) => {
      const href = String(url);
      calls.push({ url: href, init });
      if (href === 'https://oauth2.googleapis.com/token') {
        if (typeof tokenResponse === 'function') return tokenResponse(href, init);
        return Response.json(tokenResponse ?? {
          access_token: 'yt-access-token-fixture',
          expires_in: 3600,
          token_type: 'Bearer'
        });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true')) {
        if (channelFails) return new Response('forbidden', { status: 403 });
        return Response.json({
          items: [{ snippet: { title: 'Canal Teste BR' } }]
        });
      }
      throw new Error(`Unexpected fetch URL: ${href}`);
    }
  });
  return {
    auth,
    calls,
    advance: (ms) => { currentTime += ms; }
  };
}

test('PKCE S256 math, Google OAuth authorize URL params e cookie de sessão', async () => {
  const { auth, calls } = createHarness();
  const started = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });

  assert.match(started.cookie, /^roquetify_yt_session=[A-Za-z0-9_-]+; HttpOnly; SameSite=Lax; Path=\/$/);

  const authUrl = new URL(started.authorizeUrl);
  assert.equal(authUrl.origin, 'https://accounts.google.com');
  assert.equal(authUrl.pathname, '/o/oauth2/v2/auth');
  assert.equal(authUrl.searchParams.get('client_id'), CLIENT_ID);
  assert.equal(authUrl.searchParams.get('redirect_uri'), `${ORIGIN}/api/youtube/callback`);
  assert.equal(authUrl.searchParams.get('response_type'), 'code');
  assert.equal(authUrl.searchParams.get('scope'), 'https://www.googleapis.com/auth/youtube.readonly');
  assert.equal(authUrl.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(authUrl.searchParams.get('access_type'), 'online');
  assert.equal(authUrl.searchParams.get('prompt'), 'select_account');

  const state = authUrl.searchParams.get('state');
  const challenge = authUrl.searchParams.get('code_challenge');
  assert.equal(state.length, 24); // 18 bytes base64url
  assert.equal(challenge.length, 43); // SHA-256 base64url

  const cb = await auth.callback({
    code: 'google-auth-code-123',
    state,
    cookieHeader: cookiePair(started.cookie)
  });
  assert.deepEqual(cb, { ok: true, channelTitle: 'Canal Teste BR' });

  const tokenCall = calls[0];
  assert.equal(tokenCall.url, 'https://oauth2.googleapis.com/token');
  assert.equal(tokenCall.init.method, 'POST');
  assert.equal(tokenCall.init.headers['content-type'], 'application/x-www-form-urlencoded');
  const body = new URLSearchParams(tokenCall.init.body);
  const verifier = body.get('code_verifier');
  assert.equal(verifier.length, 43); // 32 bytes base64url
  const recomputedChallenge = createHash('sha256').update(verifier).digest('base64url');
  assert.equal(recomputedChallenge, challenge);
  assert.equal(body.get('client_secret'), null);
});

test('origens loopback são aceitas e origens não-loopback ou clientId inválido são rejeitados', () => {
  const { auth } = createHarness();
  for (const okOrigin of ['http://127.0.0.1:4173', 'http://localhost:4173', 'http://[::1]:4173']) {
    const started = auth.start({ clientId: CLIENT_ID, origin: okOrigin });
    assert.equal(new URL(started.authorizeUrl).searchParams.get('redirect_uri'), `${okOrigin}/api/youtube/callback`);
    assert.equal(auth.status('', okOrigin).redirectUri, `${okOrigin}/api/youtube/callback`);
  }

  for (const badOrigin of [
    'http://evil.example:4173',
    'https://evil.example',
    'https://127.0.0.1:4173',
    'http://127.0.0.1.evil.example:4173',
    'http://192.168.1.10:4173',
    'http://127.0.0.1:4173/extra',
    'javascript:alert(1)',
    ''
  ]) {
    assert.throws(() => auth.start({ clientId: CLIENT_ID, origin: badOrigin }), /127\.0\.0\.1|localhost/i, badOrigin);
  }

  for (const badId of ['', 'curto', '   12345678901   ', 'client id com espaco']) {
    assert.throws(() => auth.start({ clientId: badId, origin: ORIGIN }), /Client ID/i);
  }
});

test('callback rejeita error OAuth, state trocado, cookie ausente/trocado, replay e fluxo expirado (> 10 min)', async () => {
  const { auth, calls, advance } = createHarness();

  // OAuth error
  const s0 = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const state0 = new URL(s0.authorizeUrl).searchParams.get('state');
  await assert.rejects(
    auth.callback({ error: 'access_denied', state: state0, cookieHeader: cookiePair(s0.cookie) }),
    /cancelada|recusada/i
  );

  // Missing cookie
  const s1 = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const state1 = new URL(s1.authorizeUrl).searchParams.get('state');
  await assert.rejects(
    auth.callback({ code: 'abc', state: state1, cookieHeader: '' }),
    /inválida ou expirada/i
  );
  // Pending flow was consumed on failed callback (no retry with same state)
  await assert.rejects(
    auth.callback({ code: 'abc', state: state1, cookieHeader: cookiePair(s1.cookie) }),
    /inválida ou expirada/i
  );

  // Mismatched state
  const s2 = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  await assert.rejects(
    auth.callback({ code: 'abc', state: 'state-invalido', cookieHeader: cookiePair(s2.cookie) }),
    /inválida ou expirada/i
  );

  // Missing code
  const s3 = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const state3 = new URL(s3.authorizeUrl).searchParams.get('state');
  await assert.rejects(
    auth.callback({ code: '', state: state3, cookieHeader: cookiePair(s3.cookie) }),
    /inválida ou expirada/i
  );

  // Expired (> 10 min)
  const s4 = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const state4 = new URL(s4.authorizeUrl).searchParams.get('state');
  advance(10 * 60 * 1000 + 1);
  await assert.rejects(
    auth.callback({ code: 'abc', state: state4, cookieHeader: cookiePair(s4.cookie) }),
    /inválida ou expirada/i
  );

  assert.equal(calls.length, 0);
});

test('troca de token envia client_secret apenas quando fornecido e nunca vaza segredos em erros ou URL', async () => {
  const { auth, calls } = createHarness({ channelFails: true });
  const secret = 'GOCSPX-ephemeral-secret-test';
  const started = auth.start({ clientId: CLIENT_ID, clientSecret: secret, origin: ORIGIN });

  assert.equal(started.authorizeUrl.includes(secret), false);
  assert.equal(started.cookie.includes(secret), false);

  const state = new URL(started.authorizeUrl).searchParams.get('state');
  const cb = await auth.callback({
    code: 'code-with-secret',
    state,
    cookieHeader: cookiePair(started.cookie)
  });
  // Channel lookup failed (403) -> gracefully falls back to channelTitle: null
  assert.deepEqual(cb, { ok: true, channelTitle: null });
  assert.equal(JSON.stringify(cb).includes(secret), false);

  const body = new URLSearchParams(calls[0].init.body);
  assert.equal(body.get('client_secret'), secret);

  // Failed exchange must never echo secret or code
  const failing = createHarness({
    tokenResponse: async () => { throw new Error(`leak ${secret}`); }
  });
  const sFail = failing.auth.start({ clientId: CLIENT_ID, clientSecret: secret, origin: ORIGIN });
  await assert.rejects(
    failing.auth.callback({
      code: 'code-fail',
      state: new URL(sFail.authorizeUrl).searchParams.get('state'),
      cookieHeader: cookiePair(sFail.cookie)
    }),
    (err) => !err.message.includes(secret) && !err.message.includes('code-fail')
  );
});

test('status(), token() com expiração e disconnect() gerenciam ciclo de sessão em RAM', async () => {
  const { auth, advance } = createHarness({
    tokenResponse: { access_token: 'yt-tok-live', expires_in: 180 }
  });

  assert.deepEqual(auth.status('', ORIGIN), {
    connected: false,
    redirectUri: `${ORIGIN}/api/youtube/callback`,
    channelTitle: null
  });

  const started = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const cookieHeader = cookiePair(started.cookie);
  assert.equal(auth.status(cookieHeader, ORIGIN).connected, false);
  assert.equal(auth.token(cookieHeader), null);

  await auth.callback({
    code: 'code-session',
    state: new URL(started.authorizeUrl).searchParams.get('state'),
    cookieHeader
  });

  assert.deepEqual(auth.status(cookieHeader, ORIGIN), {
    connected: true,
    redirectUri: `${ORIGIN}/api/youtube/callback`,
    channelTitle: 'Canal Teste BR'
  });
  assert.equal(auth.token(cookieHeader), 'yt-tok-live');

  // Disconnect clears RAM session and returns expired cookie
  const disconnected = auth.disconnect(cookieHeader);
  assert.equal(disconnected.ok, true);
  assert.match(disconnected.cookie, /^roquetify_yt_session=; HttpOnly; SameSite=Lax; Path=\/; Max-Age=0$/);
  assert.equal(auth.status(cookieHeader, ORIGIN).connected, false);
  assert.equal(auth.token(cookieHeader), null);

  // Reconnect and verify expiry margin: expiresAt = now + (expires_in - 60) * 1000 = +120s
  const s2 = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const c2 = cookiePair(s2.cookie);
  await auth.callback({ code: 'code-2', state: new URL(s2.authorizeUrl).searchParams.get('state'), cookieHeader: c2 });
  advance(119_000);
  assert.equal(auth.token(c2), 'yt-tok-live');
  advance(1_000); // now === expiresAt -> evicted
  assert.equal(auth.token(c2), null);
  assert.equal(auth.status(c2, ORIGIN).connected, false);
});

test('listPlaylists() caminho OAuth (mine=true) envia Bearer token e limita a 50 playlists', async () => {
  const calls = [];
  const auth = createYouTubeAuth({
    now: () => 1_700_000_000_000,
    fetchImpl: async (url, init = {}) => {
      const href = String(url);
      calls.push({ url: href, init });
      if (href === 'https://oauth2.googleapis.com/token') {
        return Response.json({ access_token: 'oauth-bearer-123', expires_in: 3600 });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/channels?')) {
        return Response.json({ items: [{ snippet: { title: 'Meu Canal OAuth' } }] });
      }
      if (href.startsWith('https://www.googleapis.com/youtube/v3/playlists?')) {
        const items = Array.from({ length: 55 }, (_, i) => ({
          id: `PLoauth_${i}`,
          snippet: {
            title: `Playlist ${i}`,
            thumbnails: { high: { url: `https://i.ytimg.com/vi/x${i}/hqdefault.jpg` } }
          },
          contentDetails: { itemCount: i + 1 },
          status: { privacyStatus: i % 2 === 0 ? 'private' : 'public' }
        }));
        return Response.json({ items });
      }
      throw new Error(`Unexpected URL: ${href}`);
    }
  });

  const started = auth.start({ clientId: CLIENT_ID, origin: ORIGIN });
  const cookieHeader = cookiePair(started.cookie);
  await auth.callback({
    code: 'code-oauth',
    state: new URL(started.authorizeUrl).searchParams.get('state'),
    cookieHeader
  });

  const result = await auth.listPlaylists({ cookieHeader });
  assert.equal(result.mode, 'oauth');
  assert.equal(result.channelTitle, 'Meu Canal OAuth');
  assert.equal(result.items.length, 50);
  assert.deepEqual(result.items[0], {
    id: 'PLoauth_0',
    title: 'Playlist 0',
    itemCount: 1,
    thumbnailUrl: 'https://i.ytimg.com/vi/x0/hqdefault.jpg',
    privacy: 'private',
    url: 'https://www.youtube.com/playlist?list=PLoauth_0'
  });

  const playlistCall = calls[2];
  const reqUrl = new URL(playlistCall.url);
  assert.equal(reqUrl.searchParams.get('mine'), 'true');
  assert.equal(reqUrl.searchParams.get('maxResults'), '50');
  assert.equal(reqUrl.searchParams.get('part'), 'snippet,contentDetails,status');
  assert.equal(playlistCall.init.headers.authorization, 'Bearer oauth-bearer-123');
});

test('listPlaylists() fallback público zero-login por @handle faz parse limpo de ytInitialData', async () => {
  const calls = [];
  const ytInitialData = {
    metadata: { channelMetadataRenderer: { title: 'Lofi Girl' } },
    contents: {
      twoColumnBrowseResultsRenderer: {
        tabs: [{
          tabRenderer: {
            content: {
              sectionListRenderer: {
                contents: [{
                  itemSectionRenderer: {
                    contents: [{
                      gridRenderer: {
                        items: [
                          {
                            gridPlaylistRenderer: {
                              playlistId: 'PLgrid_12345',
                              title: { runs: [{ text: 'Beats {para estudar} </script>' }] },
                              videoCountText: { runs: [{ text: '1.234 vídeos' }] },
                              thumbnail: {
                                thumbnails: [
                                  { url: 'https://i.ytimg.com/vi/a/default.jpg', width: 120 },
                                  { url: 'https://i.ytimg.com/vi/a/hqdefault.jpg', width: 480 }
                                ]
                              }
                            }
                          },
                          {
                            lockupViewModel: {
                              contentId: 'PLlockup_999',
                              contentType: 'LOCKUP_CONTENT_TYPE_PLAYLIST',
                              metadata: {
                                lockupMetadataViewModel: {
                                  title: { content: 'Synthwave Mix' }
                                }
                              },
                              contentImage: {
                                collectionThumbnailViewModel: {
                                  primaryThumbnail: {
                                    thumbnailViewModel: {
                                      image: {
                                        sources: [{ url: '//i.ytimg.com/vi/b/maxresdefault.jpg', width: 1280 }]
                                      },
                                      overlays: [{
                                        thumbnailOverlayBadgeViewModel: {
                                          thumbnailBadges: [{
                                            thumbnailBadgeViewModel: { text: '42 vídeos' }
                                          }]
                                        }
                                      }]
                                    }
                                  }
                                }
                              }
                            }
                          },
                          {
                            // Non-playlist lockup must be ignored
                            lockupViewModel: {
                              contentId: 'dQw4w9WgXcQ',
                              contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
                              metadata: { lockupMetadataViewModel: { title: { content: 'Not a playlist' } } }
                            }
                          },
                          {
                            playlistRenderer: {
                              playlistId: 'PLlegacy_777',
                              title: { simpleText: 'Clássicos BR' },
                              videoCount: '18',
                              thumbnails: [{ thumbnails: [{ url: 'https://i.ytimg.com/vi/c/hqdefault.jpg', width: 480 }] }]
                            }
                          },
                          {
                            // Duplicate ID must be deduplicated
                            playlistRenderer: {
                              playlistId: 'PLgrid_12345',
                              title: { simpleText: 'Duplicada' },
                              videoCount: '5'
                            }
                          }
                        ]
                      }
                    }]
                  }
                }]
              }
            }
          }
        }]
      }
    }
  };

  const fakeHtml = `<!doctype html><html><head><script>var other = 1;</script></head><body><script>var ytInitialData = ${JSON.stringify(ytInitialData)};</script></body></html>`;

  const auth = createYouTubeAuth({
    fetchImpl: async (url, init = {}) => {
      calls.push({ url: String(url), init });
      return new Response(fakeHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
  });

  const result = await auth.listPlaylists({ channelQuery: '@lofigirl' });
  assert.equal(result.mode, 'public-channel');
  assert.equal(result.channelQuery, '@lofigirl');
  assert.equal(result.channelTitle, 'Lofi Girl');
  assert.equal(result.items.length, 3);
  assert.deepEqual(result.items[0], {
    id: 'PLgrid_12345',
    title: 'Beats {para estudar} </script>',
    itemCount: 1234,
    thumbnailUrl: 'https://i.ytimg.com/vi/a/hqdefault.jpg',
    privacy: 'public',
    url: 'https://www.youtube.com/playlist?list=PLgrid_12345'
  });
  assert.deepEqual(result.items[1], {
    id: 'PLlockup_999',
    title: 'Synthwave Mix',
    itemCount: 42,
    thumbnailUrl: 'https://i.ytimg.com/vi/b/maxresdefault.jpg',
    privacy: 'public',
    url: 'https://www.youtube.com/playlist?list=PLlockup_999'
  });
  assert.deepEqual(result.items[2], {
    id: 'PLlegacy_777',
    title: 'Clássicos BR',
    itemCount: 18,
    thumbnailUrl: 'https://i.ytimg.com/vi/c/hqdefault.jpg',
    privacy: 'public',
    url: 'https://www.youtube.com/playlist?list=PLlegacy_777'
  });

  assert.equal(calls[0].url, 'https://www.youtube.com/@lofigirl/playlists');
  assert.equal(calls[0].init.headers['accept-language'], 'pt-BR,pt;q=0.9,en;q=0.8');
  assert.equal(calls[0].init.headers.cookie, 'CONSENT=YES+cb');
  assert.ok(calls[0].init.signal);
});

test('listPlaylists() usa apiKey para resolver @handle e falha em pt-BR sem sessão nem canal', async () => {
  const calls = [];
  const auth = createYouTubeAuth({
    fetchImpl: async (url) => {
      const href = String(url);
      calls.push(href);
      if (href.includes('/youtube/v3/channels?')) {
        return Response.json({ items: [{ id: 'UC1234567890abcdefghij', snippet: { title: 'Canal API' } }] });
      }
      if (href.includes('/youtube/v3/playlists?')) {
        return Response.json({
          items: [{ id: 'PLapikey_1', snippet: { title: 'Lista Pública' }, contentDetails: { itemCount: 7 } }]
        });
      }
      throw new Error(`Unexpected URL: ${href}`);
    }
  });

  const res = await auth.listPlaylists({ channelQuery: '@canalapi', apiKey: 'test-api-key' });
  assert.equal(res.mode, 'api-key');
  assert.equal(res.channelTitle, 'Canal API');
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].id, 'PLapikey_1');
  assert.equal(new URL(calls[0]).searchParams.get('forHandle'), '@canalapi');
  assert.equal(new URL(calls[1]).searchParams.get('channelId'), 'UC1234567890abcdefghij');

  await assert.rejects(
    auth.listPlaylists({}),
    /Conecte sua conta do YouTube ou informe um canal público/i
  );
});

test('parseYouTubeChannelInput aceita @handle, UC..., URLs do YouTube e rejeita entradas inválidas', () => {
  assert.deepEqual(parseYouTubeChannelInput('@lofigirl'), {
    type: 'handle',
    value: '@lofigirl',
    handle: '@lofigirl',
    channelId: null,
    path: '/@lofigirl',
    playlistsUrl: 'https://www.youtube.com/@lofigirl/playlists'
  });

  const uc = parseYouTubeChannelInput('UC1234567890abcdefghij');
  assert.equal(uc.type, 'channelId');
  assert.equal(uc.channelId, 'UC1234567890abcdefghij');
  assert.equal(uc.playlistsUrl, 'https://www.youtube.com/channel/UC1234567890abcdefghij/playlists');

  assert.equal(
    parseYouTubeChannelInput('https://www.youtube.com/@Meu.Canal/playlists')?.handle,
    '@Meu.Canal'
  );
  assert.equal(
    parseYouTubeChannelInput('https://music.youtube.com/channel/UC1234567890abcdefghij')?.channelId,
    'UC1234567890abcdefghij'
  );
  assert.equal(
    parseYouTubeChannelInput('https://www.youtube.com/c/CanalCustom')?.playlistsUrl,
    'https://www.youtube.com/c/CanalCustom/playlists'
  );

  for (const invalid of [
    '',
    null,
    '@..',
    'https://evil.example/@lofigirl',
    'http://www.youtube.com/@lofigirl',
    'https://user:pass@www.youtube.com/@lofigirl',
    'https://www.youtube.com/watch?v=abcdefghijk',
    'javascript:alert(1)'
  ]) {
    assert.equal(parseYouTubeChannelInput(invalid), null, String(invalid));
  }
});

test('playlist-import.mjs aceita links music.youtube.com/playlist?list=... e www.youtube.com/playlist?list=...', () => {
  assert.deepEqual(
    parsePlaylistReference('https://music.youtube.com/playlist?list=PLytmusic_123&si=tracking'),
    {
      provider: 'youtube',
      id: 'PLytmusic_123',
      url: 'https://music.youtube.com/playlist?list=PLytmusic_123'
    }
  );
  assert.deepEqual(
    parsePlaylistReference('https://www.youtube.com/playlist?list=PLytweb_456'),
    {
      provider: 'youtube',
      id: 'PLytweb_456',
      url: 'https://www.youtube.com/playlist?list=PLytweb_456'
    }
  );
});

test('fetchPlaylistImport importa playlist do YouTube/YT Music via Bearer accessToken sem apiKey', async () => {
  const ref = parsePlaylistReference('https://music.youtube.com/playlist?list=PLprivada_789&si=abc');
  assert.ok(ref);
  assert.equal(ref.provider, 'youtube');
  assert.equal(ref.id, 'PLprivada_789');

  const calls = [];
  const responses = [
    { items: [{ snippet: { title: 'Privada do YouTube Music' } }] },
    {
      items: [{
        contentDetails: { videoId: 'abcdefghijk' },
        snippet: {
          title: 'Faixa 1',
          videoOwnerChannelTitle: 'Artista A',
          thumbnails: { high: { url: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg' } }
        }
      }],
      nextPageToken: 'pg2',
      pageInfo: { totalResults: 2 }
    },
    {
      items: [{
        contentDetails: { videoId: 'lmnopqrstuv' },
        snippet: { title: 'Faixa 2', videoOwnerChannelTitle: 'Artista B' }
      }],
      pageInfo: { totalResults: 2 }
    }
  ];

  const result = await fetchPlaylistImport(
    { provider: ref.provider, id: ref.id, accessToken: 'yt-oauth-bearer-secret' },
    async (url, init) => {
      calls.push({ url: new URL(url), init });
      return Response.json(responses.shift());
    }
  );

  assert.equal(result.name, 'Privada do YouTube Music');
  assert.equal(result.tracks.length, 2);
  assert.equal(result.tracks[0].videoId, 'abcdefghijk');
  assert.equal(result.tracks[1].videoId, 'lmnopqrstuv');
  assert.equal(result.importCompleteness.status, 'complete');
  assert.equal(JSON.stringify(result).includes('yt-oauth-bearer-secret'), false);

  assert.equal(calls.length, 3);
  assert.equal(calls[0].url.pathname, '/youtube/v3/playlists');
  assert.equal(calls[1].url.pathname, '/youtube/v3/playlistItems');
  assert.equal(calls[2].url.searchParams.get('pageToken'), 'pg2');
  for (const call of calls) {
    assert.equal(call.url.searchParams.get('key'), null, 'não deve enviar key quando usa OAuth Bearer');
    assert.equal(call.init.headers.authorization, 'Bearer yt-oauth-bearer-secret');
    assert.equal(call.init.redirect, 'error');
  }

  // Sem apiKey e sem accessToken continua rejeitando com API_KEY_REQUIRED
  await assert.rejects(
    fetchPlaylistImport({ provider: 'youtube', id: ref.id }, async () => assert.fail('não deve chamar rede')),
    { code: 'API_KEY_REQUIRED', httpStatus: 400 }
  );
});
