import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { get as httpGet } from "node:http";
import { readFile, unlink } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRoquetifyServer, escolherCandidatoLrcLib, escolherCandidatoLrcLibPorTitulo } from "../server.mjs";
import {
  aquecerVisitorData,
  idadeDoVisitorData,
  limparVisitorData,
  pegarVisitorData,
  resgatarPorConexaoNova,
  resolveYouTubeAudio,
  searchYouTubeMusic,
  validarEntregaCompletaVisionos,
} from "../src/youtube-music.mjs";
import { compararVersoes, extrairMarcadorDeSequencia } from "../src/marcadores-de-versao.mjs";
import { chooseYouTubeMatch, rankYouTubeMatches } from "../src/providers.js";
import { soCodigo } from "../src/so-codigo.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const WHATWG_BAD_PORTS = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 5060, 5061,
  6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080,
]);

async function subirServidorSeguro() {
  while (true) {
    const server = createRoquetifyServer();
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const port = server.address().port;
    if (!WHATWG_BAD_PORTS.has(port)) {
      return { server, origin: `http://127.0.0.1:${port}` };
    }
    await new Promise((r) => server.close(r));
  }
}

test("pegarVisitorData e resolveYouTubeAudio decodificam %3D%3D em music.youtube.com e sw.js_data com fallback seguro", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();
  try {
    // 1. music.youtube.com com `%3D%3D` URL-encoded -> decodifica para `==` e envia limpo ao VISIONOS
    const vistosNoPlayer = [];
    globalThis.fetch = async (input, options = {}) => {
      const url = String(input);
      if (url === "https://music.youtube.com/") {
        return new Response(
          '<html><script>ytcfg.set({"VISITOR_DATA":"x","visitorData":"CgtZSjlaV056UVdJd1kij7fOBjIKCgJCUhIEGgAgWw%3D%3D"});</script></html>',
          { status: 200 }
        );
      }
      if (url.includes("/youtubei/v1/player")) {
        const body = JSON.parse(String(options.body ?? "{}"));
        vistosNoPlayer.push({
          clientName: body?.context?.client?.clientName,
          bodyVisitor: body?.context?.client?.visitorData,
          headerVisitor: options?.headers?.["x-goog-visitor-id"],
        });
        if (String(body?.context?.client?.visitorData ?? "").includes("%")) {
          return Response.json({ playabilityStatus: { status: "LOGIN_REQUIRED" } });
        }
        return Response.json({
          playabilityStatus: { status: "OK" },
          videoDetails: { title: "Tipo Tobi", author: "MHRAP", lengthSeconds: "204" },
          streamingData: {
            adaptiveFormats: [
              { mimeType: "audio/webm; codecs=opus", url: "https://audio.fixture.test/ok?clen=3670636", bitrate: 148000, itag: 251 },
            ],
          },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const resolved = await resolveYouTubeAudio("MrJ-rmVOaSQ");
    assert.ok(resolved);
    assert.equal(resolved.client, "VISIONOS");
    assert.equal(vistosNoPlayer.length, 1);
    assert.equal(
      vistosNoPlayer[0].bodyVisitor,
      "CgtZSjlaV056UVdJd1kij7fOBjIKCgJCUhIEGgAgWw==",
      "visitorData no corpo VISIONOS nao pode carregar %3D%3D"
    );
    assert.equal(
      vistosNoPlayer[0].headerVisitor,
      "CgtZSjlaV056UVdJd1kij7fOBjIKCgJCUhIEGgAgWw==",
      "x-goog-visitor-id precisa bater com o visitorData decodificado"
    );

    // 2. Fallback sw.js_data com regex URL-encoded (%3D%3D)
    limparVisitorData();
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url === "https://music.youtube.com/") return new Response("", { status: 503 });
      if (url === "https://www.youtube.com/sw.js_data") {
        return new Response(")]}'\n[\"raw\", \"CgtTV0pTREFUQV9WSVNJVE9SXzIwMjZfQUJD%3D%3D\"]", { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const fromSwRegex = await pegarVisitorData();
    assert.equal(fromSwRegex, "CgtTV0pTREFUQV9WSVNJVE9SXzIwMjZfQUJD==");

    // 3. Sequencia `%` malformada nao lanca URIError; preserva string bruta com seguranca
    limparVisitorData();
    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url === "https://music.youtube.com/") {
        return new Response('{"visitorData":"CgtMALFORMED%ZZVISITOR123456"}', { status: 200 });
      }
      throw new Error(`Unexpected URL: ${url}`);
    };
    const malformed = await pegarVisitorData();
    assert.equal(malformed, "CgtMALFORMED%ZZVISITOR123456");
  } finally {
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

for (const statusRecusa of [401, 403, 410]) {
  test(`serveYouTubeAudio invalida visitorData (limparVisitorData) antes de renovar stream com HTTP ${statusRecusa}`, async () => {
    const originalFetch = globalThis.fetch;
    limparVisitorData();
    let visitorGeracao = 0;
    const visitorNosPlayers = [];

    globalThis.fetch = async (input, options = {}) => {
      const url = new URL(String(input));
      if (url.hostname === "music.youtube.com" && url.pathname === "/") {
        visitorGeracao += 1;
        return new Response(`{"visitorData":"CgtWRF9HRVJBQ0FPXzIwMjZfMD${visitorGeracao}%3D"}`, { status: 200 });
      }
      if (url.pathname.includes("/youtubei/v1/player")) {
        const body = JSON.parse(String(options.body ?? "{}"));
        const vd = body?.context?.client?.visitorData ?? "";
        visitorNosPlayers.push(vd);
        const expires = Math.floor(Date.now() / 1000) + 300;
        const token = vd.endsWith("1=") ? "stale" : "fresh";
        return Response.json({
          playabilityStatus: { status: "OK" },
          videoDetails: { title: "Pleaser", author: "TOBi", lengthSeconds: "136" },
          streamingData: {
            adaptiveFormats: [{
              url: `https://audio.fixture.test/stream?token=${token}&expire=${expires}&clen=16`,
              mimeType: "audio/webm",
              bitrate: 148000,
              itag: 251,
              contentLength: "16",
            }],
          },
        });
      }
      if (url.hostname === "audio.fixture.test") {
        // Se o servidor reutilizar o mesmo visitorData velho, a nova URL continua "stale" e falha com 502!
        if (url.searchParams.get("token") === "stale") {
          return new Response("Forbidden stale visitorData", { status: statusRecusa });
        }
        return new Response("0123456789abcdef", {
          status: 206,
          headers: {
            "content-type": "audio/webm",
            "content-range": "bytes 0-15/16",
            "content-length": "16",
          },
        });
      }
      throw new Error(`Unexpected fetch in fixture: ${url.href}`);
    };

    const { server, origin } = await subirServidorSeguro();
    const videoId = `W6G6HXh0${statusRecusa}`;
    try {
      const res = await originalFetch(`${origin}/api/ytmusic-stream?videoId=${videoId}`, {
        headers: { Range: "bytes=0-15" },
      });
      assert.equal(res.status, 206, `HTTP ${statusRecusa} deve renovar com visitorData novo e entregar 206`);
      const texto = await res.text();
      assert.equal(texto, "0123456789abcdef");
      assert.equal(visitorGeracao, 2, "precisa buscar um segundo visitorData apos recusa do googlevideo");
      assert.deepEqual(visitorNosPlayers, [
        "CgtWRF9HRVJBQ0FPXzIwMjZfMD1=",
        "CgtWRF9HRVJBQ0FPXzIwMjZfMD2=",
      ]);
    } finally {
      server.closeAllConnections();
      await new Promise((r) => server.close(r));
      globalThis.fetch = originalFetch;
      limparVisitorData();
    }
  });
}

test("downloadParaFicheiro tambem invalida visitorData antes de renovar em 401/403/410", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();
  let visitorGeracao = 0;
  const tituloUnico = `RoquetifyFixture_${randomUUID()}`;
  let caminhoGerado = "";

  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "music.youtube.com" && url.pathname === "/") {
      visitorGeracao += 1;
      return new Response(`{"visitorData":"CgtET1dOTE9BRF9WRF8yMDI2XzA${visitorGeracao}%3D%3D"}`, { status: 200 });
    }
    if (url.pathname.includes("/youtubei/v1/player")) {
      const body = JSON.parse(String(options.body ?? "{}"));
      const vd = body?.context?.client?.visitorData ?? "";
      const token = vd.endsWith("1==") ? "stale" : "fresh";
      const expires = Math.floor(Date.now() / 1000) + 300;
      return Response.json({
        playabilityStatus: { status: "OK" },
        videoDetails: { title: tituloUnico, author: "TOBi", lengthSeconds: "10" },
        streamingData: {
          adaptiveFormats: [{
            url: `https://audio.fixture.test/dl?token=${token}&expire=${expires}&clen=12`,
            mimeType: "audio/mp4",
            bitrate: 128000,
            itag: 140,
            contentLength: "12",
          }],
        },
      });
    }
    if (url.hostname === "audio.fixture.test") {
      if (url.searchParams.get("token") === "stale") {
        return new Response("Denied stale", { status: 403 });
      }
      return new Response("abcdefghijkl", {
        status: 206,
        headers: {
          "content-type": "audio/mp4",
          "content-range": "bytes 0-11/12",
          "content-length": "12",
        },
      });
    }
    throw new Error(`Unexpected fetch in download fixture: ${url.href}`);
  };

  const { server, origin } = await subirServidorSeguro();
  try {
    const res = await originalFetch(
      `${origin}/api/download?videoId=W6G6HXh06DL&titulo=${encodeURIComponent(tituloUnico)}&ext=m4a`
    );
    const body = await res.json();
    caminhoGerado = String(body?.caminho ?? "");
    assert.equal(res.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.bytes, 12);
    assert.equal(visitorGeracao, 2, "downloadParaFicheiro precisa limpar visitorData antes de re-resolver em 403");
  } finally {
    if (caminhoGerado) {
      await unlink(caminhoGerado).catch(() => {});
    }
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("electron/main.mjs configura autoplay-policy=no-user-gesture-required antes de requestSingleInstanceLock", async () => {
  const bruto = await readFile(join(APP, "electron", "main.mjs"), "utf8");
  const codigo = soCodigo(bruto);

  const padraoSwitch = /app\.commandLine\?\.appendSwitch\?\.\(\s*["']autoplay-policy["']\s*,\s*["']no-user-gesture-required["']\s*\)/;
  const matchSwitch = padraoSwitch.exec(codigo);
  assert.ok(matchSwitch, "electron/main.mjs precisa configurar autoplay-policy no-user-gesture-required");

  const posLock = codigo.indexOf("app.requestSingleInstanceLock()");
  assert.ok(posLock > 0, "electron/main.mjs precisa manter app.requestSingleInstanceLock()");
  assert.ok(
    matchSwitch.index < posLock,
    "appendSwitch('autoplay-policy', 'no-user-gesture-required') tem de vir ANTES de app.requestSingleInstanceLock()"
  );
});

test("music-resolve separa o orcamento de busca do catalogo (3s) da validacao youtubePlayable para nao abortar faixas como Tipo Tobi", async (t) => {
  const originalFetch = globalThis.fetch;
  const originalTimeout = AbortSignal.timeout;
  // Simula o cenario real medido em "Tipo Tobi - MHRAP": busca leva ~60% do prazo de 3s e watch+oembed leva mais ~60% (> 3s somados).
  t.mock.method(AbortSignal, "timeout", (ms) => {
    if (ms === 3000) return originalTimeout(80);
    if (ms === 6500) return originalTimeout(220);
    return originalTimeout(ms);
  });

  let raspouResultadosGenericos = 0;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (url.hostname === "music.youtube.com" && url.pathname.endsWith("/search")) {
      const body = JSON.parse(String(init.body ?? "{}"));
      if (body.query === "QZK6K2095380") return Response.json({});
      await new Promise((r) => setTimeout(r, 45));
      if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      return Response.json({
        musicResponsiveListItemRenderer: {
          playlistItemData: { videoId: "MrJ-rmVOaSQ" },
          flexColumns: [
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Tipo Tobi V2 - (Rikudou)" }] } } },
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "MHRAP • Tipo Tobi • 3:26" }] } } },
          ],
        },
      });
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/watch") {
      await new Promise((r) => setTimeout(r, 55));
      if (init.signal?.aborted) throw new DOMException("Aborted", "AbortError");
      return new Response(
        "ytInitialPlayerResponse = " + JSON.stringify({
          playabilityStatus: { status: "OK" },
          videoDetails: { title: "Tipo Tobi V2 - (Rikudou)", author: "MHRAP - Topic", lengthSeconds: "206", isLiveContent: false },
        }) + ";"
      );
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/oembed") {
      return Response.json({ title: "Tipo Tobi V2 - (Rikudou)", author_name: "MHRAP - Topic" });
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/results") {
      raspouResultadosGenericos += 1;
      return new Response("");
    }
    if (url.hostname === "api.deezer.com") return Response.json({ data: [] });
    throw new Error(`Unexpected URL: ${url.href}`);
  };

  const server = createRoquetifyServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const params = new URLSearchParams({
      title: "Tipo Tobi V2",
      artist: "MHRAP",
      durationSeconds: "206",
      catalogSource: "deezer",
      remoteId: "deezer:1072326252",
      isrc: "QZK6K2095380",
    });
    const res = await originalFetch(`http://127.0.0.1:${server.address().port}/api/music-resolve?${params}`);
    const body = await res.json();
    assert.equal(res.status, 200);
    assert.equal(body.item.videoId, "MrJ-rmVOaSQ");
    assert.equal(body.item.matchMethod, "youtube-music-songs");
    assert.equal(raspouResultadosGenericos, 0, "nao deve cair na raspagem lenta de /results quando o catalogo ja achou a faixa");
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
  }
});

test("extrairMarcadorDeSequencia e compararVersoes separam Tipo Tobi (V1) de V2/V3/Pt.2/2.0/Versao Metal sem falsos positivos", () => {
  assert.equal(extrairMarcadorDeSequencia("Tipo Tobi"), null);
  assert.equal(extrairMarcadorDeSequencia("Tipo Tobi V1"), "v1");
  assert.equal(extrairMarcadorDeSequencia("Tipo Tobi V2 - (Rikudou)"), "v2");
  assert.equal(extrairMarcadorDeSequencia("Tipo Tobi V.3"), "v3");
  assert.equal(extrairMarcadorDeSequencia("Faixa (Versão 2)"), "v2");
  assert.equal(extrairMarcadorDeSequencia("Faixa Version 2"), "v2");
  assert.equal(extrairMarcadorDeSequencia("Faixa Ver. 4"), "v4");
  assert.equal(extrairMarcadorDeSequencia("Faixa Pt. 2"), "pt2");
  assert.equal(extrairMarcadorDeSequencia("Faixa Part 3"), "pt3");
  assert.equal(extrairMarcadorDeSequencia("Faixa Parte II"), "pt2");
  assert.equal(extrairMarcadorDeSequencia("Faixa 2.0"), "v2");

  // Zero falsos positivos em anos, codecs, bitrates, artistas e feats
  for (const limpo of [
    "Bohemian Rhapsody (Remastered 2020)",
    "U2 - One",
    "Track mp3 m4a 4k",
    "Song (feat. 2 Chainz)",
    "kasa (feat. 4NALOG & DEO 9:11)",
    "Blinding Lights (8D Audio)",
    "Theme (8 bit)",
  ]) {
    assert.equal(extrairMarcadorDeSequencia(limpo), null, `nao pode extrair sequencia falsa em "${limpo}"`);
  }

  // Compatibilidades e incompatibilidades exigidas (#70)
  assert.equal(compararVersoes("Tipo Tobi", "Tipo Tobi").compativel, true);
  assert.equal(compararVersoes("Tipo Tobi", "Tipo Tobi V1").compativel, true);
  assert.equal(compararVersoes("Tipo Tobi", "Tipo Tobi V2 - (Rikudou)").compativel, false);
  assert.equal(compararVersoes("Tipo Tobi", "Tipo Tobi 2").compativel, false);
  assert.equal(compararVersoes("Tipo Tobi", "Tipo Tobi (VERSÃO METAL)").compativel, false);
  assert.equal(compararVersoes("Tipo Tobi V2", "Tipo Tobi V2 - (Rikudou)").compativel, true);
  assert.equal(compararVersoes("Tipo Tobi (Versão 2)", "Tipo Tobi V2 - (Rikudou)").compativel, true);
  assert.equal(compararVersoes("Tipo Tobi V2", "Tipo Tobi").compativel, false);
  assert.equal(compararVersoes("Tipo Tobi V2", "Tipo Tobi V3").compativel, false);
  assert.equal(compararVersoes("Song Pt. 2", "Song Parte II").compativel, true);
  assert.equal(compararVersoes("Song", "Song Pt. 2").compativel, false);
  assert.equal(compararVersoes("Song", "Song 2.0").compativel, false);
  assert.equal(compararVersoes("bk", "BK 5.000 seguidores").compativel, true);
  assert.equal(compararVersoes("bk", "BK 5 seguidores").compativel, true);
  assert.equal(compararVersoes("Hello", "Hello 5 Seconds of Summer").compativel, true);

  // rankYouTubeMatches / chooseYouTubeMatch tambem respeitam a separacao V1 vs V2 e equivalencia Versao 2 <-> V2
  const cands = [
    { videoId: "pIuABiO1gSI", name: "Tipo Tobi 2", creator: "MHRAP", durationSeconds: 150 },
    { videoId: "MrJ-rmVOaSQ", name: "Tipo Tobi V2 - (Rikudou)", creator: "MHRAP & Sidney Scaccio", durationSeconds: 206 },
    { videoId: "y9fwT8P7udA", name: "Tipo Tobi (VERSÃO METAL)", creator: "MHRAP & Sidney Scaccio", durationSeconds: 193 },
    { videoId: "ZAa0hJKXwZU", name: "Tipo Tobi 🌀 (Naruto) | Style Trap | Prod. Sidney Scaccio | MHRAP", creator: "MHRAP", durationSeconds: 204 },
  ];
  assert.equal(chooseYouTubeMatch(cands, { title: "Tipo Tobi", artist: "MHRAP" })?.videoId, "ZAa0hJKXwZU");
  assert.deepEqual(
    rankYouTubeMatches(cands.slice(0, 3), { title: "Tipo Tobi", artist: "MHRAP", durationSeconds: 204 }),
    [],
    "nenhuma das variantes V2 / 2 / Versao Metal pode passar como Tipo Tobi V1"
  );
  assert.equal(chooseYouTubeMatch(cands, { title: "Tipo Tobi V2", artist: "MHRAP" })?.videoId, "MrJ-rmVOaSQ");
  assert.equal(chooseYouTubeMatch(cands, { title: "Tipo Tobi (Versão 2)", artist: "MHRAP" })?.videoId, "MrJ-rmVOaSQ");
});

test("audio (/api/music-resolve) e letra (/api/lyrics + escolherCandidatoLrcLib) nunca misturam Tipo Tobi V1 com Tipo Tobi V2", async () => {
  // 1. Seletores unitarios do LRCLIB rejeitam V2/2/Versao Metal quando pedido V1, e rejeitam V1 quando pedido V2
  const poolLrc = [
    { id: 42525364, trackName: "Tipo Tobi V2", artistName: "MHRAP", duration: 206, syncedLyrics: "[00:11.32] Esquece a máscara na cara" },
    { id: 17519302, trackName: "Tipo Tobi 2", artistName: "MHRAP", duration: 204, syncedLyrics: "[00:06.94] Tipo Tobi 2, vem que tem" },
    { id: 38843533, trackName: "Tipo Tobi (VERSÃO METAL)", artistName: "MHRAP", duration: 205, syncedLyrics: "[00:01.89] Metal" },
    { id: 10580118, trackName: "Tipo Tobi", artistName: "MHRAP", duration: 204, syncedLyrics: "[00:11.85] Máscara na cara, ninja da quebrada" },
  ];
  assert.equal(
    escolherCandidatoLrcLib(poolLrc, { trackName: "Tipo Tobi", artistName: "MHRAP", duration: 204 })?.id,
    10580118
  );
  assert.equal(
    escolherCandidatoLrcLib(poolLrc.slice(0, 3), { trackName: "Tipo Tobi", artistName: "MHRAP", duration: 204 }),
    null,
    "sem V1 no pool, escolherCandidatoLrcLib nao pode entregar letra de V2 nem Versao Metal"
  );
  assert.equal(
    escolherCandidatoLrcLib(poolLrc, { trackName: "Tipo Tobi V2", artistName: "MHRAP", duration: 206 })?.id,
    42525364
  );
  assert.equal(
    escolherCandidatoLrcLibPorTitulo(poolLrc, { trackName: "Tipo Tobi", duration: 204 })?.id,
    10580118
  );
  assert.equal(
    escolherCandidatoLrcLibPorTitulo(poolLrc, { trackName: "Tipo Tobi V2", duration: 206 })?.id,
    42525364
  );

  // 2. Fluxo HTTP ponta a ponta (/api/music-resolve + /api/lyrics) para V1 ("Tipo Tobi") e V2 ("Tipo Tobi V2 - (Rikudou)")
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (url.hostname === "music.youtube.com" && url.pathname.endsWith("/search")) {
      const body = JSON.parse(String(init.body ?? "{}"));
      if (body.query === "QZK6K2095380") return Response.json({});
      return Response.json({
        contents: [
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "pIuABiO1gSI" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Tipo Tobi 2" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "MHRAP • Single • 2:30" }] } } },
              ],
            },
          },
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "MrJ-rmVOaSQ" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Tipo Tobi V2 - (Rikudou)" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "MHRAP • Single • 3:26" }] } } },
              ],
            },
          },
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "y9fwT8P7udA" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Tipo Tobi (VERSÃO METAL)" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "MHRAP • Single • 3:13" }] } } },
              ],
            },
          },
        ],
      });
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/results") {
      return new Response('"videoId":"MrJ-rmVOaSQ" "videoId":"ZAa0hJKXwZU"');
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/oembed") {
      const target = decodeURIComponent(url.searchParams.get("url") ?? "");
      if (target.includes("ZAa0hJKXwZU")) {
        return Response.json({ title: "Tipo Tobi 🌀 (Naruto) | Style Trap | Prod. Sidney Scaccio | MHRAP", author_name: "MHRAP" });
      }
      return Response.json({ title: "Tipo Tobi V2 - (Rikudou)", author_name: "MHRAP - Topic" });
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/watch") {
      const vid = url.searchParams.get("v");
      if (vid === "ZAa0hJKXwZU") {
        return new Response(
          "ytInitialPlayerResponse = " + JSON.stringify({
            playabilityStatus: { status: "OK" },
            videoDetails: {
              title: "Tipo Tobi 🌀 (Naruto) | Style Trap | Prod. Sidney Scaccio | MHRAP",
              author: "MHRAP",
              lengthSeconds: "204",
              isLiveContent: false,
            },
          }) + ";"
        );
      }
      return new Response(
        "ytInitialPlayerResponse = " + JSON.stringify({
          playabilityStatus: { status: "OK" },
          videoDetails: {
            title: "Tipo Tobi V2 - (Rikudou)",
            author: "MHRAP - Topic",
            lengthSeconds: "206",
            isLiveContent: false,
          },
        }) + ";"
      );
    }
    if (url.hostname === "lrclib.net" && url.pathname === "/api/get") {
      const tr = url.searchParams.get("track_name") ?? "";
      if (tr === "Tipo Tobi") {
        return Response.json({
          id: 10580118,
          trackName: "Tipo Tobi",
          artistName: "MHRAP",
          duration: 204,
          syncedLyrics: "[00:11.85] Máscara na cara, ninja da quebrada",
        });
      }
      return new Response("Not Found", { status: 404 });
    }
    if (url.hostname === "lrclib.net" && url.pathname === "/api/search") {
      const tr = url.searchParams.get("track_name") ?? "";
      const hasArtist = url.searchParams.has("artist_name");
      if (!hasArtist && tr === "Tipo Tobi V2") {
        return Response.json([
          {
            id: 42525364,
            trackName: "Tipo Tobi V2",
            artistName: "(Rikudou)",
            duration: 206,
            syncedLyrics: "[00:11.32] Esquece a máscara na cara",
          },
        ]);
      }
      return Response.json([]);
    }
    throw new Error(`Unexpected fixture URL: ${url.href}`);
  };

  const { server, origin: base } = await subirServidorSeguro();
  try {
    // V1: Audio = ZAa0hJKXwZU (204s), Letra = 10580118 (V1)
    const rV1 = await (await originalFetch(`${base}/api/music-resolve?title=Tipo+Tobi&artist=MHRAP&durationSeconds=204&isrc=QZK6K2095380&catalogSource=deezer`)).json();
    assert.equal(rV1.item.videoId, "ZAa0hJKXwZU");
    const lV1 = await (await originalFetch(`${base}/api/lyrics?track=Tipo+Tobi&artist=MHRAP&duration=204`)).json();
    assert.equal(lV1.lyrics.id, 10580118);
    assert.match(lV1.lyrics.syncedLyrics, /Máscara na cara, ninja da quebrada/);

    // V2: Audio = MrJ-rmVOaSQ (206s), Letra = 42525364 (V2 Rikudou) mesmo com subtitulo "- (Rikudou)"
    const rV2 = await (await originalFetch(`${base}/api/music-resolve?title=Tipo+Tobi+V2&artist=MHRAP&durationSeconds=206&catalogSource=youtube-music`)).json();
    assert.equal(rV2.item.videoId, "MrJ-rmVOaSQ");
    const lV2 = await (await originalFetch(`${base}/api/lyrics?track=${encodeURIComponent("Tipo Tobi V2 - (Rikudou)")}&artist=MHRAP&duration=206`)).json();
    assert.equal(lV2.lyrics.id, 42525364);
    assert.match(lV2.lyrics.syncedLyrics, /Esquece a máscara na cara/);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
  }
});

