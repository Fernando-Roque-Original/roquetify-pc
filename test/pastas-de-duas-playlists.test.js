/**
 * language: JavaScript (ESM) — a pasta que nasce de uma playlist sobre outra
 * file: test/pastas-de-duas-playlists.test.js
 *
 * ***O operador:*** » **«automaticamente ao por uma playlist em cima de outra ja
 * criar a pasta»**.
 *
 * *E' o gesto do Discord.* *Estes testes guardam as tres coisas que ele pode
 * fazer mal:*
 *
 *   1. **nao criar** quando as duas ja' estao juntas
 *   2. **perder** a posicao — *a pasta nasce no indice da PRIMEIRA*
 *   3. **nao apagar** nenhuma playlist
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { criarPastaComDuas, itensDoDock, playlistsNaRaiz } from '../src/folders.mjs';

const BASE = () => ({
  playlists: [
    { id: 'pl-a', nome: 'Piratas', capa_url: 'a.jpg' },
    { id: 'pl-b', nome: 'Minha playlist', capa_url: 'b.jpg' },
    { id: 'pl-c', nome: 'Solto', capa_url: 'c.jpg' },
  ],
  pastas: [],
  ordem: [
    { tipo: 'playlist', id: 'pl-a' },
    { tipo: 'playlist', id: 'pl-b' },
    { tipo: 'playlist', id: 'pl-c' },
  ],
});

test('***a pasta nasce com as DUAS playlists***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-a', 'pl-b');
  assert.ok(r.idPasta, 'tinha de criar');
  assert.equal(r.estado.pastas.length, 1);
  assert.deepEqual(r.estado.pastas[0].playlists_internas, ['pl-a', 'pl-b']);
});

test('***nenhuma playlist se perde***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-a', 'pl-b');
  assert.equal(r.estado.playlists.length, 3);
  assert.equal(r.estado.playlists, BASE().playlists.constructor ? r.estado.playlists : null);
  assert.deepEqual(r.estado.playlists.map((p) => p.id), ['pl-a', 'pl-b', 'pl-c']);
});

test('***a pasta fica no lugar da PRIMEIRA das duas***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-b', 'pl-c');
  const itens = itensDoDock(r.estado);
  assert.equal(itens[0].tipo, 'playlist');
  assert.equal(itens[0].playlist.id, 'pl-a', 'a 1.a nao se mexeu');
  assert.equal(itens[1].tipo, 'pasta', 'a pasta ficou em 1 — onde estava a pl-b');
  assert.deepEqual(itens[1].playlists.map((p) => p.id), ['pl-b', 'pl-c']);
  assert.equal(itens.length, 2);
});

test('***o nome nasce das duas***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-a', 'pl-b');
  assert.equal(r.estado.pastas[0].nome, 'Piratas e Minha playlist');
});

test('***nome longo encurta, mas continua verdadeiro***', () => {
  const est = BASE();
  est.playlists[0].nome = 'Uma playlist com um nome absurdamente comprido que nao cabe';
  const r = criarPastaComDuas(est, 'pl-a', 'pl-b');
  const nome = r.estado.pastas[0].nome;
  assert.ok(nome.length <= 44, `o nome tem ${nome.length} caracteres`);
  assert.match(nome, / e mais 1$/);
});

test('***duas que ja estao juntas: NAO cria outra pasta***', () => {
  const r1 = criarPastaComDuas(BASE(), 'pl-a', 'pl-b');
  const r2 = criarPastaComDuas(r1.estado, 'pl-a', 'pl-b');
  assert.equal(r2.idPasta, null);
  assert.match(r2.motivo, /já estão na pasta/);
  assert.equal(r2.estado.pastas.length, 1, 'nao pode duplicar a pasta');
});

test('***a mesma playlist duas vezes: nao faz nada***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-a', 'pl-a');
  assert.equal(r.idPasta, null);
  assert.deepEqual(r.estado.pastas, []);
});

test('***playlist que nao existe: nao faz nada***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-a', 'pl-nao-existe');
  assert.equal(r.idPasta, null);
  assert.deepEqual(r.estado.pastas, []);
});

test('***depois de juntar, as duas saem da raiz***', () => {
  const r = criarPastaComDuas(BASE(), 'pl-a', 'pl-b');
  assert.deepEqual(playlistsNaRaiz(r.estado).map((p) => p.id), ['pl-c']);
});
