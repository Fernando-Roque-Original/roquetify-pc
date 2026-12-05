import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import {
  normalizarTextoMusical,
  limparTituloCanonica,
  ehProvavelUploaderHandle,
  pontuarAutoridadeDaGravacao,
  deduplicarGravacoesEquivalentes,
  intercalarRadioDoArtista
} from "../src/fila-inteligente.mjs";
import {
  createRoquetifyServer,
  escolherCandidatoLrcLibPorTitulo
} from "../server.mjs";

// ============================================================================
// 1. Contratos do módulo puro src/fila-inteligente.mjs
// ============================================================================

test("src/fila-inteligente.mjs é módulo ES puro (sem node:, sem innerHTML, pt-BR explícito)", async () => {
  const caminho = fileURLToPath(new URL("../src/fila-inteligente.mjs", import.meta.url));
  const fonte = await readFile(caminho, "utf8");

  assert.equal(/\.innerHTML\s*=/.test(fonte), false, "innerHTML proibido em src/");
  assert.equal(/from\s+["']node:/.test(fonte), false, "imports node: proibidos em src/fila-inteligente.mjs");
  assert.equal(/require\s*\(/.test(fonte), false, "CommonJS proibido em módulo ES puro");

  for (const m of fonte.matchAll(/\.toLocale\w*\(([^)]*)\)/g)) {
    assert.ok(
      m[1].includes('"pt-BR"') || m[1].includes("'pt-BR'"),
      `toLocale* sem pt-BR explícito: ${m[0]}`
    );
  }
  for (const m of fonte.matchAll(/Intl\.\w+\(([^)]*)\)/g)) {
    assert.ok(
      m[1].includes('"pt-BR"') || m[1].includes("'pt-BR'"),
      `Intl.* sem pt-BR explícito: ${m[0]}`
    );
  }
});

// ============================================================================
// 2. normalizarTextoMusical e limparTituloCanonica
// ============================================================================

test("normalizarTextoMusical remove diacríticos, pontuação e normaliza separadores", () => {
  assert.equal(normalizarTextoMusical("Libertários Não Morrem"), "libertarios nao morrem");
  assert.equal(normalizarTextoMusical("  cj-musicbr_oficial;rap/trap  "), "cj musicbr oficial rap trap");
  assert.equal(normalizarTextoMusical("BK'"), normalizarTextoMusical("BK"));
  assert.equal(normalizarTextoMusical("Matuê & Xamã — Acústico!"), "matue xama acustico");
  assert.equal(normalizarTextoMusical(null), "");
  assert.equal(normalizarTextoMusical(undefined), "");
});

test("limparTituloCanonica remove ruídos de vídeo/prod/feat e preserva versões genuínas", () => {
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Official Video)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem [Clipe Oficial]"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Official Music Video)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Visualizer)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Lyric Video)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Audio)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Prod. Dallass)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Explicit)"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Libertários Não Morrem [Explicit]"), "Libertários Não Morrem");
  assert.equal(limparTituloCanonica("Planos (feat. Luccas Carlos)"), "Planos");
  assert.equal(limparTituloCanonica("Planos ft. Luccas Carlos"), "Planos");
  assert.equal(limparTituloCanonica("Planos part. Luccas Carlos"), "Planos");
  assert.equal(limparTituloCanonica("Planos (Part. Luccas Carlos) [Clipe Oficial]"), "Planos");

  // Preserva versões genuínas
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Ao Vivo)"), "Libertários Não Morrem (Ao Vivo)");
  assert.equal(limparTituloCanonica("Libertários Não Morrem (Ao Vivo) [Clipe Oficial]"), "Libertários Não Morrem (Ao Vivo)");
  assert.equal(limparTituloCanonica("Libertários Não Morrem - Ao Vivo"), "Libertários Não Morrem - Ao Vivo");
  assert.equal(limparTituloCanonica("Planos (Acústico)"), "Planos (Acústico)");
  assert.equal(limparTituloCanonica("Planos (Acustico)"), "Planos (Acustico)");
  assert.equal(limparTituloCanonica("Planos (Remix)"), "Planos (Remix)");
  assert.equal(limparTituloCanonica("Planos (Slowed)"), "Planos (Slowed)");
  assert.equal(limparTituloCanonica("Planos (Sped Up)"), "Planos (Sped Up)");
  assert.equal(limparTituloCanonica("Planos (Instrumental)"), "Planos (Instrumental)");
  assert.equal(limparTituloCanonica("Planos (Versão Acústica)"), "Planos (Versão Acústica)");
  assert.equal(limparTituloCanonica("Planos (Acoustic Version)"), "Planos (Acoustic Version)");
  assert.equal(limparTituloCanonica("Another Brick in the Wall (Part 2)"), "Another Brick in the Wall (Part 2)");
});

