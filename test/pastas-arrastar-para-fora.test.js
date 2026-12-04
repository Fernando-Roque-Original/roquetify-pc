/**
 * language: JavaScript (ESM) — arrastar para FORA e ENTRE pastas, no modelo
 * file: test/pastas-arrastar-para-fora.test.js
 *
 * ***O operador:*** » **«adicionar mecanica tanto de arrastar pra fora ou pra
 * dentro de outra pasta»**.
 *
 * *Duas funcoes novas, e duas regras que os testes guardam:*
 *
 *   `soltarNaRaiz` ....... sai de **todas** as pastas (o gesto nao tem ambiguidade)
 *   `moverEntrePastas` ... sai de todas e entra **numa** — *e diz se moveu*
 *
 * ***E as duas NAO podem apagar playlists.*** *So' mudam onde ela esta'.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  soltarNaRaiz,
  moverEntrePastas,
  playlistsNaRaiz,
  criarPastaCom,
} from '../src/folders.mjs';

const BASE = () => ({
  playlists: [
    { id: 'pl-a', nome: 'A', capa_url: 'a.jpg' },
    { id: 'pl-b', nome: 'B', capa_url: 'b.jpg' },
    { id: 'pl-c', nome: 'C', capa_url: 'c.jpg' },
  ],
  pastas: [
    { id: 'pa-1', nome: 'P1', playlists_internas: ['pl-a', 'pl-b'] },
    { id: 'pa-2', nome: 'P2', playlists_internas: ['pl-c'] },
  ],
  ordem: [{ tipo: 'pasta', id: 'pa-1' }, { tipo: 'pasta', id: 'pa-2' }],
});

// ------------------------------------------------------------ soltar na raiz
test('***arrastar para FORA: sai de TODAS as pastas***', () => {
  // *a pl-a esta' em P1 e tambem em P2*
  const estado = {
    ...BASE(),
    pastas: [
      { id: 'pa-1', nome: 'P1', playlists_internas: ['pl-a', 'pl-b'] },
      { id: 'pa-2', nome: 'P2', playlists_internas: ['pl-a'] },
    ],
  };
  const depois = soltarNaRaiz(estado, 'pl-a');
  assert.deepEqual(depois.pastas.map((p) => p.playlists_internas), [['pl-b'], []]);
  assert.ok(playlistsNaRaiz(depois).some((p) => p.id === 'pl-a'), 'tem de voltar a raiz');
});

test('***soltar na raiz NAO apaga a playlist***', () => {
  const depois = soltarNaRaiz(BASE(), 'pl-a');
  assert.equal(depois.playlists.length, 3);
  assert.deepEqual(depois.playlists.map((p) => p.id), ['pl-a', 'pl-b', 'pl-c']);
});

test('***soltar na raiz poe-na NO FIM da fila, uma vez apenas***', () => {
  const depois = soltarNaRaiz(BASE(), 'pl-a');
  const naFila = depois.ordem.filter((i) => i.id === 'pl-a');
  assert.equal(naFila.length, 1);
  assert.deepEqual(depois.ordem[depois.ordem.length - 1], { tipo: 'playlist', id: 'pl-a' });
});

test('***soltar na raiz duas vezes nao duplica***', () => {
  const uma = soltarNaRaiz(BASE(), 'pl-a');
  const duas = soltarNaRaiz(uma, 'pl-a');
  assert.equal(duas.ordem.filter((i) => i.id === 'pl-a').length, 1);
});

test('***soltar na raiz com id invalido nao muda nada***', () => {
  const e = BASE();
  assert.equal(soltarNaRaiz(e, ''), e);
  assert.equal(soltarNaRaiz(e, null), e);
});

// ------------------------------------------------------- mover entre pastas
test('***mover entre pastas: sai de todas e entra numa***', () => {
  const { estado, movida } = moverEntrePastas(BASE(), 'pl-a', 'pa-2');
  assert.equal(movida, true);
  assert.deepEqual(estado.pastas.find((p) => p.id === 'pa-1').playlists_internas, ['pl-b']);
  assert.deepEqual(estado.pastas.find((p) => p.id === 'pa-2').playlists_internas, ['pl-c', 'pl-a']);
});

test("***mover de duas pastas para uma deixa-a so nessa***", () => {
  const estado = {
    ...BASE(),
    pastas: [
      { id: 'pa-1', nome: 'P1', playlists_internas: ['pl-a'] },
      { id: 'pa-2', nome: 'P2', playlists_internas: ['pl-a'] },
      { id: 'pa-3', nome: 'P3', playlists_internas: [] },
    ],
    ordem: [],
  };
  const r = moverEntrePastas(estado, 'pl-a', 'pa-3');
  assert.equal(r.movida, true);
  const onde = r.estado.pastas.filter((p) => p.playlists_internas.includes('pl-a')).map((p) => p.id);
  assert.deepEqual(onde, ['pa-3'], 'depois de mover, so numa');
});

test("***mover para onde ela ja esta nao faz nada, e diz que nao***", () => {
  const estado = {
    pastas: [{ id: 'pa-1', nome: 'P1', playlists_internas: ['pl-a'] }],
    playlists: [{ id: 'pl-a', nome: 'A' }],
    ordem: [],
  };
  const r = moverEntrePastas(estado, 'pl-a', 'pa-1');
  assert.equal(r.movida, false);
  assert.equal(r.estado, estado);
});

test('***mover entre pastas tira-a da fila***', () => {
  const comFila = { ...BASE(), ordem: [...BASE().ordem, { tipo: 'playlist', id: 'pl-a' }] };
  const { estado } = moverEntrePastas(comFila, 'pl-a', 'pa-2');
  assert.equal(estado.ordem.some((i) => i.id === 'pl-a'), false);
});

test('***mover entre pastas nao apaga playlists***', () => {
  const { estado } = moverEntrePastas(BASE(), 'pl-c', 'pa-1');
  assert.equal(estado.playlists.length, 3);
});

test('***mover para uma pasta que nao existe: nao faz nada***', () => {
  const e = BASE();
  const r = moverEntrePastas(e, 'pl-a', 'pa-nao-existe');
  assert.equal(r.movida, false);
  assert.equal(r.estado, e);
});

test('***o `moverEntrePastas` e o `criarPastaCom` convivem***', () => {
  const comNova = criarPastaCom(BASE(), 'Nova', []);
  const novaId = comNova.pastas[comNova.pastas.length - 1].id;
  const { estado, movida } = moverEntrePastas(comNova, 'pl-b', novaId);
  assert.equal(movida, true);
  assert.deepEqual(estado.pastas.find((p) => p.id === novaId).playlists_internas, ['pl-b']);
});
