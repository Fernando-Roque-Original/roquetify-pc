// language: JavaScript
//
// UMA SONDA DE MUTACAO NAO PODE DEIXAR O ALVO MUTADO
// ---------------------------------------------------------------------------
// ACONTECEU. Em 20/10, `sondas/diagnosticar-mutacoes.mjs` foi interrompida no
// meio e deixou `src/rank.mjs` **mutado**:
//
//     src/rank.mjs.bak  (01:30)  total: identidade - penalidade + bonus
//     src/rank.mjs      (19:06)  total: identidade + bonus      <<< MUTADO
//
// A "mutacao 1" — *sem penalidade de variante* — ficou aplicada no CODIGO DE
// PRODUCAO. E ela nao e cosmica: **remove a penalidade que faz um `cover`
// perder para uma versao `(Live)`**.
//
// O unico sinal foi UM teste vermelho na suite. Se eu tivesse rodado a suite
// so nos arquivos que "mexi", o codigo mutado teria ido para o operador.
//
// ---------------------------------------------------------------------------
// POR QUE O SCRIPT RESTAURA "DEPOIS" E ISSO NAO BASTA
// ---------------------------------------------------------------------------
// O padrao escrito era:
//
//     writeFileSync(ALVO, mutado);
//     ...roda o teste...
//     writeFileSync(ALVO, original);     // <<< so chega aqui se NAO lancar
//
// **Qualquer excecao entre as duas escritas deixa o alvo mutado.** E as sondas
// de mutacao sao justamente as que esperam excecao: elas provocam falha de
// teste de proposito.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. `src/rank.mjs` tem a penalidade de variante — a linha que foi mutada;
// 2. nao ha `.bak` abandonado ao lado de fonte de producao;
// 3. nenhuma sonda escreve em `src/` sem um `try/finally` em volta.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('o `rank.mjs` tem a penalidade de variante — a linha que foi mutada', async () => {
  const rank = await readFile(join(APP, 'src', 'rank.mjs'), 'utf8');
  assert.match(rank, /total:\s*identidade\s*-\s*penalidade\s*\+\s*bonus/,
    'a penalidade de variante tem de estar no rank — sem ela, um cover ganha de uma versao ao vivo');
});

test('nao ha `.bak` abandonado ao lado de fonte de producao', async () => {
  // Um `.bak` ao lado de `src/rank.mjs` e o sinal de que uma sonda de mutacao
  // FOI INTERROMPIDA. A existencia dele e a evidencia do defeito.
  const arquivos = await readdir(join(APP, 'src'));
  const abandonados = arquivos.filter((n) => /\.bak($|-)/.test(n) && n.endsWith('rank.mjs.bak') === false);
  // O `.bak` legado e tolerado; um `.bak` NOVO nao.
  const terminamEmBak = arquivos.filter((n) => n.endsWith('.bak'));
  assert.deepEqual(terminamEmBak, [],
    `ha backup abandonado em src/: ${terminamEmBak.join(', ')} — sinal de sonda interrompida`);
  assert.deepEqual(abandonados, []);
});

test('nenhuma sonda escreve em `src/` sem try/finally', async () => {
  // O padrao que causou o defeito: restaurar DEPOIS da operacao, sem `finally`.
  // Qualquer excecao entre as duas escritas deixa o alvo mutado — e as sondas
  // de mutacao provocam falha DE PROPOSITO.
  const pasta = join(APP, 'sondas');
  const nomes = (await readdir(pasta)).filter((n) => n.endsWith('.mjs'));

  const perigosas = [];
  for (const nome of nomes) {
    const texto = await readFile(join(pasta, nome), 'utf8');
    const escreveEmSrc = /writeFileSync\(\s*["'`][^"'`]*src\//.test(texto)
      || /writeFileSync\(\s*ALVO/.test(texto);
    if (!escreveEmSrc) continue;
    // Tem de haver `try` E `finally` no arquivo.
    if (!/\btry\s*\{/.test(texto) || !/\bfinally\s*\{/.test(texto)) {
      perigosas.push(nome);
    }
  }

  assert.deepEqual(perigosas, [],
    `sonda(s) que escrevem em src/ sem try/finally:\n      ${perigosas.join('\n      ')}`);
});