// ============================================================================
// 3. ehProvavelUploaderHandle e pontuarAutoridadeDaGravacao
// ============================================================================

test("ehProvavelUploaderHandle identifica uploaders/canais sem falsos positivos em artistas legítimos", () => {
  const uploaders = [
    ["cj-musicbr", null],
    ["trap_nacional", null],
    ["joaofmm02", null],
    ["rapbr2025", null],
    ["Filipe Ret - Topic", null],
    ["Canal Rap Oficial", null],
    ["7clouds Lyrics", null],
    ["Mainstreet Records", null],
    ["Som Livre Gravadora", null],
    ["Clipe Oficial BR", null],
    ["Trap Uploads", null],
    ["dj-reupload", null],
    ["Anime OST", null],
    ["@cj-musicbr", null],
    ["rapzinho", { source: "soundcloud" }]
  ];
  for (const [artista, item] of uploaders) {
    assert.equal(
      ehProvavelUploaderHandle(artista, item),
      true,
      `esperava uploader=true para "${artista}"`
    );
  }

  const legitimos = [
    "Filipe Ret",
    "BK",
    "BK'",
    "2ZDinizz",
    "L7NNON",
    "Mc Hariel",
    "Djonga",
    "Matuê",
    "Xamã",
    "Post Malone",
    "Costa Gold",
    "Jay-Z"
  ];
  for (const artista of legitimos) {
    assert.equal(
      ehProvavelUploaderHandle(artista),
      false,
      `falso positivo de uploader para artista legítimo "${artista}"`
    );
    assert.equal(
      ehProvavelUploaderHandle(artista, { source: "soundcloud" }),
      false,
      `falso positivo no SoundCloud para artista legítimo "${artista}"`
    );
  }
});

test("pontuarAutoridadeDaGravacao prioriza gravações canônicas sobre reuploads", () => {
  const deezerOficial = {
    id: "deezer:1001",
    name: "Libertários Não Morrem",
    creator: "Filipe Ret",
    source: "deezer",
    artistRemoteId: "deezer:4815548",
    artworkUrl: "https://e-cdns-images.dzcdn.net/images/cover/abc/1000x1000.jpg",
    durationSeconds: 188,
    popularity: 800000
  };
  const ytMusicOficial = {
    id: "ytmusic:abcdefghijk",
    name: "Libertários Não Morrem",
    creator: "Filipe Ret",
    source: "youtube-music",
    durationSeconds: 188
  };
  const soundcloudReupload = {
    id: "soundcloud:9999",
    name: "Libertários Não Morrem",
    creator: "cj-musicbr",
    source: "soundcloud",
    artworkUrl: "https://i1.sndcdn.com/artworks-0001-t500x500.jpg",
    durationSeconds: 189
  };

  assert.ok(pontuarAutoridadeDaGravacao(deezerOficial) > pontuarAutoridadeDaGravacao(soundcloudReupload));
  assert.ok(pontuarAutoridadeDaGravacao(ytMusicOficial) > pontuarAutoridadeDaGravacao(soundcloudReupload));
});

