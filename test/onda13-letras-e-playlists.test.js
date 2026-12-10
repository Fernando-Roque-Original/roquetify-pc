import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  limparArtistaParaLetra,
  artistaPrincipalParaLetra,
  limparTituloParaLetra,
  gerarCandidatosDeBuscaDeLetra,
  converterParaLetraSimples,
} from "../src/lyrics.mjs";
import {
  criarPlaylist,
  sugerirNomeDePlaylist,
  normalizarDescricao,
  definirDescricaoPlaylist,
  adicionarFaixasEmLote,
  playlistsQueContemFaixa,
  sanearPlaylists,
} from "../src/playlists.mjs";
import {
  exportLibraryBackup,
  prepareLibraryRestore,
  restoreLibraryBackup,
} from "../src/library-backup.mjs";
import { parseId3v2, parseFlacMetadata } from "../src/biblioteca-local-node.mjs";
import { createRoquetifyServer, escolherCandidatoLrcLib } from "../server.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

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
    await run({ request: (p) => originalFetch(origin + p) });
  } finally {
    globalThis.fetch = originalFetch;
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

test("Onda 13 — limpeza de artista, título, split Artista - Música e conversão simples em src/lyrics.mjs", () => {
  assert.equal(limparArtistaParaLetra("Filipe Ret - Topic"), "Filipe Ret");
  assert.equal(limparArtistaParaLetra("TheWeekndVEVO"), "TheWeeknd");
  assert.equal(limparArtistaParaLetra("Queen Official"), "Queen");
  assert.equal(limparArtistaParaLetra("@matue_oficial"), "matue");

  assert.equal(artistaPrincipalParaLetra("Post Malone, Swae Lee"), "Post Malone");
  assert.equal(artistaPrincipalParaLetra("Matuê & Teto feat. WIU"), "Matuê");

  assert.equal(
    limparTituloParaLetra("Filipe Ret - Corta Pra Mim (Clipe Oficial) [Prod. Dallass]", "Filipe Ret - Topic"),
    "Corta Pra Mim"
  );
  assert.equal(
    limparTituloParaLetra("Evidências (Ao Vivo) [Vídeo Oficial]", "Chitãozinho & Xororó"),
    "Evidências (Ao Vivo)"
  );
  assert.equal(
    limparTituloParaLetra("Evidências (Ao Vivo) [Vídeo Oficial]", "Chitãozinho & Xororó", { removerVersao: true }),
    "Evidências"
  );

  const candidatos = gerarCandidatosDeBuscaDeLetra({
    trackName: "The Weeknd - Save Your Tears (Official Music Video)",
    artistName: "7clouds Lyrics",
  });
  assert.ok(
    candidatos.some((c) => c.artist === "The Weeknd" && c.track === "Save Your Tears"),
    `Esperava split Artista - Título em ${JSON.stringify(candidatos)}`
  );

  assert.equal(
    converterParaLetraSimples("[ti:Teste]\n[00:10.50] Primeira <00:11.00> linha\n[00:15.00] Segunda linha"),
    "Primeira linha\nSegunda linha"
  );
});

test("Onda 13 — /api/lyrics recupera letra de uploader (split Artista - Título), - Topic (lyrics.ovh) e clipe com intro longa (+35s)", async () => {
  // 1) Uploader channel "7clouds" com "The Weeknd - Save Your Tears (Official Music Video)"
  await comServidorMockado(async (url) => {
    if (url.hostname === "lrclib.net" && url.pathname === "/api/get") {
      return new Response("Not Found", { status: 404 });
    }
    if (url.hostname === "lrclib.net" && url.pathname === "/api/search") {
      const tr = url.searchParams.get("track_name") ?? "";
      const ar = url.searchParams.get("artist_name") ?? "";
      if (tr === "Save Your Tears" && ar === "The Weeknd") {
        return Response.json([
          {
            id: 90101,
            trackName: "Save Your Tears",
            artistName: "The Weeknd",
            duration: 215,
            plainLyrics: "I saw you dancing in a crowded room",
            syncedLyrics: "[00:10.00] I saw you dancing in a crowded room",
          },
        ]);
      }
      return Response.json([]);
    }
    return new Response("Not Found", { status: 404 });
  }, async ({ request }) => {
    const resp = await request(
      "/api/lyrics?track=" + encodeURIComponent("The Weeknd - Save Your Tears (Official Music Video)") +
      "&artist=" + encodeURIComponent("7clouds Lyrics") +
      "&duration=255"
    );
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.provider, "LRCLIB");
    assert.equal(body.lyrics.plainLyrics, "I saw you dancing in a crowded room");
    // Divergência de 40s (255 vs 215): entrega plainLyrics sem timestamps errados
    assert.equal(body.lyrics.syncedLyrics, null);
  });

  // 2) Fallback lyrics.ovh limpa "- Topic" do artista em vez de enviar cru
  let urlOvhChamada = "";
  await comServidorMockado(async (url) => {
    if (url.hostname === "lrclib.net") return new Response("Not Found", { status: 404 });
    if (url.hostname === "api.lyrics.ovh") {
      urlOvhChamada = url.pathname;
      if (url.pathname.includes("Filipe%20Ret") && !url.pathname.includes("Topic")) {
        return Response.json({ lyrics: "Linha 1 da letra\nLinha 2 da letra\nLinha 3 da letra\nLinha 4" });
      }
      return new Response("Not Found", { status: 404 });
    }
    return new Response("Not Found", { status: 404 });
  }, async ({ request }) => {
    const resp = await request(
      "/api/lyrics?track=" + encodeURIComponent("Invicto (Official Audio)") +
      "&artist=" + encodeURIComponent("Filipe Ret - Topic") +
      "&duration=200"
    );
    assert.equal(resp.status, 200);
    const body = await resp.json();
    assert.equal(body.provider, "lyrics.ovh");
    assert.match(body.lyrics.plainLyrics, /Linha 1 da letra/);
    assert.doesNotMatch(urlOvhChamada, /Topic/i);
  });

  // 3) escolherCandidatoLrcLib mantém rigor padrão (<=15s) e resgata quando aceitarDuracaoFlexivel=true
  const cands = [
    { id: 1, trackName: "Blinding Lights", artistName: "The Weeknd", duration: 200, syncedLyrics: "[00:05.00] Yeah" },
  ];
  assert.equal(
    escolherCandidatoLrcLib(cands, { trackName: "Blinding Lights", artistName: "The Weeknd", duration: 245 }),
    null
  );
  const resgatado = escolherCandidatoLrcLib(cands, {
    trackName: "Blinding Lights",
    artistName: "The Weeknd",
    duration: 245,
    aceitarDuracaoFlexivel: true,
  });
  assert.equal(resgatado?.id, 1);
  assert.equal(resgatado?._duracaoDivergente, true);
});