test("soundcloud-stream (escreverSemDesperdicar) limpa listeners de close a cada drain sem emitir MaxListenersExceededWarning", async () => {
  const originalFetch = globalThis.fetch;
  const warnings = [];
  const onWarning = (w) => {
    if (w?.name === "MaxListenersExceededWarning") warnings.push(w.message);
  };
  process.on("warning", onWarning);

  // 512 KB (> 40 blocos de 12 KB) suficiente para acionar multiplos ciclos de drain/backpressure
  const initBuf = Buffer.alloc(4096, 0x11);
  const segBuf = Buffer.alloc(524288, 0x22);

  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.startsWith("http://127.0.0.1:")) return originalFetch(input, init);
    if (url === "https://soundcloud.com/") {
      return new Response('<script src="https://a-v2.sndcdn.com/assets/app-1.js"></script>', { status: 200 });
    }
    if (url === "https://a-v2.sndcdn.com/assets/app-1.js") {
      return new Response('{client_id:"0123456789abcdef0123456789abcdef"}', { status: 200 });
    }
    if (url.startsWith("https://api-v2.soundcloud.com/tracks/77889900")) {
      return Response.json({
        id: 77889900,
        duration: 205000,
        full_duration: 205000,
        policy: "ALLOW",
        media: {
          transcodings: [{
            url: "https://api-v2.soundcloud.com/media/hls/stream",
            format: { protocol: "hls", mime_type: 'audio/mp4; codecs="mp4a.40.2"' },
          }],
        },
      });
    }
    if (url.startsWith("https://api-v2.soundcloud.com/media/hls/stream")) {
      return Response.json({ url: "https://cf-hls-media.sndcdn.com/playlist.m3u8" });
    }
    if (url === "https://cf-hls-media.sndcdn.com/playlist.m3u8") {
      return new Response(
        '#EXTM3U\n#EXT-X-MAP:URI="https://cf-hls-media.sndcdn.com/init.mp4"\n#EXTINF:10.0,\nhttps://cf-hls-media.sndcdn.com/seg0.m4s\n#EXT-X-ENDLIST\n',
        { status: 200 }
      );
    }
    if (url === "https://cf-hls-media.sndcdn.com/init.mp4") return new Response(initBuf, { status: 200 });
    if (url === "https://cf-hls-media.sndcdn.com/seg0.m4s") return new Response(segBuf, { status: 200 });
    throw new Error(`Unexpected SoundCloud fixture URL: ${url}`);
  };

  const server = createRoquetifyServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  try {
    const res = await originalFetch(
      `http://127.0.0.1:${server.address().port}/api/soundcloud-stream?trackId=77889900`,
      { headers: { Range: "bytes=0-262143" } }
    );
    assert.equal(res.status, 206);
    const body = Buffer.from(await res.arrayBuffer());
    assert.equal(body.length, 262144);
    await new Promise((r) => setImmediate(r));
    assert.deepEqual(warnings, [], "nenhum MaxListenersExceededWarning deve ocorrer em escreverSemDesperdicar");
  } finally {
    process.off("warning", onWarning);
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
  }
});