// ============================================================================
// 4. deduplicarGravacoesEquivalentes
// ============================================================================

test("deduplicarGravacoesEquivalentes colapsa reupload na posição mais antiga e preserva Ao Vivo/Remix", () => {
  const reupload = {
    id: "soundcloud:999",
    type: "tracks",
    name: "Libertários Não Morrem (Official Video)",
    creator: "cj-musicbr",
    source: "soundcloud",
    durationSeconds: 189
  };
  const outra = {
    id: "deezer:2000",
    type: "tracks",
    name: "Invicto",
    creator: "Filipe Ret",
    source: "deezer",
    artistRemoteId: "deezer:4815548",
    durationSeconds: 205
  };
  const oficial = {
    id: "deezer:1000",
    type: "tracks",
    name: "Libertários Não Morrem",
    creator: "Filipe Ret",
    source: "deezer",
    artistRemoteId: "deezer:4815548",
    artworkUrl: "https://e-cdns-images.dzcdn.net/images/cover/ret/1000x1000.jpg",
    durationSeconds: 188
  };
  const aoVivo = {
    id: "deezer:1002",
    type: "tracks",
    name: "Libertários Não Morrem (Ao Vivo)",
    creator: "Filipe Ret",
    source: "deezer",
    artistRemoteId: "deezer:4815548",
    durationSeconds: 194
  };
  const remix = {
    id: "deezer:1003",
    type: "tracks",
    name: "Libertários Não Morrem (Remix)",
    creator: "Filipe Ret",
    source: "deezer",
    artistRemoteId: "deezer:4815548",
    durationSeconds: 190
  };
  const artistaCard = {
    id: "deezer:artist:4815548",
    type: "artists",
    name: "Filipe Ret",
    creator: "1.000.000 seguidores",
    source: "deezer"
  };

  const resultado = deduplicarGravacoesEquivalentes([reupload, outra, oficial, aoVivo, remix, artistaCard]);

  // Reupload na posição 0 foi substituído pelo oficial (preservando posição 0)
  assert.equal(resultado.length, 5);
  assert.equal(resultado[0].id, "deezer:1000");
  assert.equal(resultado[1].id, "deezer:2000");
  assert.equal(resultado[2].id, "deezer:1002");
  assert.equal(resultado[3].id, "deezer:1003");
  assert.equal(resultado[4].id, "deezer:artist:4815548");
});

test("deduplicarGravacoesEquivalentes respeita duração incompatível (>10s) e opção colapsarPorTitulo", () => {
  const curta = { id: "a", name: "Libertários Não Morrem", creator: "Filipe Ret", source: "deezer", durationSeconds: 188 };
  const longa = { id: "b", name: "Libertários Não Morrem", creator: "Filipe Ret", source: "youtube-music", durationSeconds: 240 };
  assert.equal(deduplicarGravacoesEquivalentes([curta, longa]).length, 2);

  const art1 = { id: "c1", name: "Libertários Não Morrem", creator: "Filipe Ret", source: "deezer", artistRemoteId: "deezer:1", durationSeconds: 188 };
  const art2 = { id: "c2", name: "Libertários Não Morrem", creator: "Outro Artista", source: "audius", durationSeconds: 188 };
  assert.equal(deduplicarGravacoesEquivalentes([art1, art2]).length, 2);
  const colapsado = deduplicarGravacoesEquivalentes([art2, art1], { colapsarPorTitulo: true });
  assert.equal(colapsado.length, 1);
  assert.equal(colapsado[0].id, "c1");
});

// ============================================================================
// 5. intercalarRadioDoArtista
// ============================================================================