test("Onda 13 — biblioteca-local-node.mjs extrai letras embutidas de ID3v2 USLT e FLAC Vorbis LYRICS", () => {
  // Montar tag ID3v2.3 sintética com frame USLT contendo LRC
  const usltPayload = Buffer.concat([
    Buffer.from([0x03]), // UTF-8
    Buffer.from("por", "ascii"),
    Buffer.from([0x00]), // descrição vazia terminada em NUL
    Buffer.from("[00:05.00] Verso embutido no MP3\n[00:10.00] Segundo verso", "utf8"),
  ]);
  const frameHeader = Buffer.alloc(10);
  frameHeader.write("USLT", 0, 4, "ascii");
  frameHeader.writeUInt32BE(usltPayload.length, 4);
  const tagBody = Buffer.concat([frameHeader, usltPayload]);
  const id3Header = Buffer.alloc(10);
  id3Header.write("ID3", 0, 3, "ascii");
  id3Header[3] = 3; // v2.3
  const sz = tagBody.length;
  id3Header[6] = (sz >>> 21) & 0x7f;
  id3Header[7] = (sz >>> 14) & 0x7f;
  id3Header[8] = (sz >>> 7) & 0x7f;
  id3Header[9] = sz & 0x7f;
  const mp3Buf = Buffer.concat([id3Header, tagBody]);

  const metaSemLetra = parseId3v2(mp3Buf, { includeLyrics: false });
  assert.equal(metaSemLetra.hasLyrics, true);
  assert.equal(metaSemLetra.lyrics, null);

  const metaComLetra = parseId3v2(mp3Buf, { includeLyrics: true });
  assert.equal(metaComLetra.hasLyrics, true);
  assert.match(metaComLetra.lyrics?.syncedLyrics ?? "", /\[00:05\.00\] Verso embutido no MP3/);
  assert.match(metaComLetra.lyrics?.plainLyrics ?? "", /Verso embutido no MP3/);

  // Montar bloco FLAC Vorbis Comment com LYRICS
  const vendor = Buffer.from("Roquetify", "utf8");
  const comment = Buffer.from("LYRICS=Verso no FLAC\nSegunda linha", "utf8");
  const vc = Buffer.alloc(4 + vendor.length + 4 + 4 + comment.length);
  let off = 0;
  vc.writeUInt32LE(vendor.length, off); off += 4;
  vendor.copy(vc, off); off += vendor.length;
  vc.writeUInt32LE(1, off); off += 4;
  vc.writeUInt32LE(comment.length, off); off += 4;
  comment.copy(vc, off);
  const flacHeader = Buffer.alloc(8);
  flacHeader.write("fLaC", 0, 4, "ascii");
  flacHeader[4] = 0x80 | 4; // isLast + VORBIS_COMMENT
  flacHeader[5] = (vc.length >>> 16) & 0xff;
  flacHeader[6] = (vc.length >>> 8) & 0xff;
  flacHeader[7] = vc.length & 0xff;
  const flacMeta = parseFlacMetadata(Buffer.concat([flacHeader, vc]), { includeLyrics: true });
  assert.equal(flacMeta.hasLyrics, true);
  assert.equal(flacMeta.lyrics?.plainLyrics, "Verso no FLAC\nSegunda linha");
});

