import test from "node:test";
import assert from "node:assert/strict";
import { fetchPlaylistImport } from "../src/playlist-import-providers.mjs";

const spotifyId = "37i9dQZF1DXcBWIGoYBM5M";
const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers });
const song = (id, name = id) => ({ id, name, artists: [{ name: "Artista" }], duration_ms: 180000, type: "track" });
function queue(responses, calls = []) {
  return async (url, init) => {
    calls.push({ url: new URL(url), init });
    assert.ok(responses.length, "requisição inesperada");
    const data = responses.shift();
    return typeof data === "function" ? data(url, init) : json(data);
  };
}

test("YouTube pagina, preserva videoId, repetição e item privado na ordem", async () => {
  const calls = [], progress = [];
  const id = "PLfixture";
  const track = { contentDetails: { videoId: "abcdefghijk" }, snippet: { title: "Faixa", videoOwnerChannelTitle: "Artista" } };
  const result = await fetchPlaylistImport({ provider: "youtube", id, apiKey: "secret", onProgress: (p) => progress.push(p) }, queue([
    { items: [{ snippet: { title: "Minha lista" } }] },
    { items: [track, { contentDetails: { videoId: "private1234" }, snippet: { title: "Private video" } }], nextPageToken: "page2", pageInfo: { totalResults: 3 } },
    { items: [track] }
  ], calls));
  assert.equal(result.name, "Minha lista");
  assert.deepEqual(result.tracks.map((t) => t.position), [0, 1, 2]);
  assert.equal(result.tracks[0].videoId, "abcdefghijk");
  assert.equal(result.tracks[0].id, result.tracks[2].id);
  assert.equal(result.tracks[1].unavailable, true);
  assert.equal(result.warnings[0].position, 1);
  assert.equal(calls[2].url.searchParams.get("pageToken"), "page2");
  assert.equal(calls[1].url.searchParams.get("maxResults"), "50");
  assert.equal(progress[1].loaded, 3);
  assert.ok(!JSON.stringify(result).includes("secret"));
});

test("Spotify usa /items atual, preserva item null/local/indisponível e bearer no upstream", async () => {
  const calls = [];
  const result = await fetchPlaylistImport({ provider: "spotify", id: spotifyId, accessToken: "token-secret" }, queue([
    { name: "Spotify list", snapshot_id: "fixture-v1" },
    { items: [{ item: song("one") }, { item: null }], next: `https://api.spotify.com/v1/playlists/${spotifyId}/items?offset=2&limit=50`, total: 5 },
    { items: [{ item: song("local"), is_local: true }, { item: { ...song("blocked"), is_playable: false } }, { item: song("one") }], next: null },
    { snapshot_id: "fixture-v1" }
  ], calls));
  assert.equal(result.tracks.length, 5);
  assert.deepEqual(result.tracks.map((t) => t.unavailable), [false, true, true, true, false]);
  assert.equal(result.tracks[4].remoteId, "one");
  assert.equal(calls[1].url.pathname, `/v1/playlists/${spotifyId}/items`);
  assert.equal(calls[2].url.pathname, `/v1/playlists/${spotifyId}/items`);
  assert.equal(calls[2].init.headers.authorization, "Bearer token-secret");
  assert.ok(calls.every((c) => c.init.redirect === "error"));
  assert.ok(!JSON.stringify(result).includes("token-secret"));
});

test("Deezer ignora página embutida incompleta e segue next HTTP atualizado para HTTPS", async () => {
  const calls = [];
  const result = await fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([
    { title: "Deezer list", tracks: { data: [{ id: 999 }] } },
    { data: [{ id: 1, title: "One", artist: { name: "Artist" }, duration: 123 }], next: "http://api.deezer.com/playlist/123/tracks?index=1&limit=100", total: 2 },
    { data: [{ id: 2, title: "Two", readable: false }], total: 2 }
  ], calls));
  assert.deepEqual(result.tracks.map((t) => t.remoteId), ["1", "2"]);
  assert.equal(result.tracks[0].durationSeconds, 123);
  assert.equal(result.tracks[1].unavailable, true);
  assert.equal(calls[2].url.protocol, "https:");
});