test("intercalarRadioDoArtista exclui faixa semente, deduplica e intercala sem repetir artista consecutivo", () => {
  const mk = (id, name, creator) => ({
    id,
    name,
    creator,
    source: "deezer",
    artistRemoteId: `deezer:${creator}`,
    durationSeconds: 190
  });

  const faixasSemente = [
    mk("r0", "Libertários Não Morrem (Clipe Oficial)", "Filipe Ret"),
    mk("r1", "Invicto", "Filipe Ret"),
    mk("r2", "Neurótico de Guerra", "Filipe Ret"),
    mk("r3", "Corte Americano", "Filipe Ret")
  ];

  const gruposRelacionados = [
    [mk("b1", "Planos", "BK'"), mk("b2", "Amanhecer", "BK'"), mk("dup", "Invicto", "Filipe Ret")],
    [mk("d1", "Olho de Tigre", "Djonga"), mk("d2", "Leal", "Djonga")],
    [mk("l1", "Freio da Blazer", "L7NNON"), mk("l2", "Perdição", "L7NNON")]
  ];

  const radio = intercalarRadioDoArtista({
    faixasSemente,
    gruposRelacionados,
    sementeTitulo: "Libertários Não Morrem",
    sementeArtista: "Filipe Ret",
    limite: 20
  });

  // Exclui semente mesmo com sufixo de ruído
  assert.equal(
    radio.some((t) => normalizarTextoMusical(limparTituloCanonica(t.name)) === "libertarios nao morrem"),
    false
  );

  // Sem títulos duplicados (ex.: "Invicto" só aparece uma vez)
  const titulos = radio.map((t) => normalizarTextoMusical(limparTituloCanonica(t.name)));
  assert.equal(new Set(titulos).size, titulos.length);

  // Padrão 2 relacionados -> 1 semente
  assert.equal(radio[0].creator, "BK'");
  assert.equal(radio[1].creator, "Djonga");
  assert.equal(radio[2].creator, "Filipe Ret");

  // Nunca repete o mesmo artista em posições consecutivas enquanto há variedade
  for (let i = 1; i < radio.length; i += 1) {
    assert.notEqual(
      normalizarTextoMusical(radio[i].creator),
      normalizarTextoMusical(radio[i - 1].creator),
      `artista repetido em sequência nas posições ${i - 1} e ${i}: ${radio[i].creator}`
    );
  }
});

// ============================================================================
// 6. Integração com server.mjs (/api/lyrics, /api/music-related, /api/music-search)
// ============================================================================

test("escolherCandidatoLrcLibPorTitulo exige título canônico exato, duração <= 12s e prefere syncedLyrics", () => {
  const lista = [
    { id: 1, trackName: "Libertários Não Morrem", artistName: "Filipe Ret", duration: 220, syncedLyrics: "[00:01.00] fora da janela" },
    { id: 2, trackName: "Libertários Não Morrem", artistName: "Filipe Ret", duration: 188, plainLyrics: "letra simples", syncedLyrics: null },
    { id: 3, trackName: "Libertários Não Morrem (Official Video)", artistName: "Filipe Ret", duration: 191, plainLyrics: "letra", syncedLyrics: "[00:01.00] sincr" },
    { id: 4, trackName: "Libertários Não Morrem (Ao Vivo)", artistName: "Filipe Ret", duration: 188, syncedLyrics: "[00:01.00] ao vivo" }
  ];

  const escolhido = escolherCandidatoLrcLibPorTitulo(lista, {
    trackName: "Libertários Não Morrem",
    duration: 188
  });
  assert.equal(escolhido?.id, 3);

  // Sem duração: exige >= 3 palavras
  assert.equal(
    escolherCandidatoLrcLibPorTitulo(
      [{ id: 9, trackName: "Planos Bonitos", artistName: "BK", duration: 200, syncedLyrics: "[00:01.00] x" }],
      { trackName: "Planos Bonitos", duration: 0 }
    ),
    null
  );
  assert.equal(
    escolherCandidatoLrcLibPorTitulo(lista, { trackName: "Libertários Não Morrem", duration: 0 })?.id,
    1
  );
});

