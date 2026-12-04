// language: JavaScript
//
// FUNDIR PLAYLISTS — o `collectionmerge` do Jockie
// ---------------------------------------------------------------------------
// O Jockie declara:
//
//   `collectionmerge, playlist merge, playlistmerge`
//     "Merge two of your collections together, the first collection provided
//      will be the collection to merge in to another one. Merging a collection
//      will delete the first collection and add all the tracks at..."
//
// A frase dele para no meio. Este teste trava as QUATRO respostas que o modulo
// escolheu para o que ele nao diz — e cada resposta segue uma regra que o
// projeto JA tinha.
//
// ---------------------------------------------------------------------------
// AS QUATRO REGRAS
// ---------------------------------------------------------------------------
// 1. faixa repetida nos dois lados -> fica UMA  (regra do `adicionarFaixa`)
// 2. a ordem final              -> destas primeiro, novas ao fim
// 3. ocorrencias dentro da mesma origem -> PRESERVADAS (regra do import)
// 4. o nome que fica            -> o do destino; a origem some
//
// ---------------------------------------------------------------------------
// O QUE ESTE MODULO NAO FAZ
// ---------------------------------------------------------------------------
// Nao apaga nada. Devolve a lista nova e diz QUAL id saiu. Apagar e
// irreversivel — a decisao e de quem chama, com aviso e desfazer se quiser.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  fundirPlaylists,
  fundirVarias,
  ID_DAS_CURTIDAS,
  NOME_DAS_CURTIDAS,
} from '../src/playlists.mjs';

function faixa(id, entryId) {
  return { id, entryId: entryId ?? `occ:${id}`, name: id, creator: 'X' };
}

function pl(id, nome, faixas) {
  return { id, nome, faixas, criadaEm: '2026-10-20T00:00:00.000Z' };
}

const DESTINO = pl('p-dest', 'Rock', [faixa('a'), faixa('b')]);
const ORIGEM = pl('p-orig', 'Metal', [faixa('c'), faixa('d')]);

// =========================================================================
// O CAMINHO FELIZ
// =========================================================================

test('fundir concatena as faixas da origem no fim do destino', () => {
  const r = fundirPlaylists([DESTINO, ORIGEM], 'p-dest', 'p-orig');
  assert.equal(r.fundiu, true);
  assert.deepEqual(r.playlists.map((p) => p.id), ['p-dest'],
    'a origem SAI da lista — e o que o Jockie declara');
  assert.equal(r.removida, 'p-orig', 'e o modulo DIZ qual saiu, para o chamador decidir');
  assert.deepEqual(
    r.playlists[0].faixas.map((f) => f.id),
    ['a', 'b', 'c', 'd'],
    'primeiro as do destino, depois as novas — a ordem de "adicionar"',
  );
  assert.equal(r.absorvidas, 2);
  assert.equal(r.repetidas, 0);
});

test('o nome que fica e o do DESTINO', () => {
  const r = fundirPlaylists([DESTINO, ORIGEM], 'p-dest', 'p-orig');
  assert.equal(r.playlists[0].nome, 'Rock',
    'o destino e a playlist que o usuario escolheu manter');
});

test('fundir NAO muta as listas de entrada', () => {
  const lista = [DESTINO, ORIGEM];
  const antesDest = DESTINO.faixas.length;
  const antesOrig = ORIGEM.faixas.length;
  fundirPlaylists(lista, 'p-dest', 'p-orig');
  assert.equal(lista.length, 2, 'a lista de entrada continua com as duas');
  assert.equal(DESTINO.faixas.length, antesDest, 'o destino nao foi mexido');
  assert.equal(ORIGEM.faixas.length, antesOrig, 'a origem nao foi mexida');
});

// =========================================================================
// A REGRA 1 — DUPLICATA NAO ENTRA
// =========================================================================