test("youtubePlayable contorna LOGIN_REQUIRED do /watch via VISIONOS /youtubei/v1/player mantendo gates de identidade/duracao/sequencia e pre-aquecendo o stream (playerCalls === 1)", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();

  const expireFuturo = Math.floor(Date.now() / 1000) + 7200;
  const playerCallsPorVideo = new Map();

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (url.href === "https://music.youtube.com/") {
      return new Response(
        '<html><script>ytcfg.set({"visitorData":"CgtLoginReqBypassTestVisitor%3D%3D"});</script></html>',
        { status: 200 }
      );
    }
    if (url.hostname === "music.youtube.com" && url.pathname.endsWith("/search")) {
      return Response.json({
        contents: [
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "NumbSeqV201" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Numb V2" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Linkin Park • Single • 3:07" }] } } },
              ],
            },
          },
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "NumbClip030" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Numb" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Linkin Park • Meteora • 3:07" }] } } },
              ],
            },
          },
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "NumbFullV01" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Numb" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Linkin Park • Meteora • 3:07" }] } } },
              ],
            },
          },
        ],
      });
    }
    if (url.hostname === "www.youtube.com" && url.pathname === "/watch") {
      return new Response(
        "ytInitialPlayerResponse = " + JSON.stringify({
          playabilityStatus: {
            status: "LOGIN_REQUIRED",
            reason: "Faça login para confirmar que você não é um bot",
          },
        }) + ";",
        { status: 200 }
      );
    }
    if (url.pathname.includes("/youtubei/v1/player")) {
      const body = JSON.parse(String(init.body ?? "{}"));
      const vid = String(body?.videoId ?? "");
      playerCallsPorVideo.set(vid, (playerCallsPorVideo.get(vid) ?? 0) + 1);
      assert.equal(body?.context?.client?.clientName, "VISIONOS");
      assert.equal(body?.context?.client?.visitorData, "CgtLoginReqBypassTestVisitor==");

      // NumbClip030 finge 3:07 na busca mas tem so 30s reais no player -> deve ser recusado pelo gate de duracao
      const durReal = vid === "NumbClip030" ? "30" : "187";
      const tituloReal = vid === "NumbSeqV201" ? "Numb V2" : "Numb";
      return Response.json({
        playabilityStatus: { status: "OK" },
        playerConfig: { audioConfig: { loudnessDb: -1.8 } },
        videoDetails: {
          videoId: vid,
          title: tituloReal,
          author: "Linkin Park - Topic",
          lengthSeconds: durReal,
          isLiveContent: false,
        },
        streamingData: {
          adaptiveFormats: [{
            itag: 251,
            mimeType: 'audio/webm; codecs="opus"',
            bitrate: 160000,
            contentLength: "12",
            url: `https://rr1---sn-test.googlevideo.com/videoplayback?id=${vid}&clen=12&expire=${expireFuturo}`,
          }],
        },
      });
    }
    if (url.hostname.endsWith("googlevideo.com")) {
      return new Response("NUMB_OK_DATA", {
        status: 206,
        headers: {
          "content-type": "audio/webm",
          "content-length": "12",
          "content-range": "bytes 0-11/12",
          "accept-ranges": "bytes",
        },
      });
    }
    throw new Error(`Unexpected fetch in LOGIN_REQUIRED bypass test: ${url.href}`);
  };

  const { server, origin } = await subirServidorSeguro();
  try {
    const resResolve = await originalFetch(
      `${origin}/api/music-resolve?title=Numb&artist=Linkin+Park&durationSeconds=187&isrc=USWB10300474&catalogSource=spotify`
    );
    assert.equal(resResolve.status, 200);
    const bodyResolve = await resResolve.json();
    assert.equal(bodyResolve.item.videoId, "NumbFullV01", "deve rejeitar Numb V2 (sequel) e NumbClip030 (30s) e aceitar NumbFullV01");
    assert.equal(playerCallsPorVideo.get("NumbSeqV201") ?? 0, 0, "sequencia V2 ja e barrada antes do player");
    assert.equal(playerCallsPorVideo.get("NumbFullV01"), 1);

    // Stream imediato reutiliza o audio pre-aquecido por validarCandidatoViaInnerTube (ZERO chamadas extras ao player)
    const resStream = await originalFetch(`${origin}/api/ytmusic-stream?videoId=NumbFullV01`, {
      headers: { Range: "bytes=0-11" },
    });
    assert.equal(resStream.status, 206);
    assert.equal(await resStream.text(), "NUMB_OK_DATA");
    assert.equal(playerCallsPorVideo.get("NumbFullV01"), 1, "stream imediato nao pode disparar segunda chamada /youtubei/v1/player");
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("/api/ytmusic-prewarm + /api/ytmusic-stream concorrentes coalescem numa unica chamada /youtubei/v1/player (playerCalls === 1)", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();

  const expireFuturo = Math.floor(Date.now() / 1000) + 7200;
  let playerCalls = 0;

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (url.href === "https://music.youtube.com/") {
      return new Response(
        '<html><script>ytcfg.set({"visitorData":"CgtPrewarmCoalesceVisitor%3D%3D"});</script></html>',
        { status: 200 }
      );
    }
    if (url.pathname.includes("/youtubei/v1/player")) {
      playerCalls += 1;
      await new Promise((r) => setTimeout(r, 45));
      return Response.json({
        playabilityStatus: { status: "OK" },
        videoDetails: {
          videoId: "PrewarmV001",
          title: "Faint",
          author: "Linkin Park - Topic",
          lengthSeconds: "162",
          isLiveContent: false,
        },
        streamingData: {
          adaptiveFormats: [{
            itag: 251,
            mimeType: 'audio/webm; codecs="opus"',
            bitrate: 160000,
            contentLength: "12",
            url: `https://rr1---sn-test.googlevideo.com/videoplayback?id=PrewarmV001&clen=12&expire=${expireFuturo}`,
          }],
        },
      });
    }
    if (url.hostname.endsWith("googlevideo.com")) {
      return new Response("FAINT_OK_12B", {
        status: 206,
        headers: {
          "content-type": "audio/webm",
          "content-length": "12",
          "content-range": "bytes 0-11/12",
          "accept-ranges": "bytes",
        },
      });
    }
    throw new Error(`Unexpected fetch in prewarm coalescing test: ${url.href}`);
  };

  const { server, origin } = await subirServidorSeguro();
  try {
    const resInvalido = await originalFetch(`${origin}/api/ytmusic-prewarm?videoId=invalido`);
    assert.equal(resInvalido.status, 400);

    const [resPrewarm, resStream] = await Promise.all([
      originalFetch(`${origin}/api/ytmusic-prewarm?videoId=PrewarmV001`),
      originalFetch(`${origin}/api/ytmusic-stream?videoId=PrewarmV001`, {
        headers: { Range: "bytes=0-11" },
      }),
    ]);

    assert.equal(resPrewarm.status, 200);
    const bodyPrewarm = await resPrewarm.json();
    assert.equal(bodyPrewarm.ok, true);

    assert.equal(resStream.status, 206);
    assert.equal(await resStream.text(), "FAINT_OK_12B");
    assert.equal(playerCalls, 1, "prewarm e stream em voo simultaneo devem compartilhar a mesma promessa InnerTube");

    const resPrewarmQuente = await originalFetch(`${origin}/api/ytmusic-prewarm?videoId=PrewarmV001`);
    assert.equal(resPrewarmQuente.status, 200);
    assert.deepEqual(await resPrewarmQuente.json(), { ok: true, cached: true });
    assert.equal(playerCalls, 1);
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("searchYouTubeMusic usa limit padrao 20 quando omitido e aquecerVisitorData aquece cache no arranque do Electron", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();
  try {
    const itensFake = Array.from({ length: 25 }, (_, i) => ({
      musicResponsiveListItemRenderer: {
        playlistItemData: { videoId: `NumbLim${String(i).padStart(4, "0")}` },
        flexColumns: [
          { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: `Numb ${i}` }] } } },
          { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Linkin Park • Meteora • 3:07" }] } } },
        ],
      },
    }));

    globalThis.fetch = async (input) => {
      const url = String(input);
      if (url === "https://music.youtube.com/") {
        return new Response(
          '<html><script>ytcfg.set({"visitorData":"CgtWarmStartupVisitor%3D%3D"});</script></html>',
          { status: 200 }
        );
      }
      if (url.includes("/youtubei/v1/search")) {
        return Response.json({ contents: itensFake });
      }
      throw new Error(`Unexpected fetch in default limit test: ${url}`);
    };

    const tracks = await searchYouTubeMusic("Numb Linkin Park");
    assert.equal(tracks.length, 20, "searchYouTubeMusic sem limit explicito deve aplicar padrao 20 em vez de devolver []");
    assert.equal(tracks[0].videoId, "NumbLim0000");

    const v = await aquecerVisitorData();
    assert.equal(v, "CgtWarmStartupVisitor==");
    assert.notEqual(idadeDoVisitorData(), null);

    const mainElectron = soCodigo(await readFile(join(APP, "electron", "main.mjs"), "utf8"));
    assert.match(mainElectron, /\bvoid\s+aquecerVisitorData\s*\(\s*\)/, "electron/main.mjs deve pre-aquecer visitorData apos subirServidor()");
  } finally {
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("obterOuResolverYouTubeAudio cancela o upstream quando o unico chamador aborta mas preserva a promessa compartilhada quando outro chamador continua", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();

  const expireFuturo = Math.floor(Date.now() / 1000) + 7200;
  let solePlayerIniciado = false;
  let solePlayerAbortado = false;
  let liberarHalfPlayer = null;
  const halfPlayerGate = new Promise((r) => { liberarHalfPlayer = r; });
  let halfPlayerIniciado = false;
  let halfPlayerAbortado = false;
  let halfPlayerCalls = 0;

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (url.href === "https://music.youtube.com/") {
      return new Response(
        '<html><script>ytcfg.set({"visitorData":"CgtRefCountAbortTestVisitor01%3D%3D"});</script></html>',
        { status: 200 }
      );
    }
    if (url.pathname.includes("/youtubei/v1/player")) {
      const body = JSON.parse(String(init.body ?? "{}"));
      const vid = String(body?.videoId ?? "");
      if (vid === "AbortSole01") {
        solePlayerIniciado = true;
        return await new Promise((_, reject) => {
          const aoAbortar = () => {
            solePlayerAbortado = true;
            reject(new DOMException("Aborted", "AbortError"));
          };
          if (init.signal?.aborted) return aoAbortar();
          init.signal?.addEventListener("abort", aoAbortar, { once: true });
        });
      }
      if (vid === "AbortHalf01") {
        halfPlayerCalls += 1;
        halfPlayerIniciado = true;
        await new Promise((resolve, reject) => {
          const aoAbortar = () => {
            halfPlayerAbortado = true;
            reject(new DOMException("Aborted", "AbortError"));
          };
          if (init.signal?.aborted) return aoAbortar();
          init.signal?.addEventListener("abort", aoAbortar, { once: true });
          halfPlayerGate.then(() => {
            init.signal?.removeEventListener("abort", aoAbortar);
            resolve();
          });
        });
        return Response.json({
          playabilityStatus: { status: "OK" },
          videoDetails: {
            videoId: "AbortHalf01",
            title: "In The End",
            author: "Linkin Park - Topic",
            lengthSeconds: "216",
            isLiveContent: false,
          },
          streamingData: {
            adaptiveFormats: [{
              itag: 251,
              mimeType: 'audio/webm; codecs="opus"',
              bitrate: 160000,
              contentLength: "12",
              url: `https://rr1---sn-test.googlevideo.com/videoplayback?id=AbortHalf01&clen=12&expire=${expireFuturo}`,
            }],
          },
        });
      }
    }
    if (url.hostname.endsWith("googlevideo.com")) {
      return new Response("SHARED_OK_12", {
        status: 206,
        headers: {
          "content-type": "audio/webm",
          "content-length": "12",
          "content-range": "bytes 0-11/12",
          "accept-ranges": "bytes",
        },
      });
    }
    throw new Error(`Unexpected fetch in ref-count abort test: ${url.href}`);
  };

  const esperar = async (predicado) => {
    const limite = Date.now() + 1500;
    while (!predicado() && Date.now() < limite) {
      await new Promise((r) => setTimeout(r, 5));
    }
    return predicado();
  };

  const { server, origin } = await subirServidorSeguro();
  try {
    // (a.1) Unico chamador desconecta -> upstream AbortSignal aborta imediatamente (zero zumbis em background)
    const reqUnica = httpGet(`${origin}/api/ytmusic-stream?videoId=AbortSole01`, {
      headers: { Range: "bytes=0-11" },
    });
    reqUnica.on("error", () => {});
    assert.equal(await esperar(() => solePlayerIniciado), true, "chamada /player do unico chamador deve iniciar");
    reqUnica.destroy();
    assert.equal(await esperar(() => solePlayerAbortado), true, "desconectar o unico chamador deve abortar o upstream /player");

    // (a.2) Dois chamadores simultaneos; o primeiro desconecta, o segundo permanece e recebe HTTP 206 da mesma chamada unica
    const reqCancelada = httpGet(`${origin}/api/ytmusic-stream?videoId=AbortHalf01`, {
      headers: { Range: "bytes=0-11" },
    });
    reqCancelada.on("error", () => {});
    const promessaSobrevivente = originalFetch(`${origin}/api/ytmusic-stream?videoId=AbortHalf01`, {
      headers: { Range: "bytes=0-11" },
    });

    assert.equal(await esperar(() => halfPlayerIniciado), true, "chamada /player compartilhada deve iniciar");
    await new Promise((r) => setTimeout(r, 20));
    reqCancelada.destroy();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(halfPlayerAbortado, false, "abortar 1 de 2 chamadores NAO pode abortar a resolucao compartilhada");

    liberarHalfPlayer();
    const resSobrevivente = await promessaSobrevivente;
    assert.equal(resSobrevivente.status, 206);
    assert.equal(await resSobrevivente.text(), "SHARED_OK_12");
    assert.equal(halfPlayerCalls, 1, "segundo chamador deve receber resultado da mesma chamada unica /youtubei/v1/player");
  } finally {
    liberarHalfPlayer?.();
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("searchYouTubeMusic colhe responseContext.visitorData curto (~44 chars) e substitui token HTML inchado (>120 chars) no cache", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();
  try {
    const tokenHtmlInchado = `Cgt${"X".repeat(441)}%3D%3D`;
    const tokenCurtoLimpoCodificado = "CgtWebRemixShortCleanToken44Chars0000001%3D%3D";
    const tokenCurtoLimpoEsperado = "CgtWebRemixShortCleanToken44Chars0000001==";
    let htmlFetches = 0;
    const vistosNoPlayer = [];

    globalThis.fetch = async (input, init = {}) => {
      const url = String(input);
      if (url === "https://music.youtube.com/") {
        htmlFetches += 1;
        return new Response(
          `<html><script>ytcfg.set({"visitorData":"${tokenHtmlInchado}"});</script></html>`,
          { status: 200 }
        );
      }
      if (url.includes("/youtubei/v1/search")) {
        return Response.json({
          responseContext: { visitorData: tokenCurtoLimpoCodificado },
          contents: [{
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: "HarvestVd01" },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Numb" }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Linkin Park • Meteora • 3:07" }] } } },
              ],
            },
          }],
        });
      }
      if (url.includes("/youtubei/v1/player")) {
        const body = JSON.parse(String(init.body ?? "{}"));
        vistosNoPlayer.push(body?.context?.client?.visitorData);
        return Response.json({
          playabilityStatus: { status: "OK" },
          videoDetails: { title: "Numb", author: "Linkin Park - Topic", lengthSeconds: "187" },
          streamingData: {
            adaptiveFormats: [{
              itag: 251,
              mimeType: "audio/webm",
              bitrate: 160000,
              url: "https://rr1---sn-test.googlevideo.com/videoplayback?clen=1024",
            }],
          },
        });
      }
      throw new Error(`Unexpected fetch in visitorData harvest test: ${url}`);
    };

    const inicial = await aquecerVisitorData();
    assert.ok(inicial.length > 120, "cache comeca com token HTML inchado (>120 chars)");
    assert.equal(htmlFetches, 1);

    const faixas = await searchYouTubeMusic("Numb Linkin Park");
    assert.equal(faixas.length, 1);

    const audio = await resolveYouTubeAudio("HarvestVd01");
    assert.equal(audio?.client, "VISIONOS");
    assert.deepEqual(vistosNoPlayer, [tokenCurtoLimpoEsperado]);
    assert.equal(htmlFetches, 1, "nenhum scrape extra a music.youtube.com/ apos colher responseContext.visitorData");
  } finally {
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("serveYouTubeAudio limita Range aberto (bytes=0-) para fallback IOS em 512 KB evitando HTTP 403 e honra ?renovar=1", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();
  const expireFuturo = Math.floor(Date.now() / 1000) + 7200;
  const totalBytes = 2_222_472;
  const rangesEnviados = [];
  let playerCalls = 0;

  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input));
    if (url.hostname === "127.0.0.1") return originalFetch(input, init);
    if (url.hostname === "music.youtube.com" && url.pathname === "/") {
      return new Response('{"visitorData":"CgtIOSRangeCapTest123456=="}', { status: 200 });
    }
    if (url.pathname.includes("/youtubei/v1/player")) {
      const body = JSON.parse(String(init.body ?? "{}"));
      const cn = body?.context?.client?.clientName;
      playerCalls += 1;
      // Nas primeiras chamadas (sem renovar=1), VISIONOS devolve UNPLAYABLE para exercitar o fallback IOS;
      // apos renovar=1 (playerCalls >= 3), VISIONOS volta OK.
      if (cn === "VISIONOS" && playerCalls <= 2) {
        return Response.json({ playabilityStatus: { status: "UNPLAYABLE" } });
      }
      if (cn === "IOS") {
        return Response.json({
          playabilityStatus: { status: "OK" },
          videoDetails: { title: "Da Onde Eu Venho", author: "Filipe Ret", lengthSeconds: "137" },
          streamingData: {
            adaptiveFormats: [{
              itag: 140,
              mimeType: "audio/mp4",
              bitrate: 128000,
              contentLength: String(totalBytes),
              url: `https://audio.fixture.test/ios?expire=${expireFuturo}&clen=${totalBytes}`,
            }],
          },
        });
      }
      return Response.json({
        playabilityStatus: { status: "OK" },
        videoDetails: { title: "Da Onde Eu Venho", author: "Filipe Ret", lengthSeconds: "137" },
        streamingData: {
          adaptiveFormats: [{
            itag: 251,
            mimeType: "audio/webm",
            bitrate: 148000,
            contentLength: "16",
            url: `https://audio.fixture.test/visionos?expire=${expireFuturo}&clen=16`,
          }],
        },
      });
    }
    if (url.hostname === "audio.fixture.test") {
      const hdrRange = String(init?.headers?.Range ?? init?.headers?.range ?? "");
      rangesEnviados.push({ path: url.pathname, range: hdrRange });
      if (url.pathname === "/ios") {
        // Simula comportamento real medido no googlevideo IOS: > 1 MiB devolve 403, <= 512 KB devolve 206
        const m = /^bytes=(\d+)-(\d+)$/.exec(hdrRange);
        const tam = m ? (Number(m[2]) - Number(m[1]) + 1) : totalBytes;
        if (tam > 1_048_576) return new Response("Forbidden >1MiB IOS", { status: 403 });
        return new Response(Buffer.alloc(tam, 0x41), {
          status: 206,
          headers: {
            "content-type": "audio/mp4",
            "content-range": `bytes ${m[1]}-${m[2]}/${totalBytes}`,
            "content-length": String(tam),
          },
        });
      }
      return new Response("0123456789abcdef", {
        status: 206,
        headers: {
          "content-type": "audio/webm",
          "content-range": "bytes 0-15/16",
          "content-length": "16",
        },
      });
    }
    throw new Error(`Unexpected fixture URL: ${url.href}`);
  };

  const server = createRoquetifyServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    // 1. Range aberto `bytes=0-` em fallback IOS precisa fechar em 512 KB (0-524287), devolvendo 206 em vez de 403
    const resIos = await originalFetch(`${origin}/api/ytmusic-stream?videoId=SYj3rhFex48`, {
      headers: { Range: "bytes=0-" },
    });
    assert.equal(resIos.status, 206);
    const bufIos = Buffer.from(await resIos.arrayBuffer());
    assert.equal(bufIos.length, 524288);
    assert.deepEqual(rangesEnviados[0], { path: "/ios", range: "bytes=0-524287" });

    // 2. ?renovar=1 descarta o cache IOS e resolve novamente em VISIONOS com Range completo (0-15)
    const resRenovado = await originalFetch(`${origin}/api/ytmusic-stream?videoId=SYj3rhFex48&renovar=1`, {
      headers: { Range: "bytes=0-" },
    });
    assert.equal(resRenovado.status, 206);
    assert.equal(await resRenovado.text(), "0123456789abcdef");
    assert.deepEqual(rangesEnviados[1], { path: "/visionos", range: "bytes=0-15" });
  } finally {
    server.closeAllConnections();
    await new Promise((r) => server.close(r));
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});

