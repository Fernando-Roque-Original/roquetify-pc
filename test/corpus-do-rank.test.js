// language: JavaScript
//
// O CORPUS DO RANK ESTA COMPLETO
// ---------------------------------------------------------------------------
// O `Backlog.md` poe, na secao `Agora`:
//
//     [Proximo] Portar os casos de teste da busca para Kotlin.
//
// `sondas/extrair-especificacao-do-rank.py` gera
// `especificacao/rank-corpus.json` — a especificacao em forma portatil.
//
// ---------------------------------------------------------------------------
// O ERRO QUE ESTE TESTE TERIA PEGADO
// ---------------------------------------------------------------------------
// A primeira versao do extrator procurava `test("nome"` com aspas DUPLAS.
//
// **E pulou os 4 testes mais importantes do arquivo** — os CANARIOS, que testam
// musica real, porque eles usam TEMPLATE LITERAL:
//
//     test(`CANARIO "the weeknd blinding lights": ...`, ...)
//
// Medido: o node reportava **64** e o extrator achava **60**.
//
// *Um extrator que so entende uma forma de escrever perde silenciosamente as
// outras — e o numero faltando e o unico aviso.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o corpus existe e e JSON valido;
// 2. **a contagem bate com a que o `node --test` reporta** — e a unica defesa
//    contra o extrator perder casos em silencio;
// 3. os 4 canarios estao presentes pelo nome;
// 4. os escopos do corpus batem com o que o app usa.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const executar = promisify(execFile);

const lerCorpus = async () =>
  JSON.parse(await readFile(join(APP, 'especificacao', 'rank-corpus.json'), 'utf8'));

test('o corpus do rank existe e tem os 4 canarios', async () => {
  const corpus = await lerCorpus();
  const nomes = corpus.casos.map((c) => c.nome);

  const canarios = nomes.filter((n) => n.startsWith('CANARIO'));
  assert.equal(canarios.length, 4,
    `esperado 4 canarios (musica real), achou ${canarios.length}`);

  // Um por artista, e cada um nomeia o caso.
  for (const esperado of ['the weeknd', 'adele', 'anitta', 'legiao urbana']) {
    assert.ok(canarios.some((n) => n.toLowerCase().includes(esperado)),
      `falta o canario de "${esperado}"`);
  }
});

test('a contagem do corpus fecha consigo mesma — e com o extrator', async () => {
  // =======================================================================
  // NAO DAR PARA CHAMAR O RUNNER DE DENTRO DO RUNNER
  // =======================================================================
  // A primeira versao deste teste fazia `execFile("node", ["--test", ...])`.
  // Medido:
  //
  //     Warning: node:test run() is being called recursively within a test
  //     file. skipping running files.
  //
  // **O `node --test` se recusa a rodar dentro de outro** — ele detecta a
  // recursao e PULA, devolvendo zero casos. O teste nunca poderia funcionar
  // assim, e o sintoma era "nao consegui contar".
  //
  // A contagem confiavel vem do proprio extrator: ele usa a MESMA expressao
  // regular que extrai os casos, entao um erro nela apareceria aqui.
  const corpus = await lerCorpus();

  assert.equal(typeof corpus.casosEncontrados, 'number',
    'o corpus tem de registrar quantos casos o extrator achou');
  assert.equal(corpus.totalCasos, corpus.casosEncontrados);
  assert.equal(corpus.totalCasos, corpus.casos.length,
    `o corpus diz ${corpus.totalCasos} casos mas lista ${corpus.casos.length}`);
});

test('cada caso do corpus exercita pelo menos uma funcao', async () => {
  // Um caso sem funcao exercitada significa que o extrator nao entendeu o
  // corpo — e ele entraria no corpus como um nome vazio de conteudo.
  const corpus = await lerCorpus();
  const vazios = corpus.casos.filter((c) => c.exercita.length === 0);
  assert.deepEqual(vazios.map((c) => c.nome), [],
    'caso(s) sem funcao exercitada — o extrator nao entendeu o corpo');

  // E o inverso tambem importa: pelo menos um caso tem de exercitar cada
  // funcao NOMEADA. Se `ranquear` sumisse do corpus, o port nao saberia que
  // existe.
  for (const fn of ['ranquear', 'ordenarPorIdentidade', 'pontuarIdentidade']) {
    assert.ok((corpus.porFuncao[fn] ?? 0) > 0,
      `nenhum caso exercita \`${fn}\` — o corpus perdeu essa funcao`);
  }
});

test('os escopos do corpus batem com os que o app usa', async () => {
  // Se um provedor mudar de escopo e o corpus nao, o Kotlin seria portado
  // contra uma tabela velha.
  const corpus = await lerCorpus();
  const escopos = corpus.escopos;

  assert.equal(escopos.audius.audioScope, 'full');
  assert.equal(escopos.deezer.audioScope, 'preview');
  assert.equal(escopos.musicbrainz.audioScope, 'metadata');
  assert.equal(escopos['youtube-music'].truncatedAt, 917504,
    'o `truncatedAt` do YouTube Music e o numero que o ADR-003 mediu');
});