test('faixa que existe nos dois lados fica UMA vez', () => {
  // A regra do `adicionarFaixa` diz: "DUPLICATA NAO ENTRA. Adicionar a mesma
  // faixa duas vezes e um clique acidental, nao uma intencao."
  // Fundir nao e excecao a ela.
  const A = pl('p-a', 'A', [faixa('x'), faixa('y')]);
  const B = pl('p-b', 'B', [faixa('y'), faixa('z')]);
  const r = fundirPlaylists([A, B], 'p-a', 'p-b');

  assert.deepEqual(r.playlists[0].faixas.map((f) => f.id), ['x', 'y', 'z']);
  assert.equal(r.repetidas, 1, 'a repetida e CONTADA, nao escondida');
  assert.equal(r.absorvidas, 1);
});

test('a repeticao e por GRAVACAO (id), nao por ocorrencia', () => {
  // Usar `entryId` aqui deixaria a mesma musica entrar duas vezes so porque
  // veio de listas diferentes. A gravacao e o que identifica.
  const A = pl('p-a', 'A', [faixa('x', 'occ:1')]);
  const B = pl('p-b', 'B', [faixa('x', 'occ:9')]);   // mesma gravacao, outra ocorrencia
  const r = fundirPlaylists([A, B], 'p-a', 'p-b');
  assert.equal(r.playlists[0].faixas.length, 1, 'mesma gravacao entra uma vez');
  assert.equal(r.repetidas, 1);
});

// =========================================================================
// A REGRA 3 — OCORRENCIAS PRESERVADAS
// =========================================================================

test('ocorrencia repetida DENTRO da origem e preservada', () => {
  // O modulo ja diz: "Importações preservam repetições". Fundir nao pode
  // achatar o que o import preservou — senao a A/B/A importada viraria A/B.
  const A = pl('p-a', 'A', [faixa('x')]);
  const B = pl('p-b', 'B', [faixa('y', 'occ:1'), faixa('y', 'occ:2')]);
  const r = fundirPlaylists([A, B], 'p-a', 'p-b');

  assert.equal(r.playlists[0].faixas.length, 3,
    'x + as DUAS ocorrencias de y');
  assert.deepEqual(
    r.playlists[0].faixas.map((f) => f.entryId),
    ['occ:x', 'occ:1', 'occ:2'],
  );
});

test('faixa sem id nao entra', () => {
  const A = pl('p-a', 'A', [faixa('x')]);
  const B = pl('p-b', 'B', [{ name: 'sem id' }, faixa('z')]);
  const r = fundirPlaylists([A, B], 'p-a', 'p-b');
  assert.deepEqual(r.playlists[0].faixas.map((f) => f.id), ['x', 'z']);
});

// =========================================================================
// OS CASOS QUE O MODULO RECUSA
// =========================================================================

test('fundir uma playlist com ela mesma e recusado', () => {
  const r = fundirPlaylists([DESTINO, ORIGEM], 'p-dest', 'p-dest');
  assert.equal(r.fundiu, false);
  assert.equal(r.motivo, 'mesma-playlist');
});

test('fundir id inexistente e recusado', () => {
  assert.equal(fundirPlaylists([DESTINO], 'p-dest', 'nao-existe').motivo, 'playlist-inexistente');
  assert.equal(fundirPlaylists([DESTINO], 'nao-existe', 'p-dest').motivo, 'playlist-inexistente');
});

test('id ausente e recusado', () => {
  assert.equal(fundirPlaylists([DESTINO], '', 'p-orig').motivo, 'id-ausente');
  assert.equal(fundirPlaylists([DESTINO], 'p-dest', '').motivo, 'id-ausente');
});

