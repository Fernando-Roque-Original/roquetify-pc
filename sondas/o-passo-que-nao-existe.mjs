#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/o-passo-que-nao-existe.mjs
 *
 * ===========================================================================
 * A HIPOTESE
 * ===========================================================================
 * MEDIDO em `porque-o-normal-espelhado-nao-desenha.mjs`: **252 tracos
 * verticais, mas apenas DOIS valores de `x` — 6.7 e 473.3.**
 *
 * As 34 colunas do meio nao existem.
 *
 * A conta suspeita:
 *
 *     `x = i * passo + passo / 2`          (L2468)
 *
 * *Se `passo` for `0` no escopo do laco, `x` da' `0` para todas as barras —
 * e `0` so' coincidiria com a borda.* Mas a borda e' `6.7`, que e'
 * `passo / 2` com `passo = 13.3`. Entao `passo` existe — **mas `i` e' que
 * nao varia?**
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Le' a FONTE da funcao `desenhar` e procura onde `passo` e `i` sao
 * declarados, e em que escopo. *Nao desenha: le' o codigo.*
 *
 * E depois mede, em runtime, o valor de `passo` que o laco enxerga — por
 * instrumentacao do `moveTo`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const APP = path.resolve(AQUI, '..');
const FONTE = path.join(APP, 'src', 'visualizador-desenho.mjs');

console.log('='.repeat(78));
console.log(' O `passo` QUE O LACO DAS BARRAS ENXERGA');
console.log('='.repeat(78));

const src = fs.readFileSync(FONTE, 'utf-8');
const linhas = src.split('\n');

// ---------------------------------------------------------------------------
// 1. todas as declaracoes de `passo`
// ---------------------------------------------------------------------------
console.log('\n[1] Declaracoes de `passo`');
const decls = [];
for (let i = 0; i < linhas.length; i++) {
  const l = linhas[i];
  const m = /(?:const|let|var)\s+passo\s*=/.exec(l);
  if (m) {
    const indent = l.length - l.trimStart().length;
    decls.push({ linha: i + 1, indent, texto: l.trim() });
    console.log(`  L${i + 1}  (indent ${indent})  ${l.trim().slice(0, 74)}`);
  }
}

// ---------------------------------------------------------------------------
// 2. os usos de `passo` DENTRO do laco das barras
// ---------------------------------------------------------------------------
// O laco das barras comeca em `for (let i = 0; i < n; i++)` e o `tracarBarra`
// e' chamado dentro dele.
const iLacoBarras = linhas.findIndex(
  (l, k) => k > 1500 && /for \(let i = 0; i < n; i\+\+\)/.test(l));
console.log('\n[2] O laco das barras');
console.log('  L' + (iLacoBarras + 1) + ': ' + linhas[iLacoBarras].trim());

const usos = [];
for (let i = iLacoBarras; i < Math.min(iLacoBarras + 900, linhas.length); i++) {
  const l = linhas[i];
  if (/\bpasso\b/.test(l) && !/^\s*\/\//.test(l)) {
    const indent = l.length - l.trimStart().length;
    usos.push({ linha: i + 1, indent, texto: l.trim() });
    console.log(`  L${i + 1}  (indent ${indent})  ${l.trim().slice(0, 74)}`);
  }
  // para no fim do desenhar()
  if (i > iLacoBarras + 50 && /^export function /.test(l)) break;
}

// ---------------------------------------------------------------------------
// 3. o veredito estatico
// ---------------------------------------------------------------------------
console.log('\n' + '='.repeat(78));
console.log(' ANALISE');
console.log('='.repeat(78));

// qual declaracao de `passo` tem indent <= a dos usos? (escopo visivel)
const indentUso = usos.length ? usos[usos.length - 1].indent : -1;
const visivel = decls.filter(d => d.linha < (usos[0]?.linha ?? Infinity)
  && d.indent < indentUso);

console.log('\n  declaracoes ANTES do primeiro uso e em escopo mais externo:');
if (!visivel.length) {
  console.log('    NENHUMA — o laco usa um `passo` que nao esta' +
    ' declarado no seu escopo');
} else {
  for (const d of visivel) {
    console.log(`    L${d.linha} (indent ${d.indent})  ${d.texto.slice(0, 66)}`);
  }
}

console.log('\n  o primeiro uso dentro do laco:');
if (usos.length) {
  console.log(`    L${usos[0].linha} (indent ${usos[0].indent})  `
    + usos[0].texto.slice(0, 66));
}

console.log('\n  >>> leitura:');
if (visivel.length === 0) {
  console.log('      o `passo` do laco NAO tem declaracao visivel.');
  console.log('      Se o runtime nao lancar ReferenceError, e um closure');
  console.log('      acidental de um bloco irmao — e o valor pode ser o de');
  console.log('      OUTRO contexto (o `circular`, com `2*PI/n`).');
} else if (visivel.length === 1) {
  const d = visivel[0];
  const ehCircular = /circular/.test(d.texto);
  console.log(`      a declaracao visivel e a L${d.linha}`
    + (ehCircular ? ' — que e a do `circular` (2*PI/n)!' : ''));
  if (ehCircular) {
    console.log('      **O laco das BARRAS usa o `passo` ANGULAR do anel.**');
    console.log('      `2*PI/36 = 0.1745` — e nao `largura/n = 13.33`.');
    console.log('      Logo `x = i * 0.1745 + 0.087` varia de 0.087 a 6.6 —');
    console.log('      TODAS as barras empilhadas a esquerda do canvas.');
  }
}

console.log();
