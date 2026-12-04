// language: JavaScript, file: queue-continuation-fases.test.js
//
// REGRESSAO DA DEMORA PARA AVANCAR DE FAIXA
// ---------------------------------------------------------------------------
// O defeito medido: quando a faixa acabava, `playAdjacent` chamava
// `queueContinuation.start()`, que fazia BUSCA DE REDE antes de tocar — com
// timeout de 10 s. A proxima faixa so comecava a ser procurada no instante em
// que a anterior terminava.
//
// A correcao separa PREPARAR de APLICAR. Estes testes travam as tres
// propriedades que fazem o prefetch ser seguro:
//   1. `prepare` NAO toca nada (nao chama apply)
//   2. `consume` NAO espera rede (aplica o que ja esta em memoria)
//   3. uma troca de faixa invalida o resultado preparado (nao entrega a
//      continuacao da faixa antiga)

import { test } from "node:test";
import assert from "node:assert/strict";

import { createQueueContinuation } from "../src/queue-continuation.mjs";

/** Uma busca falsa, com atraso controlado, para medir a ordem das operacoes. */
function buscaFalsa(itens, atrasoMs = 0) {
  const chamadas = [];
  const search = async (termo, opcoes, signal) => {
    chamadas.push({ termo, signal });
    if (atrasoMs) await new Promise((r) => setTimeout(r, atrasoMs));
    if (signal?.aborted) throw new Error("abortado");
    return { items: itens };
  };
  return { search, chamadas };
}

const FAIXA = { id: "a1", name: "Primeira", creator: "Froid", streamUrl: "ytmusic:AAAAAAAAAAA", type: "tracks" };

const CANDIDATO_OK = {
  id: "b2", name: "Outra", creator: "Froid", type: "tracks",
  streamUrl: "ytmusic:BBBBBBBBBBB", playbackScope: "full",
};

// ---------------------------------------------------------------------------
// A ANTECIPACAO NAO PODE TOCAR NADA
// ---------------------------------------------------------------------------

