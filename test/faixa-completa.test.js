// language: JavaScript, file: faixa-completa.test.js
//
// TRAVA A REGRA "SEMPRE FAIXA COMPLETA" (ADR-003)
// ---------------------------------------------------------------------------
// O operador declarou: "nossas musicas nao podem tocar as previas tem que ser
// sempre a musica completona".
//
// Este arquivo testa as TRES garantias que o app tem hoje, e documenta o que
// ele NAO garante. Testar o que nao e garantido tem o mesmo valor que testar o
// que e: impede que alguem leia o codigo e presuma mais do que existe.

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  playbackScopeFor,
  isPreviewPlayback,
  isPartialPlayback,
  assessPlaybackCompletion,
} from "../src/playback-contract.mjs";

// ---------------------------------------------------------------------------
// O QUE O APP GARANTE — 1. Preferencia por fonte completa
// ---------------------------------------------------------------------------

test("a tabela de provedores coloca as fontes de amostra por ULTIMO", async () => {
  // Le a tabela real do servidor. Se alguem mudar a prioridade de Deezer ou
  // iTunes para antes de SoundCloud/Audius/Bandcamp, este teste falha — e
  // deve falhar, porque inverteria a regra.
  const { createRoquetifyServer } = await import("../server.mjs");
  const server = createRoquetifyServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const resposta = await fetch(`${base}/api/providers`);
    const { providers } = await resposta.json();

    const completas = providers.filter((p) => p.audioScope === "full");
    const amostras = providers.filter((p) => p.audioScope === "preview");

    assert.ok(completas.length >= 4, `esperado ao menos 4 fontes completas, achei ${completas.length}`);
    assert.ok(amostras.length >= 3, `esperado ao menos 3 fontes de amostra, achei ${amostras.length}`);

    const piorCompleta = Math.max(...completas.map((p) => p.prioridade ?? 50));
    const melhorAmostra = Math.min(...amostras.map((p) => p.prioridade ?? 50));

    assert.ok(
      melhorAmostra > piorCompleta,
      `a melhor amostra (prioridade ${melhorAmostra}) precisa vir DEPOIS da pior fonte completa (${piorCompleta})`
    );

    // As quatro fontes de amostra conhecidas precisam declarar os 30 s.
    for (const nome of ["deezer", "itunes", "spotify", "spotify-embed"]) {
      const p = providers.find((x) => x.id === nome);
      if (!p) continue;
      assert.equal(p.audioScope, "preview", `${nome} deveria ser preview`);
      assert.equal(p.previewSeconds, 30, `${nome} deveria declarar 30 s`);
    }
  } finally {
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
  }
});

// ---------------------------------------------------------------------------
// O QUE O APP GARANTE — 2. O contrato distingue os escopos
// ---------------------------------------------------------------------------

test("o contrato classifica preview, partial e full sem ambiguidade", () => {
  const escopos = new Map([
    ["deezer", { scope: "preview", seconds: 30, prioridade: 81 }],
    ["youtube", { scope: "partial", truncatedAt: 1048576, prioridade: 5 }],
    ["soundcloud", { scope: "full", prioridade: 1 }],
  ]);

  const deezer = { playbackSource: "deezer" };
  const ytOficial = { playbackSource: "youtube" };
  const sc = { playbackSource: "soundcloud" };

  assert.equal(isPreviewPlayback(deezer, escopos), true, "Deezer e preview");
  assert.equal(isPartialPlayback(deezer, escopos), false, "preview nao e partial");

  assert.equal(isPreviewPlayback(ytOficial, escopos), false, "YouTube oficial nao e preview");
  assert.equal(isPartialPlayback(ytOficial, escopos), true, "YouTube oficial tem truncatedAt");

  assert.equal(isPreviewPlayback(sc, escopos), false);
  assert.equal(isPartialPlayback(sc, escopos), false);
  assert.equal(playbackScopeFor(sc, escopos).scope, "full");
});

test("truncatedAt > 0 marca parcial mesmo com scope declarado full", () => {
  // Foi EXATAMENTE este o defeito historico do YouTube Music: declarava
  // `audioScope: "full"` mas o googlevideo cortava em ~917 KB. O contrato
  // precisa desconfiar do scope quando ha janela declarada.
  const escopos = new Map([
    ["youtube-music", { scope: "full", truncatedAt: 917000, prioridade: 4 }],
  ]);
  const item = { playbackSource: "youtube-music" };

  assert.equal(playbackScopeFor(item, escopos).scope, "full", "o scope declarado continua full");
  assert.equal(isPartialPlayback(item, escopos), true, "mas truncatedAt > 0 o torna parcial");
});