for (const next of [
  "https://evil.invalid/playlist/123/tracks?index=1",
  "https://api.deezer.com.evil.invalid/playlist/123/tracks?index=1",
  "https://user:password@api.deezer.com/playlist/123/tracks?index=1",
  "https://api.deezer.com:444/playlist/123/tracks?index=1",
  "https://api.deezer.com/playlist/999/tracks?index=1",
  "file:///playlist/123/tracks?index=1",
  "https://api.deezer.com/playlist/123/tracks?access_token=secret",
  "https://api.deezer.com/playlist/123/tracks?index=1&index=2"
]) test(`Deezer bloqueia next inseguro: ${next.replace(/secret|password/g, "REDACTED")}`, async () => {
  const calls = [];
  await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([{ title: "list" }, { data: [], next }], calls)), { code: "UNSAFE_PAGINATION" });
  assert.equal(calls.length, 2);
});

test("Spotify nunca encaminha bearer a host/endpoint de next arbitrário", async () => {
  const calls = [];
  await assert.rejects(fetchPlaylistImport({ provider: "spotify", id: spotifyId, accessToken: "secret" }, queue([
    { name: "list" }, { items: [], next: "https://api.spotify.com/v1/me" }
  ], calls)), { code: "UNSAFE_PAGINATION" });
  assert.equal(calls.length, 2);
});

test("Spotify bloqueia next legado /tracks em vez de fazer downgrade silencioso", async () => {
  const calls = [];
  await assert.rejects(fetchPlaylistImport({ provider: "spotify", id: spotifyId, accessToken: "secret" }, queue([
    { name: "list" }, { items: [], next: `https://api.spotify.com/v1/playlists/${spotifyId}/tracks?offset=50&limit=50` }
  ], calls)), { code: "UNSAFE_PAGINATION" });
  assert.equal(calls.length, 2);
});

test("Spotify respeita item:null atual mesmo quando há campo legado track", async () => {
  const result = await fetchPlaylistImport({ provider: "spotify", id: spotifyId, accessToken: "secret" }, queue([
    { name: "list", snapshot_id: "fixture-v1" }, { items: [{ item: null, track: song("must-not-replace") }], total: 1 }, { snapshot_id: "fixture-v1" }
  ]));
  assert.equal(result.tracks[0].unavailable, true);
  assert.equal(result.tracks[0].remoteId, "");
});

for (const provider of ["spotify", "deezer"]) {
  for (const next of [false, 0, ""]) {
    test(`${provider} rejeita next explícito inválido ${JSON.stringify(next)} sem confirmar completude`, async () => {
      const calls = [];
      const spotify = provider === "spotify";
      const pages = spotify ? [
        { name: "List", snapshot_id: "stable" },
        { items: [{ item: song("one") }], total: 1, offset: 0, next },
        { snapshot_id: "stable" }
      ] : [
        { title: "List" },
        { data: [{ id: 1, title: "One" }], total: 1, next }
      ];
      await assert.rejects(fetchPlaylistImport({ provider, id: spotify ? spotifyId : "123", ...(spotify ? { accessToken: "fixture" } : {}) }, queue(pages, calls)), { code: "UNSAFE_PAGINATION", httpStatus: 502 });
      assert.equal(calls.length, 2);
    });
  }
  for (const next of [null, undefined]) {
    test(`${provider} aceita next ${next === null ? "null" : "ausente"} como fim de paginação`, async () => {
      const calls = [];
      const spotify = provider === "spotify";
      const terminal = next === null ? { next } : {};
      const pages = spotify ? [
        { name: "List", snapshot_id: "stable" },
        { items: [{ item: song("one") }], total: 1, offset: 0, ...terminal },
        { snapshot_id: "stable" }
      ] : [
        { title: "List" },
        { data: [{ id: 1, title: "One" }], total: 1, ...terminal }
      ];
      const result = await fetchPlaylistImport({ provider, id: spotify ? spotifyId : "123", ...(spotify ? { accessToken: "fixture" } : {}) }, queue(pages, calls));
      assert.equal(result.importCompleteness.status, "complete");
      assert.equal(result.tracks.length, 1);
      assert.equal(calls.length, spotify ? 3 : 2);
    });
  }
}

test("paginação repetida falha sem retornar playlist parcial", async () => {
  await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([
    { title: "list" }, { data: [], next: "https://api.deezer.com/playlist/123/tracks?index=0&limit=100" }
  ])), { code: "PAGINATION_LOOP" });
});

test("YouTube detecta nextPageToken repetido", async () => {
  await assert.rejects(fetchPlaylistImport({ provider: "youtube", id: "PLfixture", apiKey: "secret" }, queue([
    { items: [{ snippet: {} }] }, { items: [], nextPageToken: "same" }, { items: [], nextPageToken: "same" }
  ])), { code: "PAGINATION_LOOP" });
});

