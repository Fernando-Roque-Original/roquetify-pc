/**
 * A PROVA DO BYTE ÚNICO — o defeito que ela devia achar, travado.
 *
 * ===========================================================================
 * O QUE ELA MEDE
 * ===========================================================================
 * ***"Uma URL que existe não é uma URL que serve."***
 *
 * O `Convx` escreveu o comentário inteiro, e ele é a razão desta função:
 *
 *     "A stream URL can be handed back and still 403 immediately — that is
 *      what a rejected fingerprint usually looks like, and it is INVISIBLE
 *      UNLESS THE URL IS ACTUALLY FETCHED."
 *
 * ===========================================================================
 * A PROVA NEGATIVA DESTE TESTE
 * ===========================================================================
 * **O teste tem de ser capaz de FALHAR.** *Por isso cada caso monta um `fetch`
 * falso que devolve o que o caso precisa* — *e o primeiro teste confirma que o
 * `PLAYABLE` só sai quando o byte realmente vem.*
 *
 * **Se eu trocasse `provarQueAServe` por `() => "playable"`, estes testes
 * cairiam.** *É isso que torna a prova uma prova.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import {
  ESTADOS_DE_STREAM,
  TIMEOUT_DA_PROVA_MS,
  provarQueAServe,
  classificarFalhaDaCascata,
} from "../src/estado-de-stream.mjs";

const URL_BOA = "https://rr3---sn-x.googlevideo.com/videoplayback?sig=abc";

/** Um `fetch` que devolve sempre a mesma resposta. */
const responde = (status) => async () => ({ ok: status >= 200 && status < 300, status });

/** Um `fetch` que estoura com um erro de um tipo dado. */
const estoura = (nome) => async () => { const e = new Error("boom"); e.name = nome; throw e; };

// ============================================================================
// OS SEIS ESTADOS
// ============================================================================

test("STREAM: 206 com o byte = PLAYABLE", async () => {
  const r = await provarQueAServe(URL_BOA, { fetchImpl: responde(206) });
  assert.equal(r.estado, ESTADOS_DE_STREAM.PLAYABLE);
  assert.equal(r.resposta, 206);
});

test("STREAM: 200 (sem Range respeitado) tambem serve", async () => {
  // Alguns hosts ignoram o `Range` e devolvem 200 com o arquivo inteiro.
  // **Isso NAO e uma URL morta** — e uma URL que serve mais do que foi pedido.
  const r = await provarQueAServe(URL_BOA, { fetchImpl: responde(200) });
  assert.equal(r.estado, ESTADOS_DE_STREAM.PLAYABLE);
});

test("STREAM: 403 = DEAD_URL — O DEFEITO, e este e o teste que importa", async () => {
  // **O caso do "declara e nega":** o IOS e o ANDROID declaram os 3.350.747
  // bytes e devolvem 403. Quem confia no `contentLength` conclui que a faixa e
  // completa, e so descobre o 403 ao tocar.
  const r = await provarQueAServe(URL_BOA, { fetchImpl: responde(403) });
  assert.equal(r.estado, ESTADOS_DE_STREAM.DEAD_URL);
  assert.equal(r.resposta, 403);
});

test("STREAM: 404 tambem e DEAD_URL", async () => {
  const r = await provarQueAServe(URL_BOA, { fetchImpl: responde(404) });
  assert.equal(r.estado, ESTADOS_DE_STREAM.DEAD_URL);
});

test("STREAM: 401/402/451 = REFUSED, e NAO dead-url", async () => {
  // **A distincao tem conserto diferente:** `dead-url` pede outro cliente;
  // `refused` pede outra rede, regiao ou conta. Trocar os dois faria o app
  // tentar um cliente novo para um problema que nao e de cliente.
  for (const status of [401, 402, 451]) {
    const r = await provarQueAServe(URL_BOA, { fetchImpl: responde(status) });
    assert.equal(r.estado, ESTADOS_DE_STREAM.REFUSED, `HTTP ${status}`);
  }
});

test("STREAM: 500 = ERROR — o servidor falhou, e nao a URL", async () => {
  const r = await provarQueAServe(URL_BOA, { fetchImpl: responde(500) });
  assert.equal(r.estado, ESTADOS_DE_STREAM.ERROR);
});