test('as CURTIDAS nao se fundem com nada', () => {
  // As curtidas sao uma VISAO, nao uma lista. Absorver uma apagaria a janela
  // para outro dado — e o modulo ja recusa renomear/apagar pelo prefixo
  // `local-`. Fundir segue a mesma regra.
  const curtidas = pl(ID_DAS_CURTIDAS, NOME_DAS_CURTIDAS, [faixa('k')]);
  const normal = pl('p-n', 'Normal', [faixa('n')]);

  assert.equal(fundirPlaylists([curtidas, normal], ID_DAS_CURTIDAS, 'p-n').motivo,
    'curtidas-nao-se-fundem', 'curtidas como destino');
  assert.equal(fundirPlaylists([curtidas, normal], 'p-n', ID_DAS_CURTIDAS).motivo,
    'curtidas-nao-se-fundem', 'curtidas como origem');
});

test('entrada invalida devolve lista vazia, nao excecao', () => {
  assert.deepEqual(fundirPlaylists(null, 'a', 'b').playlists, []);
  assert.deepEqual(fundirPlaylists(undefined, 'a', 'b').playlists, []);
  assert.deepEqual(fundirPlaylists([], 'a', 'b').playlists, []);
});

// =========================================================================
// FUNDIR VARIAS
// =========================================================================

test('fundirVarias absorve varias em sequencia, no destino fixo', () => {
  const A = pl('p-a', 'A', [faixa('1')]);
  const B = pl('p-b', 'B', [faixa('2')]);
  const C = pl('p-c', 'C', [faixa('3')]);
  const D = pl('p-d', 'D', [faixa('4')]);

  const r = fundirVarias([A, B, C, D], 'p-a', ['p-b', 'p-c', 'p-d']);
  assert.deepEqual(r.playlists.map((p) => p.id), ['p-a']);
  assert.deepEqual(r.playlists[0].faixas.map((f) => f.id), ['1', '2', '3', '4']);
  assert.deepEqual(r.fundidas, ['p-b', 'p-c', 'p-d']);
  assert.deepEqual(r.falhas, []);
  assert.equal(r.absorvidas, 3);
});

test('fundirVarias segue adiante quando uma origem falha', () => {
  // Meia fusao e melhor que fusao nenhuma, DESDE QUE o motivo esteja dito.
  const A = pl('p-a', 'A', [faixa('1')]);
  const B = pl('p-b', 'B', [faixa('2')]);
  const C = pl('p-c', 'C', [faixa('3')]);

  const r = fundirVarias([A, B, C], 'p-a', ['p-b', 'nao-existe', 'p-c']);
  assert.deepEqual(r.fundidas, ['p-b', 'p-c'], 'as validas foram fundidas');
  assert.equal(r.falhas.length, 1, 'a invalida foi REGISTRADA');
  assert.deepEqual(r.falhas[0], { id: 'nao-existe', motivo: 'playlist-inexistente' });
  assert.deepEqual(r.playlists[0].faixas.map((f) => f.id), ['1', '2', '3']);
});

test('fundirVarias com lista de origens vazia nao faz nada', () => {
  const r = fundirVarias([DESTINO, ORIGEM], 'p-dest', []);
  assert.equal(r.playlists.length, 2);
  assert.equal(r.absorvidas, 0);
});

// =========================================================================
// O CASO DE USO REAL
// =========================================================================

test('o caso real: juntar tres playlists importadas em uma so', () => {
  // E o que resolve o teto de 100 do embed: importar em pedacos e fundir.
  const parte1 = pl('imp-1', 'Rock 1', Array.from({ length: 100 }, (_, i) => faixa(`r${i}`)));
  const parte2 = pl('imp-2', 'Rock 2', Array.from({ length: 100 }, (_, i) => faixa(`r${100 + i}`)));
  const parte3 = pl('imp-3', 'Rock 3', Array.from({ length: 50 }, (_, i) => faixa(`r${200 + i}`)));

  const r = fundirVarias([parte1, parte2, parte3], 'imp-1', ['imp-2', 'imp-3']);
  assert.equal(r.playlists.length, 1);
  assert.equal(r.playlists[0].faixas.length, 250, '250 faixas — o teto de 100 virou 250');
  assert.equal(r.repetidas, 0);
  assert.equal(r.playlists[0].nome, 'Rock 1');
});