test("Onda 13 — playlists.mjs + library-backup.mjs: nome sugerido, descrição, lote, presença e round-trip de backup", () => {
  assert.equal(sugerirNomeDePlaylist([]), "Minha playlist #1");
  assert.equal(
    sugerirNomeDePlaylist([{ nome: "Minha playlist #1" }, { nome: "Minha playlist #2" }]),
    "Minha playlist #3"
  );
  assert.equal(normalizarDescricao("  Treino   pesado  \n  2026 "), "Treino pesado 2026");

  const f1 = { id: "yt:1", name: "Faixa 1", creator: "Artista 1", streamUrl: "ytmusic:aaaaaaaaaaa" };
  const f2 = { id: "yt:2", name: "Faixa 2", creator: "Artista 2", streamUrl: "ytmusic:bbbbbbbbbbb" };
  const p = criarPlaylist("Treino", [], { descricao: "Som para corrida", faixas: [f1] });
  assert.equal(p.descricao, "Som para corrida");
  assert.equal(p.faixas.length, 1);

  const lote = adicionarFaixasEmLote([p], p.id, [f1, f2, f2]);
  assert.equal(lote.adicionadas, 1);
  assert.equal(lote.repetidas, 2);
  assert.equal(lote.playlists[0].faixas.length, 2);
  assert.deepEqual(playlistsQueContemFaixa(lote.playlists, "yt:2"), [p.id]);

  const atualizada = definirDescricaoPlaylist(lote.playlists, p.id, "Nova nota");
  assert.equal(atualizada[0].descricao, "Nova nota");
  assert.equal(sanearPlaylists(atualizada)[0].descricao, "Nova nota");

  const semDesc = definirDescricaoPlaylist(atualizada, p.id, "   ");
  assert.equal(Object.hasOwn(semDesc[0], "descricao"), false);

  // Round-trip pelo library-backup.mjs preservando descricao
  const store = new Map([
    ["roquetify:playlists", JSON.stringify(atualizada)],
    ["roquetify:favorites", "[]"],
  ]);
  const storageMock = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
  };
  const jsonBackup = exportLibraryBackup(storageMock);
  const plano = prepareLibraryRestore(jsonBackup);
  assert.equal(plano.data.playlists[0].description, "Nova nota");

  const dest = new Map();
  const destStorage = {
    getItem: (k) => (dest.has(k) ? dest.get(k) : null),
    setItem: (k, v) => dest.set(k, String(v)),
    removeItem: (k) => dest.delete(k),
  };
  restoreLibraryBackup(destStorage, plano);
  const restauradas = JSON.parse(dest.get("roquetify:playlists"));
  assert.equal(restauradas[0].descricao, "Nova nota");
});

test("Onda 13 — contratos de markup HTML e CSS (Seção 26 sem soft e sem backdrop-filter)", () => {
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(ROOT, "src", "theme.css"), "utf8");
  assert.match(html, /id="lyrics-rescue"/);
  assert.match(html, /id="lyrics-paste-text"/);
  assert.match(html, /id="lyrics-search-submit"/);
  assert.match(html, /id="queue-save-playlist"/);
  assert.match(html, /id="playlist-rename-desc"/);
  assert.match(html, /id="seletor-faixa-resumo"/);

  const idx26 = css.indexOf("26. ONDA 13");
  assert.ok(idx26 > 0, "Seção 26 deve existir em src/theme.css");
  const sec26 = css.slice(idx26);
  assert.doesNotMatch(sec26, /data-theme="soft"/);
  assert.doesNotMatch(sec26, /backdrop-filter/);
  assert.match(sec26, /#lyrics-manual-toggle\[aria-pressed="true"\]/);
});