test("401 e 429 são sanitizados sem propagar corpo/credenciais", async () => {
  for (const status of [401, 429]) {
    await assert.rejects(fetchPlaylistImport({ provider: "spotify", id: spotifyId, accessToken: "secret" }, async () => json({ error: "secret upstream url" }, status, { "retry-after": "10" })), (error) => {
      assert.equal(error.httpStatus, status);
      assert.ok(!error.message.includes("secret"));
      if (status === 429) assert.equal(error.retryAfterSeconds, 10);
      return true;
    });
  }
});

test("erro de transporte não expõe URL com chave nem causa bruta", async () => {
  await assert.rejects(fetchPlaylistImport({ provider: "youtube", id: "PLfixture", apiKey: "secret" }, async (url) => { throw new Error(url); }), (error) => {
    assert.equal(error.code, "UPSTREAM_FAILURE");
    assert.ok(!String(error.stack).includes("secret"));
    assert.equal(error.cause, undefined);
    return true;
  });
});

test("cancelamento prévio não faz requisições", async () => {
  const controller = new AbortController(); controller.abort("sensitive reason");
  await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123", signal: controller.signal }, async () => assert.fail("não deve chamar")), { name: "AbortError" });
});

test("cancelamento durante página interrompe e não solicita próxima página", async () => {
  const controller = new AbortController(), calls = [];
  await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123", signal: controller.signal, onProgress: () => controller.abort() }, queue([
    { title: "list" }, { data: [], next: "https://api.deezer.com/playlist/123/tracks?index=100" }
  ], calls)), { name: "AbortError" });
  assert.equal(calls.length, 2);
});

test("timeout por requisição cancela o fetch e produz 504", async () => {
  // Keep the loop alive while AbortSignal.timeout uses an unref'ed timer.
  const keepAlive = setTimeout(() => {}, 1000);
  try {
    await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123", requestTimeoutMs: 10 }, (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true }))), { code: "UPSTREAM_TIMEOUT", httpStatus: 504 });
  } finally { clearTimeout(keepAlive); }
});

test("valida identificadores/credenciais antes da rede", async () => {
  for (const options of [
    { provider: "deezer", id: "https://evil.invalid" }, { provider: "spotify", id: spotifyId },
    { provider: "youtube", id: "PLfixture" }, { provider: "other", id: "123" },
    { provider: "spotify", id: spotifyId, accessToken: "token\r\nheader" }
  ]) await assert.rejects(fetchPlaylistImport(options, async () => assert.fail("não deve chamar")));
});

test("importa mais de uma página cheia sem truncar a contagem de faixas", async () => {
  const first = Array.from({ length: 100 }, (_, i) => ({ id: i + 1, title: `Song ${i + 1}` }));
  const second = Array.from({ length: 80 }, (_, i) => ({ id: i + 101, title: `Song ${i + 101}` }));
  const result = await fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([
    { title: "180 tracks" }, { data: first, total: 180, next: "https://api.deezer.com/playlist/123/tracks?index=100&limit=100" }, { data: second, total: 180 }
  ]));
  assert.equal(result.tracks.length, 180);
  assert.equal(result.tracks[179].position, 179);
  assert.equal(result.warnings.length, 0);
});

test("avisa quando a origem oculta itens contabilizados no total", async () => {
  const result = await fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([{ title: "list" }, { data: [], total: 4 }]));
  assert.equal(result.warnings[0].code, "SOURCE_COUNT_MISMATCH");
  assert.equal(result.warnings[0].expected, 4);
});

test("página malformada nunca vira importação vazia bem-sucedida", async () => {
  await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([{ title: "list" }, { total: 4 }])), { code: "INVALID_RESPONSE" });
  await assert.rejects(fetchPlaylistImport({ provider: "deezer", id: "123" }, queue([{ title: "list" }, { data: [], next: 42 }])), { code: "UNSAFE_PAGINATION" });
});

test("cancelamento no fetch em andamento preserva AbortError sanitizado", async () => {
  const controller = new AbortController();
  const promise = fetchPlaylistImport({ provider: "deezer", id: "123", signal: controller.signal }, (_url, { signal }) => new Promise((_resolve, reject) => signal.addEventListener("abort", () => reject(new Error("secret network reason")), { once: true })));
  controller.abort("private reason");
  await assert.rejects(promise, (error) => {
    assert.equal(error.name, "AbortError");
    assert.ok(!error.message.includes("secret") && !error.message.includes("private"));
    return true;
  });
});