async function comServidorMockado(handlerFetch, run) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const urlStr = typeof input === "string" ? input : input instanceof URL ? input.href : String(input?.url ?? input);
    if (urlStr.startsWith("http://127.0.0.1:")) return originalFetch(input, init);
    return handlerFetch(new URL(urlStr), init);
  };
  const server = createRoquetifyServer();
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  try {
    await run({
      request: (path) => originalFetch(origin + path)
    });
  } finally {
    globalThis.fetch = originalFetch;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("/api/lyrics recupera letra via fallback título+duração sem artist_name para reupload cj-musicbr", async () => {
  const urlsChamadas = [];
  await comServidorMockado(async (url) => {
    urlsChamadas.push(url.href);
    if (url.hostname === "lrclib.net" && url.pathname === "/api/get") {
      return new Response("Not Found", { status: 404 });
    }
    if (url.hostname === "lrclib.net" && url.pathname === "/api/search") {
      if (url.searchParams.has("artist_name")) {
        return Response.json([]);
      }
      return Response.json([
        {
          id: 5001,
          trackName: "Libertários Não Morrem",
          artistName: "Filipe Ret",
          duration: 189,
          plainLyrics: "Verso completo",
          syncedLyrics: "[00:05.00] Verso completo"
        }
      ]);
    }
    return new Response("Not Found", { status: 404 });
  }, async ({ request }) => {
    const resp = await request(
      "/api/lyrics?track=" + encodeURIComponent("Libertários Não Morrem (Clipe Oficial)") +
      "&artist=" + encodeURIComponent("cj-musicbr") +
      "&duration=188"
    );
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.provider, "LRCLIB");
    assert.equal(body.lyrics.artistName, "Filipe Ret");
    assert.equal(body.lyrics.syncedLyrics, "[00:05.00] Verso completo");
    assert.ok(
      urlsChamadas.some((u) => u.includes("/api/search?track_name=") && !u.includes("artist_name=")),
      "deveria chamar /api/search apenas com track_name sem artist_name"
    );
  });
});

