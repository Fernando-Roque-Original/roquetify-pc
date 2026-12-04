/**
 * language: JavaScript (ESM) — as relacionadas que vao para a fila
 * file: test/relacionadas.test.js
 *
 * ===========================================================================
 * ESCRITO ANTES DO CODIGO, e de proposito
 * ===========================================================================
 * *O operador:* ***«se a opção estiver desligada então isso automaticamente faz
 * com que músicas similares à que está sendo escutada atualmente apareçam na
 * fila»*** *— *e «similares = músicas do mesmo género musical»… mas **o app não
 * guarda género** (medido: 0 de 145 faixas).*
 *
 * *O que **existe** e' a rota `/api/music-related` — *top do artista **+ top dos
 * 3 relacionados**, ja' pronta desde antes e ate' 25/10 sem ninguem a chamar.*
 *
 * ***Este modulo e' a parte pura dessa ligacao:*** *recebe o que a rota devolveu,
 * e diz **o que acrescentar a' fila** — e **porque nao acrescentou**, quando nao
 * acrescenta.*
 *
 * *Nao toca em rede, nem em DOM, nem na fila. So' decide.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { escolherRelacionadas, MOTIVOS } from '../src/relacionadas.mjs';

const faixa = (id, nome, criador, extra = {}) => ({
  id, name: nome, creator: criador, streamUrl: `https://exemplo/${id}`, ...extra,
});

// ---------------------------------------------------------------------------
// O CAMINHO FELIZ
// ---------------------------------------------------------------------------
test('***devolve as relacionadas que nao estao na fila nem no historico***', () => {
  const r = escolherRelacionadas({
    itens: [faixa('a', 'A', 'Djonga'), faixa('b', 'B', 'Filipe Ret'), faixa('c', 'C', 'BK')],
    fila: [],
    historico: [],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['a', 'b', 'c']);
  assert.equal(r.motivo, MOTIVOS.ok);
});

test('***nao repete o que ja esta na fila***', () => {
  const r = escolherRelacionadas({
    itens: [faixa('a', 'A', 'Djonga'), faixa('b', 'B', 'Filipe Ret')],
    fila: [faixa('a', 'A', 'Djonga')],
    historico: [],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['b']);
});

test('***o que ja se ouviu vai DEPOIS do que e novo***', () => {
  // *2026-10-28 — este teste dizia «nao repete o que ja se ouviu», e foi
  // **essa regra** que deixou a fila vazia: com `limit=12` os 12 itens da rota
  // eram todos do historico. A regra passou a ser «as novas a' frente, as
  // conhecidas atras» — *repetir e' melhor do que parar.*
  const r = escolherRelacionadas({
    itens: [faixa('a', 'A', 'Djonga'), faixa('b', 'B', 'Filipe Ret')],
    fila: [],
    historico: [faixa('b', 'B', 'Filipe Ret')],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['a', 'b'], 'a nova primeiro, a conhecida depois');
  assert.equal(r.motivo, MOTIVOS.ok);
});

test("***a ordem do servidor e' respeitada***", () => {
  // *o `deezerArtistRadio` poe o mesmo artista a' frente de proposito*
  const r = escolherRelacionadas({
    itens: [faixa('z', 'Z', 'Djonga'), faixa('a', 'A', 'Outro'), faixa('m', 'M', 'Djonga')],
    fila: [],
    historico: [],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['z', 'a', 'm']);
});

// ---------------------------------------------------------------------------
// O QUE NAO ENTRA NA FILA
// ---------------------------------------------------------------------------
test('***recusa previas e parciais — a mesma regra do queue-continuation***', () => {
  const r = escolherRelacionadas({
    itens: [
      faixa('ok', 'Boa', 'X'),
      faixa('p1', 'Previa', 'X', { playbackScope: 'preview' }),
      faixa('p2', 'Parcial', 'X', { playbackScope: 'partial' }),
      faixa('p3', 'Ao vivo', 'X', { isLive: true }),
      faixa('p4', '30s', 'X', { previewSeconds: 30 }),
      faixa('p5', 'Truncada', 'X', { truncatedAt: 60 }),
      faixa('p6', 'Indisponivel', 'X', { unavailable: true }),
    ],
    fila: [],
    historico: [],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['ok']);
});

test('***recusa o que nao tem streamUrl nem nome***', () => {
  const r = escolherRelacionadas({
    itens: [
      { id: 'semUrl', name: 'Sem URL', creator: 'X' },
      { id: 'semNome', creator: 'X', streamUrl: 'https://v' },
      faixa('bom', 'Bom', 'X'),
    ],
    fila: [],
    historico: [],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['bom']);
});

test("***o limite e' respeitado, e corta pelo FIM***", () => {
  // *o servidor ja' poe o artista a' frente — *cortar pelo fim preserva isso*
  const itens = Array.from({ length: 20 }, (_, i) => faixa(`f${i}`, `F${i}`, 'X'));
  const r = escolherRelacionadas({ itens, fila: [], historico: [], limite: 12 });
  assert.equal(r.acrescentar.length, 12);
  assert.equal(r.acrescentar[0].id, 'f0');
  assert.equal(r.acrescentar[11].id, 'f11');
});

// ---------------------------------------------------------------------------
// QUANDO NAO HA' NADA A ACRESCENTAR — e o motivo, que e' o que faltava
// ---------------------------------------------------------------------------
test('***sem itens: diz que a rota nao trouxe nada***', () => {
  const r = escolherRelacionadas({ itens: [], fila: [], historico: [] });
  assert.deepEqual(r.acrescentar, []);
  assert.equal(r.motivo, MOTIVOS.semItens);
});

test('***tudo filtrado: diz que nada elegivel sobrou***', () => {
  const r = escolherRelacionadas({
    itens: [
      faixa('a', 'A', 'X', { playbackScope: 'preview' }),
      faixa('b', 'B', 'X', { isLive: true }),
    ],
    fila: [],
    historico: [],
  });
  assert.deepEqual(r.acrescentar, []);
  assert.equal(r.motivo, MOTIVOS.nadaElegivel);
});

test("***tudo ja' na fila: diz que ja estavam***", () => {
  const a = faixa('a', 'A', 'X');
  const r = escolherRelacionadas({ itens: [a], fila: [a], historico: [] });
  assert.deepEqual(r.acrescentar, []);
  assert.equal(r.motivo, MOTIVOS.jaEstavam);
});

test('***a lista vem sempre — nunca `undefined`***', () => {
  // *um `apply` que recebe `undefined` rebenta; um que recebe `[]` nao faz nada*
  for (const caso of [{}, { itens: null }, { itens: undefined, fila: null }]) {
    const r = escolherRelacionadas(caso);
    assert.ok(Array.isArray(r.acrescentar), 'acrescentar tem de ser array');
    assert.ok(typeof r.motivo === 'string' && r.motivo.length, 'o motivo tem de ser dito');
  }
});

test('***todos os motivos sao distintos e legiveis***', () => {
  const valores = Object.values(MOTIVOS);
  assert.equal(new Set(valores).size, valores.length, 'sem motivos repetidos');
  for (const v of valores) assert.ok(v.length > 0);
});

// ---------------------------------------------------------------------------
// A REGRA DO SLICE: o historico pode vir truncado
// ---------------------------------------------------------------------------
test('***um historico vazio nao bloqueia nada***', () => {
  const r = escolherRelacionadas({
    itens: [faixa('a', 'A', 'X'), faixa('b', 'B', 'X')],
    fila: [],
    historico: [],
  });
  assert.equal(r.acrescentar.length, 2);
});

test('***a fila e o historico nao se confundem***', () => {
  // *um id so' no historico nao tira da fila, e vice-versa:*
  // *`a` esta' na FILA -> nunca entra; `b` esta' no historico -> entra, mas
  // depois de `c`, que e' nova.*
  const r = escolherRelacionadas({
    itens: [faixa('a', 'A', 'X'), faixa('b', 'B', 'X'), faixa('c', 'C', 'X')],
    fila: [faixa('a', 'A', 'X')],
    historico: [faixa('b', 'B', 'X')],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['c', 'b']);
});

// ---------------------------------------------------------------------------
// 2026-10-28 — O CASO QUE A MEDICAO ENCONTROU, E QUE OS TESTES NAO TINHAM
// ---------------------------------------------------------------------------
// *MEDIDO com os dados reais:* *`limit=12` na `/api/music-related` devolveu
// **12 itens — e os 12 ja' estavam no historico**.*
//
// ***O filtro recusava-os TODOS, e a fila ficava vazia.*** *A causa:* *a rota
// devolve o **top do artista**, que e' precisamente o que ele mais ouviu.*
//
// *MEDIDO tambem:* *com `limit=50` vem o **triplo** de itens, e **10 a 21 sao
// NOVOS** — *logo pedir mais resolve.*
//
// ***Mas o caso de «nao sobrou nada novo» tem de ter resposta:*** *se a rota so'
// trouxer o que ele ja' ouviu, a fila **nao pode ficar vazia** — *e' melhor
// repetir do que parar.*

test('***quando nao ha nada novo, aceita as ja ouvidas (melhor repetir do que parar)***', () => {
  const a = faixa('a', 'A', 'X');
  const b = faixa('b', 'B', 'X');
  const r = escolherRelacionadas({
    itens: [a, b],
    fila: [],
    historico: [a, b],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['a', 'b'], 'tem de devolver as conhecidas');
  assert.equal(r.motivo, MOTIVOS.soConhecidas);
});

test('***as NOVAS vem primeiro, e as conhecidas depois***', () => {
  const velha = faixa('v', 'Velha', 'X');
  const nova = faixa('n', 'Nova', 'X');
  const r = escolherRelacionadas({
    itens: [velha, nova],
    fila: [],
    historico: [velha],
  });
  assert.deepEqual(r.acrescentar.map((x) => x.id), ['n', 'v']);
  assert.equal(r.motivo, MOTIVOS.ok);
});

test('***o que esta na FILA nunca e repetido, nem como rede***', () => {
  const a = faixa('a', 'A', 'X');
  const r = escolherRelacionadas({
    itens: [a],
    fila: [a],
    historico: [a],
  });
  assert.deepEqual(r.acrescentar, [], 'na fila ja esta — nao se repete');
  assert.equal(r.motivo, MOTIVOS.jaEstavam);
});
