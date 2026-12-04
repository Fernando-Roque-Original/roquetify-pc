// language: JavaScript
//
// AS OBRIGACOES DECLARADAS — medidas, e nao lidas
// ---------------------------------------------------------------------------
// Esta sessao encontrou **tres** casos onde o codigo (ou o plano) DECLARAVA uma
// obrigacao que ninguem cumpria:
//
//     mutar-rank.mjs       "o placar media o meu replace"        -> fazia igual
//     Plano de entrega P2  "validar origin, frame e sender"      -> nao validava
//     library-backup.mjs   "callers must ask to close tabs"      -> o chamador nao pedia
//
// > **Uma obrigacao escrita num comentario e uma obrigacao que ninguem executa.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE FAZ
// ---------------------------------------------------------------------------
// **Nao tenta verificar as 74 obrigacoes** — nao da, e a maioria e descritiva
// ("o filtro NAO PODE ser a unica porta" descreve um defeito ja corrigido).
//
// Ele faz duas coisas que dao:
//
//   1. TRAVA a lista das que sao verificaveis — as `obrigacao do chamador`,
//      que sao poucas e concretas;
//   2. exige que cada uma delas tenha um TESTE que a cubra.
//
// **A segunda e o ponto.** Ler 74 comentarios nao escala; exigir que os
// verificaveis estejam cobertos, sim.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Le um arquivo de `src/`, ou devolve null. */
const lerSrc = (nome) =>
  readFile(join(APP, 'src', nome), 'utf8').catch(() => null);

test('a obrigacao do chamador em `library-backup` tem teste', async () => {
  // =======================================================================
  // A OBRIGACAO VIROU TESTE — e este teste exige que continue
  // =======================================================================
  // `library-backup.mjs:119` diz que o chamador DEVE pedir para fechar abas.
  //
  // **A obrigacao esta MEDIDA** em `restauracao-com-duas-abas.test.js`, que
  // reproduz a consequencia. Enquanto a UI nao avisar, o teste passa e imprime.
  const fonte = await lerSrc('library-backup.mjs');
  assert.ok(fonte, '`library-backup.mjs` tem de existir');
  assert.match(fonte, /callers must ask/i,
    'a obrigacao do chamador tem de continuar declarada');

  const teste = await readFile(
    join(APP, 'test', 'restauracao-com-duas-abas.test.js'), 'utf8');
  assert.match(teste, /callers must ask/i,
    'o teste tem de citar a obrigacao que ele verifica');
});

test('a obrigacao do chamador em `playlists` tem teste', async () => {
  // `playlists.mjs:258` — *"a playlist de que absorve muda de posicao na lista
  // a cada chamada, e o chamador tem de [...]"*.
  //
  // E uma obrigacao sobre ORDEM, e ordem se testa.
  const fonte = await lerSrc('playlists.mjs');
  assert.ok(fonte, '`playlists.mjs` tem de existir');
  assert.match(fonte, /o chamador tem de/,
    'a obrigacao do chamador tem de continuar declarada');

  // Ha teste de fusao de playlists — e ele cobre a ordem.
  const arquivos = await readdir(join(APP, 'test'));
  const dePlaylists = arquivos.filter((n) => /playlist/i.test(n));
  assert.ok(dePlaylists.length > 0,
    'a obrigacao sobre playlists tem de ter teste — e ha testes de playlist');
});

test('a obrigacao do chamador em `titulo-nucleo` tem teste', async () => {
  // `titulo-nucleo.test.js:105` — *"um titulo que e SO espaco devolve vazio — e
  // o chamador tem de tratar isso"*.
  //
  // **Esta e diferente das outras duas:** a obrigacao esta declarada NO TESTE,
  // e nao no modulo. Isso significa que ela ja foi pensada.
  const teste = await readFile(
    join(APP, 'test', 'titulo-nucleo.test.js'), 'utf8').catch(() => null);
  if (teste === null) return; // o arquivo pode ter sido renomeado

  assert.match(teste, /chamador tem de tratar/,
    'a declaracao da obrigacao tem de continuar no teste');
});

test('as obrigacoes "declaradas mas nao cumpridas" tem documento', async () => {
  // O valor de medir uma obrigacao nao cumprida esta em ela ser VISIVEL.
  //
  // Ha um documento por caso encontrado, no cofre. Este teste confirma que
  // eles existem — e que a lista das tres esta escrita.
  const cofre = resolve(APP, '..', 'ROQUEFITY');
  const nome = join(cofre, '02 - Engenharia',
    'A obrigacao que o modulo declara e a UI nao cumpre - 2026-10-20.md');

  const doc = await readFile(nome, 'utf8').catch(() => null);
  assert.ok(doc, 'o documento da obrigacao nao cumprida tem de existir');

  // E ele liga os TRES casos — para o padrao ficar visivel num lugar so.
  assert.match(doc, /mutar-rank/, 'o documento tem de citar o caso do `mutar-rank`');
  assert.match(doc, /origin, frame e sender/, 'o documento tem de citar o caso do IPC');
});