test("/api/music-related resolve artista canônico via faixa quando artist é uploader handle e não colide no cache", async () => {
  const mkDzTrack = (id, title, artistId, artistName, duration = 190, rank = 500000) => ({
    id,
    title,
    duration,
    rank,
    readable: true,
    link: `https://www.deezer.com/track/${id}`,
    artist: { id: artistId, name: artistName },
    album: { title: "Álbum", cover_xl: `https://e-cdns-images.dzcdn.net/images/cover/${id}/1000x1000.jpg` }
  });

  await comServidorMockado(async (url) => {
    if (url.hostname === "api.deezer.com" && url.pathname === "/search") {
      const q = url.searchParams.get("q") ?? "";
      if (q.toLocaleLowerCase("pt-BR").includes("libert")) {
        return Response.json({
          data: [
            mkDzTrack(101, "Libertários Não Morrem", 4815548, "Filipe Ret", 188, 900000)
          ]
        });
      }
      if (q.toLocaleLowerCase("pt-BR").includes("planos")) {
        return Response.json({
          data: [
            mkDzTrack(201, "Planos", 4633500, "BK'", 219, 850000)
          ]
        });
      }
      return Response.json({ data: [] });
    }
    if (url.hostname === "api.deezer.com" && url.pathname === "/artist/4815548/top") {
      return Response.json({
        data: [
          mkDzTrack(101, "Libertários Não Morrem", 4815548, "Filipe Ret", 188),
          mkDzTrack(102, "Invicto", 4815548, "Filipe Ret", 200),
          mkDzTrack(103, "Neurótico de Guerra", 4815548, "Filipe Ret", 195)
        ]
      });
    }
    if (url.hostname === "api.deezer.com" && url.pathname === "/artist/4815548/related") {
      return Response.json({
        data: [
          { id: 4633500, name: "BK'", nb_fan: 427010 },
          { id: 999001, name: "Djonga", nb_fan: 500000 }
        ]
      });
    }
    if (url.hostname === "api.deezer.com" && url.pathname === "/artist/4633500/top") {
      return Response.json({
        data: [
          mkDzTrack(201, "Planos", 4633500, "BK'", 219),
          mkDzTrack(202, "Amanhecer", 4633500, "BK'", 205)
        ]
      });
    }
    if (url.hostname === "api.deezer.com" && url.pathname === "/artist/4633500/related") {
      return Response.json({
        data: [{ id: 999001, name: "Djonga", nb_fan: 500000 }]
      });
    }
    if (url.hostname === "api.deezer.com" && url.pathname === "/artist/999001/top") {
      return Response.json({
        data: [
          mkDzTrack(301, "Olho de Tigre", 999001, "Djonga", 210),
          mkDzTrack(302, "Leal", 999001, "Djonga", 204)
        ]
      });
    }
    return Response.json({ data: [] });
  }, async ({ request }) => {
    const r1 = await request(
      "/api/music-related?artist=cj-musicbr&track=" + encodeURIComponent("Libertários Não Morrem") + "&duration=188&limit=10"
    );
    assert.equal(r1.status, 200);
    const d1 = await r1.json();
    assert.equal(d1.artist?.name, "Filipe Ret");
    assert.equal(
      d1.items.some((t) => normalizarTextoMusical(t.name) === "libertarios nao morrem"),
      false,
      "faixa semente não deve repetir na rádio"
    );
    assert.ok(d1.items.some((t) => t.creator === "BK'"));
    assert.ok(d1.items.some((t) => t.creator === "Djonga"));
    assert.ok(d1.items.some((t) => t.creator === "Filipe Ret"));

    // Segunda faixa sob o mesmo uploader não pode colidir com o cache da primeira
    const r2 = await request(
      "/api/music-related?artist=cj-musicbr&track=" + encodeURIComponent("Planos") + "&duration=219&limit=10"
    );
    assert.equal(r2.status, 200);
    const d2 = await r2.json();
    assert.equal(d2.artist?.name, "BK'");
    assert.equal(
      d2.items.some((t) => normalizarTextoMusical(t.name) === "planos"),
      false
    );
  });
});

test("/api/lyrics não dispara fallback por título após 503 do LRCLIB", async () => {
  const urlsChamadas = [];
  await comServidorMockado(async (url) => {
    urlsChamadas.push(url.href);
    if (url.hostname === "lrclib.net") {
      return new Response("Service Unavailable", { status: 503, headers: { "retry-after": "0" } });
    }
    return new Response("Not Found", { status: 404 });
  }, async ({ request }) => {
    const resp = await request(
      "/api/lyrics?track=" + encodeURIComponent("Libertários Não Morrem") +
      "&artist=" + encodeURIComponent("Filipe Ret") +
      "&duration=188"
    );
    assert.equal(resp.status, 502);
    assert.equal(
      urlsChamadas.some((u) => u.includes("/api/search")),
      false,
      "não deve consultar /api/search após 503"
    );
  });
});