// ============================================================================
// O QUE NAO PODE SER CONFUNDIDO
// ============================================================================

test("STREAM: TIMEOUT e SKIPPED, e NAO dead-url", async () => {
  // **Uma rede lenta faria o app recusar faixa boa.** Se o timeout virasse
  // `dead-url`, este teste cai — e e ele que protege o usuario com internet ruim.
  const r = await provarQueAServe(URL_BOA, { fetchImpl: estoura("TimeoutError") });
  assert.equal(r.estado, ESTADOS_DE_STREAM.SKIPPED);
});

test("STREAM: abortar e SKIPPED tambem", async () => {
  const r = await provarQueAServe(URL_BOA, { fetchImpl: estoura("AbortError") });
  assert.equal(r.estado, ESTADOS_DE_STREAM.SKIPPED);
});

test("STREAM: sem `fetch` e SKIPPED, e NAO dead-url", async () => {
  // Sem instrumento eu NAO AFIRMO que a URL morreu.
  const r = await provarQueAServe(URL_BOA, { fetchImpl: undefined });
  assert.equal(r.estado, ESTADOS_DE_STREAM.SKIPPED);
});

test("STREAM: url vazia ou ausente e NO_FORMAT", async () => {
  for (const v of ["", "   ", null, undefined, 42]) {
    const r = await provarQueAServe(v, { fetchImpl: responde(206) });
    assert.equal(r.estado, ESTADOS_DE_STREAM.NO_FORMAT, String(v));
  }
});

// ============================================================================
// O CUSTO — e ele e o ponto
// ============================================================================

test("STREAM: pede UM byte, e nao o arquivo", async () => {
  // *"Range-limited to one byte so this costs nothing."*
  let visto = null;
  const espiar = async (_url, opcoes) => { visto = opcoes; return { ok: true, status: 206 }; };
  await provarQueAServe(URL_BOA, { fetchImpl: espiar });
  assert.equal(visto.method, "GET");
  assert.equal(visto.headers.Range, "bytes=0-0");
  assert.ok(visto.signal, "tem de ter timeout: sem ele a prova pode pendurar");
});

test("STREAM: o timeout e curto de proposito", () => {
  // **A prova NAO pode atrasar a reproducao.** Um timeout generoso faria o app
  // esperar segundos por uma checagem que e so um aviso.
  assert.ok(TIMEOUT_DA_PROVA_MS <= 5000, `o timeout e ${TIMEOUT_DA_PROVA_MS} ms`);
});

// ============================================================================
// A TERCEIRA PROVA — a cascata inteira falhou. E agora?
// ============================================================================

test("STREAM: todos RECUSADOS = problema COMPARTILHADO", async () => {
  // *"None worked. That points at something shared — network, region or account
  // — rather than at any one client being stale."*
  const provas = [
    { estado: ESTADOS_DE_STREAM.REFUSED },
    { estado: ESTADOS_DE_STREAM.REFUSED },
    { estado: ESTADOS_DE_STREAM.REFUSED },
  ];
  const r = classificarFalhaDaCascata(provas);
  assert.equal(r.causa, "compartilhada");
});

test("STREAM: todos DEAD_URL = tambem COMPARTILHADO", async () => {
  // **Todos deram URL e nenhuma serve.** *Isso nao e um cliente velho: e o
  // mundo bloqueando de fora.*
  const provas = [
    { estado: ESTADOS_DE_STREAM.DEAD_URL },
    { estado: ESTADOS_DE_STREAM.DEAD_URL },
  ];
  assert.equal(classificarFalhaDaCascata(provas).causa, "compartilhada");
});

test("STREAM: respostas DIFERENTES = um CLIENTE envelheceu", async () => {
  // **Aqui o conserto e trocar o cliente** — e e o unico caso em que e.
  const provas = [
    { estado: ESTADOS_DE_STREAM.PLAYABLE },
    { estado: ESTADOS_DE_STREAM.DEAD_URL },
    { estado: ESTADOS_DE_STREAM.REFUSED },
  ];
  assert.equal(classificarFalhaDaCascata(provas).causa, "cliente");
});

test("STREAM: sem prova nenhuma = desconhecida, e nao um palpite", () => {
  assert.equal(classificarFalhaDaCascata([]).causa, "desconhecida");
  assert.equal(classificarFalhaDaCascata().causa, "desconhecida");
});
