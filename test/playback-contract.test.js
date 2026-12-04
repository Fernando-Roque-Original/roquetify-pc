import test from "node:test";
import assert from "node:assert/strict";
import {
  assessPlaybackCompletion, isPartialPlayback, isPreviewPlayback, playbackScopeFor
} from "../src/playback-contract.mjs";

const scopes = new Map([
  ["youtube-music", { scope: "partial", seekable: false, truncatedAt: 917504 }],
  ["deezer", { scope: "preview", seconds: 30, seekable: false }],
  ["soundcloud", { scope: "full", seekable: true }]
]);

test("reprodução resolvida usa playbackSource sem perder catalogSource", () => {
  const item = { source: "youtube-direct", catalogSource: "musicbrainz", playbackSource: "youtube-music" };
  assert.equal(playbackScopeFor(item, scopes).scope, "partial");
  assert.equal(item.catalogSource, "musicbrainz");
});

test("YouTube parcial é sinalizado mesmo sem audioScope full", () => {
  assert.equal(isPartialPlayback({ playbackSource: "youtube-music" }, scopes), true);
  assert.equal(isPartialPlayback({ playbackScope: "partial", truncatedAt: 0 }, scopes), true);
});

test("preview Deezer não é confundida com faixa completa", () => {
  const item = { playbackSource: "deezer", playbackScope: "preview", previewSeconds: 30 };
  assert.equal(isPreviewPlayback(item, scopes), true);
  assert.equal(assessPlaybackCompletion(item, 30, 210, scopes).status, "expected-limit");
});

test("fonte full que termina antes de 90% é marcada como falha", () => {
  const item = { playbackSource: "soundcloud", playbackScope: "full" };
  const result = assessPlaybackCompletion(item, 80, 200, scopes);
  assert.equal(result.status, "unexpected-short");
  assert.equal(result.ratio, 0.4);
});

test("fonte full próxima do fim é aceita", () => {
  const item = { playbackSource: "soundcloud", playbackScope: "full" };
  assert.equal(assessPlaybackCompletion(item, 199, 200, scopes).status, "complete");
});

test("duracao desconhecida nao comprova reproducao completa", () => {
  for (const expected of [undefined, null, 0, -1, NaN, Infinity, -Infinity, "n/a"]) {
    for (const current of [0, 20]) {
      assert.deepEqual(assessPlaybackCompletion({}, current, expected), {
        status: "unknown-duration", ratio: null
      }, `current=${current}, expected=${expected}`);
    }
  }
});

test("posicao invalida nao comprova termino de faixa com duracao conhecida", () => {
  for (const current of [undefined, null, "", "n/a", -1, NaN, Infinity, -Infinity]) {
    assert.deepEqual(assessPlaybackCompletion({}, current, 200), {
      status: "unknown-position", ratio: null
    }, `current=${current}`);
  }
});

test("posicao invalida nao permite avancar quando a duracao tambem e desconhecida", () => {
  for (const expected of [undefined, null, 0, -1, NaN, Infinity]) {
    for (const current of [undefined, null, "n/a", -1, NaN, Infinity]) {
      assert.deepEqual(assessPlaybackCompletion({}, current, expected), {
        status: "unknown-position", ratio: null
      });
    }
  }
});

test("termino de live nao comprova gravacao completa mesmo com duracao finita", () => {
  for (const item of [{ isLive: true }, { playbackScope: "live" }]) {
    assert.deepEqual(assessPlaybackCompletion(item, 200, 200), {
      status: "live-ended", ratio: null
    });
  }
});

// A FAIXA GRAVADA CARREGA `previewSeconds: 0`, e nao a ausencia do campo.
//
// `storeableTrack` escreve `Number(item.previewSeconds) || 0`. A partir dai o
// campo EXISTE valendo zero, e `0 ?? 30` devolve 0 — porque `??` so troca null
// e undefined. O selo saia "amostra 0s".
//
// Se este assert voltar a dar 0, o `??` voltou para o campo `seconds`.
test("previewSeconds gravado como 0 cai no padrao do provedor, nao em 0s", () => {
  const item = { playbackSource: "deezer", playbackScope: "preview", previewSeconds: 0 };
  assert.equal(playbackScopeFor(item, scopes).seconds, 30);
});

// O CONTRARIO VALE PARA `truncatedAt`: ali o 0 e uma RESPOSTA.
//
// "nao trunca" e um fato, nao um campo vazio. Se o 0 passasse a cair no padrao
// do provedor, TODA faixa boa do YouTube viraria "toca ~57s" — o defeito
// oposto, e bem pior: o usuario pararia de confiar no aviso.
test("truncatedAt 0 continua sendo 'nao trunca', e nao cai no padrao", () => {
  const item = { playbackSource: "youtube-music", truncatedAt: 0 };
  assert.equal(playbackScopeFor(item, scopes).truncatedAt, 0);
  assert.equal(isPartialPlayback(item, scopes), true, "o scope partial ainda manda");
  assert.equal(
    playbackScopeFor({ playbackSource: "soundcloud", truncatedAt: 0 }, scopes).truncatedAt,
    0
  );
});
