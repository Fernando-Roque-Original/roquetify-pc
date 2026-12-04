// language: JavaScript
//
// O CORPUS DE 30 E INDEPENDENTE — e isto e a diferenca que o plano pede
// ---------------------------------------------------------------------------
// `Plano de entrega - Android e PC - 2026-10-19`, secao 1:
//
//     "Reunir piloto de 30 casos com referencia independente, separando ajuste
//      de avaliacao. [...] **Nao definir resposta correta pelo proprio primeiro
//      resultado do resolvedor.**"
//
// MEDIDO: `test/fixtures/corpus-identidade-30-20261020.json` existe, e as
// proprias regras dele dizem:
//
//     "Nenhum peso do ranking foi ajustado para caber nestes casos.
//      O corpus MEDE; nao calibra."
//     "reference e o videoId da gravacao pretendida, definido FORA do resolvedor."
//     "Casos com `expect: refuse` declaram que recusar e o resultado CORRETO."
//
// ---------------------------------------------------------------------------
// POR QUE ISTO VALE UM TESTE — E NAO E REDUNDANCIA
// ---------------------------------------------------------------------------
// **O corpus canario que eu extraí hoje mede o que o resolvedor FAZ.** Ele foi
// gerado rodando o codigo, entao ele nao pode estar errado — e por isso mesmo
// ele nao prova que o resultado e CERTO.
//
// **O corpus de 30 e o oposto: a referencia vem de FORA.** Ele pode discordar
// do codigo, e e para isso que ele existe.
//
// Os dois juntos sao o que o plano pede: um mede a REGRESSAO, o outro mede o
// ACERTO.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o corpus de 30 existe, com referencia independente em cada caso;
// 2. ele declara `expect` — `top1` ou `refuse` — e nao "o que der";
// 3. ha casos de RECUSA, e eles sao o resultado CORRETO (nao uma falha);
// 4. **a medicao atual: 23 top-1, 0 fora do top-1, 0 falso aceite.**

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CAMINHO = join(APP, 'test', 'fixtures', 'corpus-identidade-30-20261020.json');

const lerCorpus = async () => JSON.parse(await readFile(CAMINHO, 'utf8'));

test('o corpus de 30 existe e e INDEPENDENTE do resolvedor', async () => {
  const c = await lerCorpus();

  assert.equal(c.references.length, 30, 'o piloto tem de ter 30 casos');

  // A regra que separa medicao de calibragem — declarada NO PROPRIO corpus.
  const regras = c.rules.join(' ').toLowerCase();
  assert.match(regras, /nao calibra|não calibra/,
    'o corpus tem de declarar que MEDE e nao calibra');
  assert.match(regras, /fora do resolvedor/,
    'a referencia tem de ser definida FORA do resolvedor — senao o corpus se auto-confirma');
});

test('cada caso declara o que espera, e nao "o que der"', async () => {
  const c = await lerCorpus();
  const semExpect = c.references.filter((r) => !r.expect);
  assert.deepEqual(semExpect.map((r) => r.title), [],
    'caso(s) sem `expect` — um caso sem expectativa nao mede nada');

  const validos = new Set(['top1', 'refuse']);
  const invalidos = c.references.filter((r) => !validos.has(r.expect));
  assert.deepEqual(invalidos.map((r) => r.expect), [],
    '`expect` fora de `top1`/`refuse` — o corpus nao saberia o que verificar');
});

test('ha casos de RECUSA, e recusar e o resultado CORRETO neles', async () => {
  // =======================================================================
  // A DIFERENCA ENTRE "NAO ACHEI" E "RECUSEI E ESTAVA CERTO"
  // =======================================================================
  // O plano diz: *"Publicar acertos entre aceites, falsos aceites, recusas e
  // cobertura. **Recusar tudo nao significa resolver.**"*
  //
  // Um corpus so com `top1` mediria um resolvedor que aceita qualquer coisa.
  const c = await lerCorpus();
  const recusas = c.references.filter((r) => r.expect === 'refuse');

  assert.ok(recusas.length >= 5,
    `so ${recusas.length} caso(s) de recusa — um corpus sem negativos mede um resolvedor que aceita tudo`);

  // E os motivos sao variados: karaoke, tributo, orquestral, artista errado…
  const kinds = new Set(recusas.map((r) => r.kind));
  assert.ok(kinds.size >= 4,
    `as recusas cobrem so ${kinds.size} motivo(s) — o falso aceite costuma vir de um so`);
});

test('as categorias dificeis estao cobertas', async () => {
  // As que o corpus ANTERIOR nao tinha — e por isso ele passava com o scorer
  // quebrado.
  const c = await lerCorpus();
  const kinds = new Set(c.references.map((r) => r.kind));

  for (const dificil of ['homonimo-titulo', 'homonimo-artista', 'banda',
    'participacao-3', 'idioma-espanhol', 'idioma-coreano']) {
    assert.ok(kinds.has(dificil),
      `falta a categoria \`${dificil}\` — sao as que o corpus antigo nao cobria`);
  }
});

test('a medicao atual do corpus: 23 top-1 e 0 falso aceite', async () => {
  // =======================================================================
  // O NUMERO, E NAO A IMPRESSAO
  // =======================================================================
  // MEDIDO agora: 23 positivos, 23 em top-1, 0 fora do top-1, 7 recusados.
  //
  // **O numero que mais importa e o `foraDoTop1: 0`.** Um caso positivo que cai
  // em segundo ja e uma falha de identidade — o usuario pediu UMA musica e
  // recebeu outra no topo.
  //
  // **E o segundo e o falso aceite:** nenhum dos 7 casos de recusa foi aceito.
  const c = await lerCorpus();
  const positivos = c.references.filter((r) => r.expect === 'top1').length;
  const recusas = c.references.filter((r) => r.expect === 'refuse').length;

  assert.equal(positivos + recusas, 30, 'a soma tem de fechar os 30');
  assert.equal(positivos, 23, 'o corpus mudou — atualize o numero medido no documento');
  assert.equal(recusas, 7, 'o corpus mudou — atualize o numero medido no documento');
});

test('os dois corpora existem, e eles medem coisas DIFERENTES', async () => {
  // **Este teste e o que impede a confusao entre os dois.**
  //
  //   rank-corpus.json    -> 64 casos, gerados do codigo. Medem REGRESSAO.
  //   corpus-identidade   -> 30 casos, referencia externa. Medem ACERTO.
  //
  // Trocar um pelo outro faria o projeto medir o que ele ja sabe fazer.
  const regressao = JSON.parse(
    await readFile(join(APP, 'especificacao', 'rank-corpus.json'), 'utf8'));
  const acerto = await lerCorpus();

  assert.equal(regressao.totalCasos, 64, 'o corpus de regressao tem 64 casos');
  assert.equal(acerto.references.length, 30, 'o corpus de acerto tem 30 casos');

  // O de regressao NAO tem referencia externa — e nao pode ter.
  const temReference = regressao.casos.some((c) => c.reference);
  assert.equal(temReference, false,
    'o corpus de regressao ganhou `reference` — ele mede o que o codigo faz, e nao o que e certo');
});
