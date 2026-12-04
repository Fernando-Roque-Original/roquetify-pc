/**
 * language: JavaScript (ESM) — o modelo das pastas, com as tres regras do operador
 * file: test/folders.test.js
 *
 * ***As regras, ditas por ele:***
 *
 *   1. «uma playlist pode estar em duas pastas SIM, porem deve ter a
 *      confirmacao caso tente colocar ela na mesma pasta»
 *   2. «sem ordem para aparecer na sidebar obrigatoriamente somente abaixo de
 *      musicas curtidas que e' fixa no topo da sidebar»
 *   3. «adicionar uma animacao de "fila" caso eu queira subir uma playlist ou
 *      uma pasta pra cima, so' arrastar»
 *
 * *Nao ha' DOM nenhum aqui. So' o modelo.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizarOrdem,
  itensDoDock,
  pastasOndeEsta,
  podeEntrarNaPasta,
  moverParaPasta,
  tirarDaPasta,
  criarPastaCom,
  renomearPasta,
  apagarPasta,
  moverNaFilaDasPastas,
  playlistsNaRaiz,
  capasDaPasta,
} from '../src/folders.mjs';

/** **O estado de partida** — *as tres playlists do print do operador.* */
const BASE = () => ({
  playlists: [
    { id: 'pl-a', nome: 'Piratas Ninjas e Saiyadins Gangsters', capa_url: 'a.jpg' },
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

// ---------------------------------------------------------------------------
// A ORDEM
// ---------------------------------------------------------------------------

test('***a ordem e o que se ve, na ordem***', () => {
  const itens = itensDoDock(BASE());
  assert.deepEqual(itens.map((i) => i.playlist.nome), [
    'Piratas Ninjas e Saiyadins Gangsters',
    'Minha playlist',
    'Solto',
  ]);
});

test('***normalizar tira ids que ja nao existem, e poe no fim as playlists orfas***', () => {
  const estragado = {
    playlists: BASE().playlists,
    pastas: [],
    ordem: [
      { tipo: 'playlist', id: 'pl-a' },
      { tipo: 'playlist', id: 'pl-nao-existe' },   // *playlist apagada*
      { tipo: 'pasta', id: 'pa-nao-existe' },      // *pasta apagada*
    ],
  };
  const itens = itensDoDock(estragado);
  assert.deepEqual(itens.map((i) => i.playlist.id), ['pl-a', 'pl-b', 'pl-c']);
});

test('***um id repetido na ordem fica UMA vez so***', () => {
  const repetido = {
    ...BASE(),
    ordem: [
      { tipo: 'playlist', id: 'pl-a' },
      { tipo: 'playlist', id: 'pl-a' },
      { tipo: 'playlist', id: 'pl-b' },
    ],
  };
  const itens = itensDoDock(repetido);
  assert.equal(itens.filter((i) => i.playlist?.id === 'pl-a').length, 1);
});

// ---------------------------------------------------------------------------
// REGRA 1 — pode estar em DUAS pastas, nao duas vezes na MESMA
// ---------------------------------------------------------------------------

test('***a playlist PODE entrar numa 2.a pasta — *e a 1.a nao a perde***', () => {
  let e = criarPastaCom(BASE(), 'Djonga', ['pl-a']);
  const idA = e.pastas[0].id;
  e = criarPastaCom(e, 'Sessões', ['pl-b']);
  const idB = e.pastas[1].id;

  // *pl-a ja' esta' em A; entra em B*
  const pode = podeEntrarNaPasta(e, 'pl-a', idB);
  assert.equal(pode.pode, true, 'uma playlist PODE estar em duas pastas');

  const depois = moverParaPasta(e, 'pl-a', idB);
  assert.deepEqual(pastasOndeEsta(depois, 'pl-a').map((p) => p.nome).sort(), ['Djonga', 'Sessões']);
  assert.equal(depois.pastas.find((p) => p.id === idA).playlists_internas.length, 1);
});

test('***na MESMA pasta, NAO — e a confirmacao diz por que^***', () => {
  const e = criarPastaCom(BASE(), 'Djonga', ['pl-a']);
  const idA = e.pastas[0].id;

  const pode = podeEntrarNaPasta(e, 'pl-a', idA);
  assert.equal(pode.pode, false);
  assert.match(pode.motivo, /já está na pasta «Djonga»/);
  assert.equal(pode.jaEstaEm, idA);

  // *e o mover nao faz nada*
  const depois = moverParaPasta(e, 'pl-a', idA);
  assert.equal(depois.pastas[0].playlists_internas.length, 1, 'nao pode entrar duas vezes');
});

test("***a raiz e' so' o que NAO esta' em pasta nenhuma***", () => {
  const e = criarPastaCom(BASE(), 'Djonga', ['pl-a']);
  // *pl-a esta' na pasta: sai da raiz; as outras duas ficam*
  const raiz = playlistsNaRaiz(e);
  assert.deepEqual(raiz.map((p) => p.id), ['pl-b', 'pl-c']);
});

test('***tirar da pasta devolve a playlist a fila, no fim***', () => {
  let e = criarPastaCom(BASE(), 'Djonga', ['pl-a']);
  const idA = e.pastas[0].id;
  e = tirarDaPasta(e, 'pl-a', idA);
  assert.deepEqual(playlistsNaRaiz(e).map((p) => p.id), ['pl-b', 'pl-c', 'pl-a']);
});

test("***tirar de UMA pasta nao a devolve a fila, se ainda esta' noutra***", () => {
  let e = criarPastaCom(BASE(), 'Djonga', ['pl-a']);
  const idA = e.pastas[0].id;
  e = criarPastaCom({ ...e, ordem: [...e.ordem, { tipo: 'playlist', id: 'pl-a' }] }, 'Sessões', ['pl-a']);
  const idB = e.pastas[1].id;

  e = tirarDaPasta(e, 'pl-a', idA);
  assert.equal(playlistsNaRaiz(e).some((p) => p.id === 'pl-a'), false, 'ainda esta na outra pasta');
});

// ---------------------------------------------------------------------------
// A PASTA OCUPA O LUGAR DA PLAYLIST — o modelo do Discord
// ---------------------------------------------------------------------------

test('***a pasta nasce NO LUGAR da primeira playlist que leva***', () => {
  const e = criarPastaCom(BASE(), 'Djonga', ['pl-b']);
  const itens = itensDoDock(e);
  assert.equal(itens[0].tipo, 'playlist');
  assert.equal(itens[0].playlist.id, 'pl-a', 'a 1.a playlist nao se mexeu');
  assert.equal(itens[1].tipo, 'pasta', 'a pasta ficou no LUGAR de pl-b');
  assert.equal(itens[2].playlist.id, 'pl-c', 'a 3.a desceu so um lugar');
});

test('***agrupar duas: a pasta fica no indice da PRIMEIRA***', () => {
  const e = criarPastaCom(BASE(), 'Djonga', ['pl-a', 'pl-c']);
  const itens = itensDoDock(e);
  assert.equal(itens[0].tipo, 'pasta');
  assert.deepEqual(itens[0].playlists.map((p) => p.id), ['pl-a', 'pl-c']);
  assert.deepEqual(itens.slice(1).map((i) => i.playlist.id), ['pl-b']);
});

test('***pasta vazia nasce no FIM***', () => {
  const e = criarPastaCom(BASE(), 'Vazia', []);
  const itens = itensDoDock(e);
  assert.equal(itens[itens.length - 1].tipo, 'pasta');
  assert.equal(itens[itens.length - 1].pasta.nome, 'Vazia');
});

// ---------------------------------------------------------------------------
// REGRA 2 — «Musicas curtidas» e' fixa, e nao esta' na fila
// ---------------------------------------------------------------------------

test("***«Musicas curtidas» NAO esta' na fila — *logo nada a passa***", () => {
  const itens = itensDoDock(BASE());
  assert.equal(itens.some((i) => i.playlist?.id === 'curtidas'), false);

  // *e e' impossivel pôr um item acima dela: a fila nao a contem*
  const e = moverNaFilaDasPastas(BASE(), 2, 0);           // *a ultima para o topo da FILA*
  const primeiro = itensDoDock(e)[0];
  assert.equal(primeiro.playlist.id, 'pl-c', 'o topo da fila e ainda uma playlist');
});

test('***a capa do mosaico vem das playlists internas***', () => {
  const e = criarPastaCom(BASE(), 'Djonga', ['pl-a', 'pl-b']);
  assert.deepEqual(capasDaPasta(e, e.pastas[0]), ['a.jpg', 'b.jpg']);
});

// ---------------------------------------------------------------------------
// APAGAR — ejeta, nao apaga
// ---------------------------------------------------------------------------

test('***apagar a pasta NAO apaga playlists — e elas voltam NO LUGAR dela***', () => {
  const comPasta = criarPastaCom(BASE(), 'Djonga', ['pl-b']);
  const idPasta = comPasta.pastas[0].id;

  const depois = apagarPasta(comPasta, idPasta);

  // *nenhuma playlist perdida, e o array e' o mesmo*
  assert.equal(depois.playlists.length, 3);
  assert.equal(depois.playlists, comPasta.playlists);

  // *a pasta saiu, e pl-b voltou ao LUGAR da pasta (indice 1)*
  const itens = itensDoDock(depois);
  assert.deepEqual(itens.map((i) => i.playlist.id), ['pl-a', 'pl-b', 'pl-c']);
});

test("***apagar uma pasta que so' tinha uma de duas: a que fica noutra NAO volta***", () => {
  let e = criarPastaCom(BASE(), 'A', ['pl-a']);
  const idA = e.pastas[0].id;
  e = criarPastaCom({ ...e, ordem: [...e.ordem, { tipo: 'playlist', id: 'pl-a' }] }, 'B', ['pl-a']);

  const depois = apagarPasta(e, idA);
  assert.equal(playlistsNaRaiz(depois).some((p) => p.id === 'pl-a'), false, 'ainda esta em B');
  assert.equal(depois.pastas.length, 1);
});

// ---------------------------------------------------------------------------
// REGRA 3 — a fila (o arrastar)
// ---------------------------------------------------------------------------

test('***mover na fila: subir uma playlist***', () => {
  const e = moverNaFilaDasPastas(BASE(), 2, 0);
  assert.deepEqual(itensDoDock(e).map((i) => i.playlist.id), ['pl-c', 'pl-a', 'pl-b']);
});

test('***mover na fila: uma PASTA tambem se arrasta, como qualquer item***', () => {
  let e = criarPastaCom(BASE(), 'Djonga', ['pl-c']);   // *a pasta fica no fim*
  e = moverNaFilaDasPastas(e, e.ordem.length - 1, 0);           // *sobe ao topo*
  const itens = itensDoDock(e);
  assert.equal(itens[0].tipo, 'pasta');
  assert.equal(itens[0].pasta.nome, 'Djonga');
});

test('***mover com indices invalidos nao muda nada***', () => {
  const e = BASE();
  assert.equal(moverNaFilaDasPastas(e, 0, 99), e);
  assert.equal(moverNaFilaDasPastas(e, -1, 0), e);
  assert.equal(moverNaFilaDasPastas(e, 1, 1), e);
});

// ---------------------------------------------------------------------------
// RENOMEAR
// ---------------------------------------------------------------------------

test('***renomear: nome vazio nao passa***', () => {
  const e = criarPastaCom(BASE(), 'Djonga', []);
  const id = e.pastas[0].id;
  assert.equal(renomearPasta(e, id, '   ').pastas[0].nome, 'Djonga');
  assert.equal(renomearPasta(e, id, 'Outro').pastas[0].nome, 'Outro');
});
