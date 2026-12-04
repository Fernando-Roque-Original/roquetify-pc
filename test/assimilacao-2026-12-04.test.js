import test from "node:test";
import assert from "node:assert/strict";
import { escolherCandidatoLrcLib } from "../server.mjs";
import { pontuarDuracao, rankYouTubeMatches } from "../src/providers.js";
import { extrairMarcadores, compararVersoes } from "../src/marcadores-de-versao.mjs";
import { criarAntecipacao } from "../src/crossfade-antecipacao.mjs";
import { criarTransicao } from "../src/crossfade-transicao.mjs";
import { resolveYouTubeAudio, limparVisitorData } from "../src/youtube-music.mjs";

test("SPEC 4.1: marcadores 8d e bass boosted sao classificados como altered", () => {
  assert.equal(extrairMarcadores("Blinding Lights (8D Audio)").tipo, "altered");
  assert.equal(extrairMarcadores("Blinding Lights 8D").tipo, "altered");
  assert.equal(extrairMarcadores("Blinding Lights (Bass Boosted)").tipo, "altered");
  assert.equal(extrairMarcadores("Blinding Lights bass boost").tipo, "altered");
  assert.equal(compararVersoes("Blinding Lights", "Blinding Lights (8D Audio)").compativel, false);
  assert.equal(compararVersoes("Blinding Lights (8D Audio)", "Blinding Lights (8D Audio)").compativel, true);
});

test("SPEC 4.2: pontuarDuracao entrega bonus exponencial suave e e neutro sem dado", () => {
  assert.equal(pontuarDuracao(0, 200), 0);
  assert.equal(pontuarDuracao(200, 0), 0);
  assert.equal(pontuarDuracao(200, 200), 30);
  assert.equal(pontuarDuracao(200, 202), 25);
  assert.equal(pontuarDuracao(200, 205), 18);
  assert.ok(pontuarDuracao(200, 201) > pontuarDuracao(200, 215));
  assert.equal(pontuarDuracao(200, 250), 0);

  const ranked = rankYouTubeMatches([
    { videoId: "aaaaaaaaaaa", name: "Blinding Lights", creator: "The Weeknd", durationSeconds: 260 },
    { videoId: "bbbbbbbbbbb", name: "Blinding Lights", creator: "The Weeknd", durationSeconds: 201 }
  ], { title: "Blinding Lights", artist: "The Weeknd", durationSeconds: 200 });
  assert.equal(ranked[0].item.videoId, "bbbbbbbbbbb");
});

test("SPEC 2: escolherCandidatoLrcLib respeita +-2s/+-4s, rejeita >15s e prefere syncedLyrics", () => {
  const lista = [
    { id: 1, trackName: "Blinding Lights", artistName: "The Weeknd", duration: 240, syncedLyrics: "[00:01.00] longa" },
    { id: 2, trackName: "Blinding Lights", artistName: "The Weeknd", duration: 203, plainLyrics: "plain", syncedLyrics: null },
    { id: 3, trackName: "Blinding Lights", artistName: "The Weeknd", duration: 201, plainLyrics: "plain", syncedLyrics: "[00:01.00] sync" }
  ];
  const escolhido = escolherCandidatoLrcLib(lista, {
    trackName: "Blinding Lights",
    artistName: "The Weeknd",
    duration: 200
  });
  assert.equal(escolhido?.id, 3);

  const soDistante = escolherCandidatoLrcLib([
    { id: 9, trackName: "Blinding Lights", artistName: "The Weeknd", duration: 300, syncedLyrics: "[00:01.00] x" }
  ], { trackName: "Blinding Lights", artistName: "The Weeknd", duration: 200 });
  assert.equal(soDistante, null);
});

