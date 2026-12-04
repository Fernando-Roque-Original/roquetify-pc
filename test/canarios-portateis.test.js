// language: JavaScript
//
// OS CANARIOS DO RANK SAO PORTATEIS — e este teste prova isso
// ---------------------------------------------------------------------------
// `especificacao/rank-canarios.json` traz os 4 canarios com
//
//     entrada LITERAL   ->  as faixas, campo por campo
//     saida ESPERADA    ->  a ordem que o codigo produz hoje
//
// **Isso e dado, nao codigo.** O Kotlin le o JSON, roda o proprio
// `ordenarPorIdentidade`, e compara a ordem — sem traduzir um `assert`.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO VALE MAIS QUE AS OUTRAS 60 ASSERCOES
// ---------------------------------------------------------------------------
// Os canarios sao os unicos casos com **musica real** — e o proprio arquivo de
// teste registra que eles existem porque os outros eram **faceis demais**:
//
//     "Os testes-canario acima passavam com o scorer GRAVEMENTE quebrado. [...]
//      A causa: as fixtures dos canarios sao faceis demais."
//
// Sao o alvo certo para portar primeiro: se o Kotlin acertar os 4, acerta a
// parte dificil.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. os 4 canarios estao no JSON, com entrada e saida;
// 2. **a saida do JSON reproduz o codigo de hoje** — roda de novo e compara;
// 3. cada canario tem o heroi na posicao 1 com `variantType: "original"`;
// 4. os escopos estao no arquivo (o Kotlin precisa deles para rodar).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ordenarPorIdentidade } from '../src/rank.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const lerCanarios = async () =>
  JSON.parse(await readFile(join(APP, 'especificacao', 'rank-canarios.json'), 'utf8'));

test('os 4 canarios estao no corpus, com entrada e saida', async () => {
  const corpus = await lerCanarios();
  assert.equal(corpus.canarios.length, 4, 'esperado os 4 canarios');

  for (const c of corpus.canarios) {
    assert.ok(c.entrada.length >= 5,
      `${c.nome}: entrada com ${c.entrada.length} faixas e pequena demais para provar algo`);
    assert.equal(c.esperado.length, c.entrada.length,
      `${c.nome}: a saida tem de ter o mesmo numero de faixas da entrada`);
    assert.ok(c.consulta.length > 0, `${c.nome}: falta a consulta`);
  }
});

test('a saida do corpus REPRODUZ o codigo de hoje', async () => {
  // =======================================================================
  // A PROVA DE QUE O CORPUS NAO MENTE
  // =======================================================================
  // O corpus foi gerado rodando o codigo. **Se o codigo mudar, o corpus fica
  // velho** — e o Kotlin seria portado contra um comportamento que nao existe
  // mais.
  //
  // Este teste roda o `ordenarPorIdentidade` DE NOVO, sobre a entrada do
  // corpus, e compara com o esperado gravado. **E o que mantem o corpus vivo.**
  const corpus = await lerCanarios();
  const escopos = new Map(
    Object.entries(corpus.escopos).map(([k, v]) => [k, v]));

  for (const c of corpus.canarios) {
    const faixas = c.entrada.map((f, i) => ({
      id: `${f.source}:${f.name}:${i}`,
      type: 'tracks',
      durationSeconds: 200,
      ...f,
    }));

    const atual = ordenarPorIdentidade(c.consulta, faixas, escopos)
      .map((i) => ({
        name: i.name, creator: i.creator, source: i.source,
        variantType: i.variantType ?? null,
      }));

    assert.deepEqual(atual, c.esperado,
      `${c.nome}: o codigo de hoje produz ordem diferente da gravada no corpus — regenere com \`node sondas/extrair-canarios.py\``);
  }
});

test('o heroi de cada canario e a gravacao oficial', async () => {
  // E a afirmacao central dos 4 testes originais: nenhum cover ou remix vence.
  const corpus = await lerCanarios();
  for (const c of corpus.canarios) {
    const heroi = c.esperado[0];
    assert.equal(heroi.variantType, 'original',
      `${c.nome}: o heroi e "${heroi.variantType}" e nao "original" — ${heroi.name} / ${heroi.creator}`);
  }
});

test('os escopos do corpus cobrem as fontes que os canarios usam', async () => {
  // O Kotlin precisa dos escopos para rodar. Se uma fonte aparecer na entrada
  // e nao estiver em `escopos`, o port nao saberia o que ela entrega.
  const corpus = await lerCanarios();
  const fontes = new Set(
    corpus.canarios.flatMap((c) => c.entrada.map((f) => f.source)));

  const semEscopo = [...fontes].filter((f) => !(f in corpus.escopos));
  assert.deepEqual(semEscopo, [],
    `fonte(s) usadas nos canarios e sem escopo no corpus: ${semEscopo.join(', ')}`);
});

test('cada canario tem musica real — e nao um nome inventado', async () => {
  // O proprio arquivo de teste registra que fixtures faceis demais deixavam o
  // scorer quebrado passar. **Um corpus com nomes inventados nao serve.**
  const corpus = await lerCanarios();
  const artistasReais = ['The Weeknd', 'Adele', 'Anitta', 'Legião Urbana'];

  for (const esperado of artistasReais) {
    const achou = corpus.canarios.some((c) =>
      c.esperado.some((e) => e.creator === esperado));
    assert.ok(achou, `falta o artista real "${esperado}" no corpus`);
  }
});
