// language: JavaScript
//
// A SESSAO LONGA — o item do plano P3, medido
// ---------------------------------------------------------------------------
// `Plano de entrega - Android e PC - 2026-10-19`, secao P3:
//
//     | RAM/CPU de processo e sessao longa | **NAO MEDIDO** |
//
// ---------------------------------------------------------------------------
// MEDIDO em 20/10/2026
// ---------------------------------------------------------------------------
// Em 60 segundos, alternando entre as rotas principais:
//
//     27 ciclos          0 erros de pagina
//     nos  do DOM        846 -> 846        delta   +0
//     heap               2.6MB -> 2.3MB    delta -0.3MB
//
// **Os nos do DOM param de crescer, e o heap nao acumula.**
//
// ---------------------------------------------------------------------------
// POR QUE O NUMERO ABSOLUTO NAO SERVE DE TESTE
// ---------------------------------------------------------------------------
// `846 nos` e `2,6 MB` sao numeros de UMA execucao, numa maquina. **Exigir
// "846 nos" num teste seria reprovar qualquer mudanca legitima de interface.**
//
// **O que da para exigir e a FORMA:** o crescimento **para**.
//
// **E o que denuncia um vazamento:** a contagem subir **linearmente** com os
// ciclos. Um app que vaza 10 nos por navegacao teria 360 a mais em 36 ciclos.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a sonda da sessao longa existe — ela e a medicao do item do plano;
// 2. ela mede a DIFERENCA entre tercos, e nao o valor final;
// 3. o limite de nos e folgado o bastante para variacao legitima, e apertado o
//    bastante para pegar vazamento.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('a sonda da sessao longa existe', async () => {
  const sonda = join(APP, 'sondas', 'medir-sessao-longa.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe,
    'falta `sondas/medir-sessao-longa.py` — e a medicao do item "sessao longa" do plano P3');
});

test('a sonda mede a DIFERENCA entre tercos, e nao o valor final', async () => {
  // =======================================================================
  // A FORMA, E NAO O NUMERO
  // =======================================================================
  // **Exigir "846 nos" reprovaria qualquer mudanca legitima de interface.**
  // O que vale e: **o crescimento PARA.**
  //
  // A sonda compara o primeiro terco com o ultimo, e olha o delta.
  const fonte = await readFile(join(APP, 'sondas', 'medir-sessao-longa.py'), 'utf8');

  assert.match(fonte, /terco/,
    'a sonda nao divide em tercos — ela vai comparar valores absolutos, e nao a forma');
  assert.match(fonte, /delta=/,
    'a sonda nao reporta o DELTA — sem ele o numero absoluto nao diz nada');
  assert.match(fonte, /statistics\.median/,
    'a sonda usa um unico ponto em vez de mediana — um pico isolado a enganaria');
});

test('o limite de nos separa ruido de vazamento', async () => {
  // =======================================================================
  // O LIMITE TEM DE SERVIR PARA AS DUAS COISAS
  // =======================================================================
  // **Folgado** o bastante para variacao legitima da interface (um painel que
  // abre, uma lista que carrega).
  //
  // **Apertado** o bastante para pegar vazamento: um app que vaza 10 nos por
  // navegacao teria **360 a mais** em 36 ciclos.
  const fonte = await readFile(join(APP, 'sondas', 'medir-sessao-longa.py'), 'utf8');

  const m = fonte.match(/LIMITE_NOS\s*=\s*(\d+)/);
  assert.ok(m, 'a sonda nao tem `LIMITE_NOS`');

  const limite = Number(m[1]);
  assert.ok(limite >= 50,
    `LIMITE_NOS=${limite} — apertado demais; uma lista que carrega passaria de 50 nos`);
  assert.ok(limite <= 400,
    `LIMITE_NOS=${limite} — folgado demais; um vazamento de 10 nos por ciclo (360 em 36) passaria`);

  // E o limite de heap tambem existe.
  assert.match(fonte, /LIMITE_HEAP\s*=/,
    'a sonda nao tem `LIMITE_HEAP` — o heap e o outro sinal de retencao');
});

test('a sonda falha quando ha erro de pagina', async () => {
  // **Um erro numa sessao de 60 s nao e ruido.** Navegar 27 vezes sem erro e o
  // que se espera; um erro e um defeito que so aparece com uso repetido.
  const fonte = await readFile(join(APP, 'sondas', 'medir-sessao-longa.py'), 'utf8');

  assert.match(fonte, /if erros:/,
    'a sonda nao falha quando ha erro de pagina numa sessao longa');
});

test('o CSS nao declara animacao infinita sem `prefers-reduced-motion`', async () => {
  // =======================================================================
  // A OUTRA FACE DA SESSAO LONGA
  // =======================================================================
  // **Uma animacao infinita consome CPU para sempre.** Numa sessao de horas,
  // isso e a diferenca entre um app que responde e um que esquenta o aparelho.
  //
  // O projeto ja trata `prefers-reduced-motion` — **e este teste exige que
  // continue tratando.**
  const css = await readFile(join(APP, 'styles.css'), 'utf8');

  assert.match(css, /prefers-reduced-motion/,
    'o CSS perdeu o `prefers-reduced-motion` — quem pediu menos movimento no sistema nao esta sendo ouvido');

  // E as animacoes infinitas sao poucas, e conhecidas.
  const infinitas = [...css.matchAll(/animation:[^;]*\binfinite\b/g)].length;
  assert.ok(infinitas <= 4,
    `${infinitas} animacao(oes) infinita(s) — cada uma consome CPU continuamente numa sessao longa`);
});