test("SPEC 3: antecipacao preserva payload resolvido, aciona aoInvalidar e decide handoff gapless", () => {
  let invalidacoes = 0;
  const a = criarAntecipacao({ aoInvalidar: () => { invalidacoes += 1; } });
  const B = { id: "b", name: "Faixa B" };
  a.devePedir({ proxima: B, posicaoSegundos: 190, duracaoSegundos: 200, isLive: false, crossfadeSegundos: 0 });
  const ok = a.guardar({
    geracaoDoPedido: a.geracao,
    item: B,
    url: "/api/ytmusic-stream?videoId=bbbbbbbbbbb",
    resolved: { streamUrl: "ytmusic:bbbbbbbbbbb", playbackType: "audio" }
  });
  assert.equal(ok, true);
  assert.equal(
    a.deveHandoffGapless({ proxima: B, posicaoSegundos: 199.95, duracaoSegundos: 200, crossfadeSegundos: 0, isLive: false }).trocar,
    true
  );
  assert.equal(
    a.deveHandoffGapless({ proxima: B, posicaoSegundos: 195, duracaoSegundos: 200, crossfadeSegundos: 0, isLive: false }).trocar,
    false
  );
  const consumido = a.consumir({ id: "a" });
  assert.equal(consumido?.resolved?.streamUrl, "ytmusic:bbbbbbbbbbb");
  a.invalidar("troca");
  assert.equal(invalidacoes, 1);
});

test("SPEC 3: transicao conclui repassando currentTime do audioB ao principal", () => {
  let posRecebida = -1;
  const principal = { src: null, play: () => Promise.resolve(), pause() {} };
  const secundario = { src: null, currentTime: 6.4, play: () => Promise.resolve(), pause() {}, removeAttribute() {} };
  const motor = { disponivel: true, fadeConcluido: true, iniciarFade: () => true, cancelarFade: () => true };
  const t = criarTransicao({
    motor,
    audioPrincipal: principal,
    audioSecundario: secundario,
    aplicarNoPrincipal: (_item, _url, pos) => { posRecebida = pos; },
    agendar: () => 1,
    cancelarAgendamento: () => {}
  });
  t.comecar({ item: { id: "b" }, url: "/api/ytmusic-stream?videoId=bbbbbbbbbbb", duracaoSegundos: 6 });
  t.concluir();
  assert.equal(posRecebida, 6.4);
});

test("SPEC 1: youtube-music prefere trilha original e parseia sw.js_data XSSI estruturado", async () => {
  const originalFetch = globalThis.fetch;
  limparVisitorData();
  globalThis.fetch = async (url, options = {}) => {
    const s = String(url);
    if (s === "https://music.youtube.com/") return { ok: false, status: 500, text: async () => "" };
    if (s === "https://www.youtube.com/sw.js_data") {
      assert.equal(options.headers.referer, "https://www.youtube.com/sw.js");
      const xssi = ")]}'\n" + JSON.stringify([[[], [], [[["", "", "", "", "", "", "", "", "", "", "", "", "", "CgtXSSI_STRUCTURED_VISITOR_2026"]]]]]);
      return { ok: true, status: 200, text: async () => xssi };
    }
    assert.ok(s.includes("prettyPrint=false&alt=json"));
    return {
      ok: true,
      status: 200,
      json: async () => ({
        playabilityStatus: { status: "OK" },
        videoDetails: { title: "Track", author: "Artist", lengthSeconds: "200" },
        streamingData: {
          adaptiveFormats: [
            { mimeType: "audio/webm", url: "https://ex/dub", bitrate: 160000, itag: 251, audioTrack: { audioIsDefault: false, displayName: "Spanish (dubbed)" } },
            { mimeType: "audio/webm", url: "https://ex/orig", bitrate: 140000, itag: 251, audioTrack: { audioIsDefault: true, displayName: "English original" } }
          ]
        }
      })
    };
  };
  try {
    const res = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(res?.url, "https://ex/orig");
  } finally {
    globalThis.fetch = originalFetch;
    limparVisitorData();
  }
});