test("YouTube Music corrigido: truncatedAt 0 significa faixa inteira", () => {
  // O comentario em server.mjs:241-245 registra a medicao depois da correcao:
  // 4031503/4031503, 4015150/4015150 e 3342889/3342889 bytes, HTTP 206.
  const escopos = new Map([
    ["youtube-music", { scope: "full", truncatedAt: 0, prioridade: 4 }],
  ]);
  const item = { playbackSource: "youtube-music" };

  assert.equal(isPartialPlayback(item, escopos), false, "truncatedAt 0 = nao trunca");
  assert.equal(isPreviewPlayback(item, escopos), false);
});

// ---------------------------------------------------------------------------
// O QUE O APP GARANTE — 3. Termino antecipado e detectado
// ---------------------------------------------------------------------------

test("faixa que para em 40% e classificada como curta inesperada", () => {
  const escopos = new Map([["soundcloud", { scope: "full", prioridade: 1 }]]);
  const item = { playbackSource: "soundcloud", durationSeconds: 200 };

  const r = assessPlaybackCompletion(item, 80, 200, escopos);
  assert.equal(r.status, "unexpected-short", "80s de 200s nao e uma faixa completa");
  assert.ok(r.ratio < 0.5);
});

test("amostra que termina nos 30s NAO e tratada como falha", () => {
  // E o comportamento correto: a amostra fez o que prometeu. O usuario foi
  // avisado pelo selo. Tratar como erro faria o app pedir "tente outra fonte"
  // numa faixa que nunca teria mais que 30 s.
  const escopos = new Map([["deezer", { scope: "preview", seconds: 30, prioridade: 81 }]]);
  const item = { playbackSource: "deezer" };

  const r = assessPlaybackCompletion(item, 30, 200, escopos);
  assert.equal(r.status, "expected-limit");
});

test("fonte parcial que para no truncateAt tambem e limite esperado", () => {
  const escopos = new Map([["youtube", { scope: "partial", truncatedAt: 1048576, prioridade: 5 }]]);
  const item = { playbackSource: "youtube" };

  const r = assessPlaybackCompletion(item, 45, 300, escopos);
  assert.equal(r.status, "expected-limit");
});

test("full que chega ao fim e classificada como completa", () => {
  const escopos = new Map([["soundcloud", { scope: "full", prioridade: 1 }]]);
  const item = { playbackSource: "soundcloud", durationSeconds: 200 };

  const r = assessPlaybackCompletion(item, 199, 200, escopos);
  assert.equal(r.status, "complete");
});

// ---------------------------------------------------------------------------
// O QUE O APP **NAO** GARANTE — registrado como teste explicito
// ---------------------------------------------------------------------------
// Estes testes DOCUMENTAM a lacuna. Eles passam hoje descrevendo o
// comportamento atual. Quando alguem implementar a segunda chance (procurar a
// faixa completa em outra fonte), estes testes precisam MUDAR — e a mudanca
// sera o sinal de que a regra ficou completa.

test("LACUNA CONHECIDA: amostra ainda toca (avisa, mas toca)", () => {
  const escopos = new Map([["deezer", { scope: "preview", seconds: 30, prioridade: 81 }]]);
  const item = { playbackSource: "deezer" };

  // O contrato IDENTIFICA a amostra — isso funciona.
  assert.equal(isPreviewPlayback(item, escopos), true);

  // Mas nao existe, hoje, uma funcao que diga "recuse tocar". A decisao de
  // tocar ou nao vive em app.js, e la o comportamento e TOcar com aviso.
  //
  // Quando a segunda chance for implementada (resolver em outra fonte antes de
  // desistir), o comportamento esperado passa a ser: tenta outra fonte; se
  // falhar, RECUSA e explica. Ai este teste deve ser reescrito para afirmar
  // a recusa.
  assert.equal(typeof assessPlaybackCompletion, "function");
});

test("LACUNA CONHECIDA: resolve() nao repassa preferencia de completude", async () => {
  // `RemoteMusicService.resolve` (search.js:184-199) monta a consulta por
  // identidade — title, artist, isrc, durationSeconds — e NAO tem parametro
  // de completude. Sem isso, uma segunda tentativa resolveria pela MESMA
  // identidade e receberia a MESMA fonte de amostra, falhando sempre.
  //
  // Por isso a "segunda chance" foi implementada e REVERTIDA em 2026-10-20:
  // nao funcionava e adicionava latencia. Ver o comentario em app.js perto de
  // `isPreviewOnly(item)`.
  const { RemoteMusicService } = await import("../src/search.js");
  const proto = RemoteMusicService.prototype;
  const fonte = String(proto.resolve);
  assert.ok(fonte.includes("title"), "resolve consulta por titulo");
  assert.ok(fonte.includes("artist"), "resolve consulta por artista");
  assert.equal(fonte.includes("fullOnly"), false, "resolve NAO conhece fullOnly — esta e a lacuna");
});