test("/api/music-related faz fallback pelo artista canônico sem buscar palavras lexicais da faixa", async () => {
  const consultasYt = [];
  await comServidorMockado(async (url, init) => {
    if (url.hostname === "api.deezer.com") {
      return Response.json({ data: [] });
    }
    if (url.hostname === "music.youtube.com" && url.pathname.includes("/search")) {
      const body = JSON.parse(String(init?.body ?? "{}"));
      consultasYt.push(String(body.query ?? ""));
      return Response.json({
        contents: {
          tabbedSearchResultsRenderer: {
            tabs: [{
              tabRenderer: {
                content: {
                  sectionListRenderer: {
                    contents: [{
                      musicShelfRenderer: {
                        contents: [
                          {
                            musicResponsiveListItemRenderer: {
                              playlistItemData: { videoId: "aaaaaaaaaaa" },
                              flexColumns: [
                                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Amor de Primavera" }] } } },
                                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Artista Underground • 3:10" }] } } }
                              ]
                            }
                          },
                          {
                            musicResponsiveListItemRenderer: {
                              playlistItemData: { videoId: "bbbbbbbbbbb" },
                              flexColumns: [
                                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Outra Faixa Real" }] } } },
                                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Artista Underground • 3:20" }] } } }
                              ]
                            }
                          }
                        ]
                      }
                    }]
                  }
                }
              }
            }]
          }
        }
      });
    }
    return Response.json({ data: [] });
  }, async ({ request }) => {
    const resp = await request(
      "/api/music-related?artist=" + encodeURIComponent("Artista Underground") +
      "&track=" + encodeURIComponent("Amor de Primavera") +
      "&duration=190&limit=10"
    );
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.ok(consultasYt.length > 0);
    assert.equal(consultasYt[0], "Artista Underground", "fallback deve buscar apenas pelo artista, nunca pelo título");
    assert.equal(body.items.some((t) => normalizarTextoMusical(t.name) === "amor de primavera"), false);
    assert.equal(body.items[0]?.name, "Outra Faixa Real");
  });
});

test("/api/music-search colapsa reupload cj-musicbr mantendo gravação canônica de Filipe Ret", async () => {
  await comServidorMockado(async (url) => {
    if (url.hostname === "api.deezer.com" && url.pathname === "/search/track") {
      return Response.json({
        data: [
          {
            id: 777001,
            title: "Libertários Não Morrem",
            duration: 188,
            rank: 850000,
            readable: true,
            link: "https://www.deezer.com/track/777001",
            artist: { id: 4815548, name: "Filipe Ret" },
            album: { title: "Imaterial", cover_xl: "https://e-cdns-images.dzcdn.net/images/cover/ret/1000x1000.jpg" }
          }
        ]
      });
    }
    if (url.hostname === "soundcloud.com") {
      return new Response('<script src="https://a-v2.sndcdn.com/assets/test-0.js"></script>', { status: 200 });
    }
    if (url.hostname === "a-v2.sndcdn.com") {
      return new Response('{client_id:"1234567890abcdef1234567890abcdef"}', { status: 200 });
    }
    if (url.hostname === "api-v2.soundcloud.com") {
      return Response.json({
        collection: [
          {
            id: 999888,
            title: "Libertários Não Morrem",
            duration: 189000,
            permalink_url: "https://soundcloud.com/cj-musicbr/libertarios-nao-morrem",
            artwork_url: "https://i1.sndcdn.com/artworks-0001-large.jpg",
            user: { username: "cj-musicbr" },
            media: {
              transcodings: [
                {
                  format: { protocol: "hls", mime_type: "audio/mp4" },
                  url: "https://api-v2.soundcloud.com/media/999888/stream/hls"
                }
              ]
            }
          }
        ]
      });
    }
    if (url.hostname === "api.audius.co" && url.pathname === "/") {
      return Response.json({ data: ["https://api.audius.co"] });
    }
    return Response.json({ data: [], items: [], results: [], recordings: [], response: { docs: [] } });
  }, async ({ request }) => {
    const resp = await request("/api/music-search?q=" + encodeURIComponent("Libertários Não Morrem") + "&category=tracks&limit=10");
    assert.equal(resp.status, 200);
    const body = await resp.json();
    const libertarios = body.items.filter(
      (i) => normalizarTextoMusical(limparTituloCanonica(i.name)) === "libertarios nao morrem"
    );
    assert.equal(libertarios.length, 1, "reupload e faixa oficial devem colapsar em 1 único resultado");
    assert.equal(libertarios[0].creator, "Filipe Ret");
    assert.equal(libertarios[0].source, "deezer");
  });
});
