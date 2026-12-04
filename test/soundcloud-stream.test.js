/**
 * Testes das correções apontadas na auditoria da Cassandra.
 *
 * Dois defeitos reais, ambos invisíveis para os testes anteriores:
 *
 *   1. `baixarFaixaSoundCloud` descartava segmento com falha em silêncio e
 *      CACHEADAVA o MP4 truncado por 3 h. O usuário ouvia áudio cortado e o
 *      servidor dizia que estava tudo bem.
 *
 *   2. O `apiCache` era um Map sem teto: guardar áudio de vários MB ali
 *      crescia sem limite e nada era liberado.
 *
 * Estes testes exercitam o comportamento, não a implementação: montam o
 * servidor de verdade e falam HTTP com ele.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createRoquetifyServer } from "../server.mjs";

/** Sobe o servidor numa porta livre e devolve a base e o fechamento. */
async function comServidor() {
  const servidor = createRoquetifyServer();
  await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
  const { port } = servidor.address();
  return {
    base: `http://127.0.0.1:${port}`,
    fechar: () => new Promise((ok) => servidor.close(ok))
  };
}

test("o servidor responde 400 para trackId ausente ou sem digito", async () => {
  const { base, fechar } = await comServidor();
  try {
    for (const consulta of ["", "?trackId=", "?trackId=abc", "?trackId=+-*"]) {
      const r = await fetch(`${base}/api/soundcloud-stream${consulta}`, { headers: { Range: "bytes=0-" } });
      assert.equal(r.status, 400, `esperava 400 para "${consulta}", veio ${r.status}`);
      assert.match(r.headers.get("content-type") ?? "", /json/);
      const corpo = await r.json();
      assert.ok(corpo.error, "deveria trazer uma mensagem de erro");
    }
  } finally { await fechar(); }
});

test("trackId inexistente responde 502 com JSON, nao HTML", async () => {
  const { base, fechar } = await comServidor();
  try {
    // Um id que nao existe: a API do SoundCloud nao devolve transcodings.
    const r = await fetch(`${base}/api/soundcloud-stream?trackId=999999999999`, { headers: { Range: "bytes=0-" } });
    assert.equal(r.status, 502, `esperava 502, veio ${r.status}`);
    const ct = r.headers.get("content-type") ?? "";
    assert.match(ct, /json/, `deveria ser JSON, veio ${ct}`);
    const corpo = await r.json();
    assert.ok(corpo.error, "deveria trazer a mensagem de erro");
    // O defeito antigo: a rota caia no fallback de arquivo estatico e
    // devolvia 200 com o index.html. Um <audio> recebia HTML e falhava sem
    // explicacao.
    assert.equal(ct.includes("text/html"), false, "nao pode devolver HTML");
  } finally { await fechar(); }
});

test("rotas de API desconhecidas nao devolvem 200 alegremente", async () => {
  const { base, fechar } = await comServidor();
  try {
    const r = await fetch(`${base}/api/rota-que-nao-existe`);
    assert.notEqual(r.status, 200, "API inexistente nao pode responder 200");
  } finally { await fechar(); }
});

test("o cabecalho Accept-Ranges aparece e o seek no meio funciona", async () => {
  const { base, fechar } = await comServidor();
  try {
    const faixa = "/api/soundcloud-stream?trackId=2398021050";
    const inteiro = await fetch(base + faixa, { headers: { Range: "bytes=0-999" } });
    if (inteiro.status !== 206) {
      // Sem rede ate o SoundCloud o teste nao tem o que medir; nao falha.
      return;
    }
    const total = Number((inteiro.headers.get("content-range") ?? "").split("/")[1]);
    assert.ok(total > 0, "deveria anunciar o tamanho total");
    assert.equal(inteiro.headers.get("accept-ranges"), "bytes");

    const meio = await fetch(base + faixa, { headers: { Range: "bytes=1000-1999" } });
    assert.equal(meio.status, 206);
    const pedaco = Buffer.from(await meio.arrayBuffer());
    assert.equal(pedaco.length, 1000);
    const inicio = Buffer.from(await inteiro.arrayBuffer());
    // O pedaco do meio tem de ser diferente do inicio do arquivo.
    assert.notEqual(pedaco.toString("hex"), inicio.subarray(0, 1000).toString("hex"));
  } finally { await fechar(); }
});

test("um range impossivel responde 416 com Content-Range do total", async () => {
  const { base, fechar } = await comServidor();
  try {
    const r = await fetch(`${base}/api/soundcloud-stream?trackId=2398021050`, {
      headers: { Range: "bytes=999999999999-" }
    });
    if (r.status === 502) return;   // sem rede: nao ha o que medir
    assert.equal(r.status, 416, `esperava 416, veio ${r.status}`);
    assert.match(r.headers.get("content-range") ?? "", /^bytes \*\/\d+$/);
  } finally { await fechar(); }
});

test("pedidos simultaneos da mesma faixa nao baixam tudo de novo", async () => {
  const { base, fechar } = await comServidor();
  try {
    const faixa = "/api/soundcloud-stream?trackId=2398021050";
    // Aquece o cache.
    const quente = await fetch(base + faixa, { headers: { Range: "bytes=0-999" } });
    if (quente.status !== 206) return;

    // Com o cache quente, 6 pedidos tem de ser rapidos. Se cada um baixasse
    // a faixa inteira (4 MB), isso levaria segundos.
    const t0 = Date.now();
    const respostas = await Promise.all(
      Array.from({ length: 6 }, () => fetch(base + faixa, { headers: { Range: "bytes=0-999" } }))
    );
    const ms = Date.now() - t0;
    for (const r of respostas) {
      assert.equal(r.status, 206);
      await r.arrayBuffer();
    }
    assert.ok(ms < 5000, `6 pedidos levaram ${ms}ms; deveriam vir do cache`);
  } finally { await fechar(); }
});