test("prepare resolve a proxima faixa SEM chamar apply", async () => {
  const aplicados = [];
  const { search } = buscaFalsa([CANDIDATO_OK]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  const item = await qc.prepare(FAIXA, []);

  assert.equal(item?.id, "b2", "prepare precisa devolver o item resolvido");
  assert.equal(aplicados.length, 0, "prepare NAO pode tocar — essa e a razao de existir");
  assert.equal(qc.isReady(FAIXA), true, "depois de prepare, a proxima esta pronta");
});

test("consume aplica o que ja esta preparado, sem nova busca", async () => {
  const aplicados = [];
  const { search, chamadas } = buscaFalsa([CANDIDATO_OK]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  await qc.prepare(FAIXA, []);
  const buscasAposPrepare = chamadas.length;

  const tocou = await qc.consume(FAIXA);

  assert.equal(tocou, true, "consume precisa reportar que tocou");
  assert.equal(aplicados.length, 1, "consume aplica exatamente uma vez");
  assert.equal(aplicados[0].id, "b2");
  assert.equal(chamadas.length, buscasAposPrepare, "consume NAO pode refazer a busca — seria a espera de volta");
});

test("consume sem prepare devolve false e nao inventa faixa", async () => {
  const aplicados = [];
  const { search } = buscaFalsa([CANDIDATO_OK]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  const tocou = await qc.consume(FAIXA);

  assert.equal(tocou, false);
  assert.equal(aplicados.length, 0);
});

// ---------------------------------------------------------------------------
// O RESULTADO NAO PODE VAZAR ENTRE FAIXAS
// ---------------------------------------------------------------------------

test("cancel invalida o resultado preparado", async () => {
  const aplicados = [];
  const { search } = buscaFalsa([CANDIDATO_OK]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  await qc.prepare(FAIXA, []);
  assert.equal(qc.isReady(FAIXA), true);

  qc.cancel();

  assert.equal(qc.isReady(FAIXA), false, "apos cancel nao ha proxima pronta");
  const tocou = await qc.consume(FAIXA);
  assert.equal(tocou, false, "consume apos cancel nao pode tocar a faixa antiga");
});

test("prepare de OUTRA faixa nao reaproveita o resultado da anterior", async () => {
  const aplicados = [];
  const { search } = buscaFalsa([CANDIDATO_OK]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  await qc.prepare(FAIXA, []);
  const outra = { ...FAIXA, id: "c3" };

  assert.equal(qc.isReady(outra), false, "pronto para a1 nao vale para c3");
  const tocou = await qc.consume(outra);
  assert.equal(tocou, false);
});

// ---------------------------------------------------------------------------
// FILTROS QUE PROTEGEM A REGRA "SEMPRE FAIXA COMPLETA"
// ---------------------------------------------------------------------------
// A continuacao automatica nunca pode escolher uma previa: o usuario pediu
// faixa completa, e uma previa de 30 s entraria como "proxima" sem ele ver.

test("prepare recusa candidato que e previa, parcial, live ou truncado", async () => {
  const casos = [
    { ...CANDIDATO_OK, id: "p1", playbackScope: "preview" },
    { ...CANDIDATO_OK, id: "p2", playbackScope: "partial" },
    { ...CANDIDATO_OK, id: "p3", isLive: true },
    { ...CANDIDATO_OK, id: "p4", previewSeconds: 30 },
    { ...CANDIDATO_OK, id: "p5", truncatedAt: 917000 },
    { ...CANDIDATO_OK, id: "p6", unavailable: true, streamUrl: "" },
  ];
  for (const candidato of casos) {
    const { search } = buscaFalsa([candidato]);
    const qc = createQueueContinuation({ search, apply: () => {} });
    const item = await qc.prepare(FAIXA, []);
    assert.equal(item, null, `candidato ${candidato.id} deveria ser recusado`);
  }
});

test("prepare recusa artista diferente e faixa ja tocada", async () => {
  const outros = [
    { ...CANDIDATO_OK, id: "x1", creator: "Outro Artista" },
    { ...CANDIDATO_OK, id: "x2" },
  ];
  const { search } = buscaFalsa(outros);
  const qc = createQueueContinuation({ search, apply: () => {} });

  // x2 esta na lista de excluidos
  const item = await qc.prepare(FAIXA, [outros[1]]);
  assert.equal(item, null, "artista diferente e faixa excluida nao podem ser a proxima");
});

// ---------------------------------------------------------------------------
// COMPATIBILIDADE: start CONTINUA FUNCIONANDO
// ---------------------------------------------------------------------------

test("start continua sendo prepare + consume (compatibilidade)", async () => {
  const aplicados = [];
  const { search } = buscaFalsa([CANDIDATO_OK]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  const ok = await qc.start(FAIXA, []);

  assert.equal(ok, true);
  assert.equal(aplicados.length, 1);
  assert.equal(aplicados[0].id, "b2");
});

test("start sem candidato elegivel devolve false e nao toca", async () => {
  const aplicados = [];
  const { search } = buscaFalsa([{ ...CANDIDATO_OK, playbackScope: "preview" }]);
  const qc = createQueueContinuation({ search, apply: (i) => aplicados.push(i) });

  const ok = await qc.start(FAIXA, []);

  assert.equal(ok, false);
  assert.equal(aplicados.length, 0);
});

// ---------------------------------------------------------------------------
// IDEMPOTENCIA: dois prepare para a mesma faixa = uma busca so
// ---------------------------------------------------------------------------

test("prepare duas vezes para a mesma faixa reaproveita a requisicao", async () => {
  const { search, chamadas } = buscaFalsa([CANDIDATO_OK], 20);
  const qc = createQueueContinuation({ search, apply: () => {} });

  const [a, b] = await Promise.all([qc.prepare(FAIXA, []), qc.prepare(FAIXA, [])]);

  assert.equal(a?.id, "b2");
  assert.equal(b?.id, "b2");
  assert.equal(chamadas.length, 1, "duas chamadas simultaneas nao podem gerar duas buscas de rede");
});