test("resgatarPorConexaoNova tenta music.youtube.com e cai para www.youtube.com respeitando AbortSignal", async () => {
  const hostsChamados = [];
  const fakeOk = {
    playabilityStatus: { status: "OK" },
    streamingData: {
      adaptiveFormats: [{ itag: 251, mimeType: "audio/webm", url: "https://audio.fixture.test/ok?clen=16" }],
    },
  };
  const payload = await resgatarPorConexaoNova(
    { "content-type": "application/json" },
    JSON.stringify({ videoId: "SYj3rhFex48" }),
    undefined,
    3000,
    async (host) => {
      hostsChamados.push(host);
      if (host === "music.youtube.com") {
        return { playabilityStatus: { status: "LOGIN_REQUIRED", reason: "Sign in to confirm you're not a bot" } };
      }
      return fakeOk;
    }
  );
  assert.deepEqual(hostsChamados, ["music.youtube.com", "www.youtube.com"]);
  assert.deepEqual(payload, fakeOk);

  const hostsEmErro = [];
  const payloadPosErro = await resgatarPorConexaoNova(
    { "content-type": "application/json" },
    "{}",
    undefined,
    3000,
    async (host) => {
      hostsEmErro.push(host);
      if (host === "music.youtube.com") throw new Error("socket hang up");
      return fakeOk;
    }
  );
  assert.deepEqual(hostsEmErro, ["music.youtube.com", "www.youtube.com"]);
  assert.deepEqual(payloadPosErro, fakeOk);

  const ac = new AbortController();
  ac.abort();
  let chamouAbortado = false;
  const abortado = await resgatarPorConexaoNova(
    { "content-type": "application/json" },
    "{}",
    ac.signal,
    3000,
    async () => {
      chamouAbortado = true;
      return fakeOk;
    }
  );
  assert.equal(abortado, null);
  assert.equal(chamouAbortado, false);
});

test("validarEntregaCompletaVisionos sonda Range completo (>1 MiB), rejeita 401/403/410 e cancela stream em 206", async () => {
  const ranges = [];
  let cancelou403 = false;
  let cancelou206 = false;

  const negado = await validarEntregaCompletaVisionos(
    "https://audio.fixture.test/track?clen=2423688",
    2423688,
    "Safari/26.0",
    undefined,
    async (_url, init) => {
      ranges.push(init?.headers?.Range);
      return {
        status: 403,
        body: { cancel: async () => { cancelou403 = true; } },
      };
    }
  );
  assert.equal(negado, false);
  assert.equal(cancelou403, true);
  assert.equal(ranges[0], "bytes=0-2423687");

  const aceito = await validarEntregaCompletaVisionos(
    "https://audio.fixture.test/track?clen=2423688",
    2423688,
    "Safari/26.0",
    undefined,
    async (_url, init) => {
      ranges.push(init?.headers?.Range);
      return {
        status: 206,
        body: { cancel: async () => { cancelou206 = true; } },
      };
    }
  );
  assert.equal(aceito, true);
  assert.equal(cancelou206, true);
  assert.equal(ranges[1], "bytes=0-2423687");
});
