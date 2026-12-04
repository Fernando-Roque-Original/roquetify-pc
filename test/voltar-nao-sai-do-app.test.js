// language: JavaScript
//
// O BOTAO VOLTAR NAO PODE TIRAR O USUARIO DO APP
// ---------------------------------------------------------------------------
// O DEFEITO
// ---------------------------------------------------------------------------
// O app tem dois botoes: **voltar** e **avancar** — e eles chamavam
// `history.back()` e `history.forward()` direto.
//
// MEDIDO:
//
//     antes:  hash = "#/home"       history.length = 2
//     depois: hash = ""             <- o app SUMIU
//
// **`history.back()` no PRIMEIRO estado da sessao volta para a pagina anterior
// do NAVEGADOR** — que pode ser outro site, ou vazio.
//
// > *O botao que devia voltar uma tela voltava o usuario para fora.*
//
// ---------------------------------------------------------------------------
// E AS TRES CONTAGENS ERRADAS
// ---------------------------------------------------------------------------
// **1. contar so `hashchange`** — o estado inicial nao dispara evento.
//
// **2. contar o `hashchange` do proprio botao** — `history.back()` **dispara
// `hashchange`**, e o listener incrementa. **O contador nunca chega a zero.**
//
// **3. guardar a profundidade no `history.state`** — MEDIDO:
//
//     apos ir para #/library     profundidade=1
//     apos ir para #/history     profundidade=1    <- NAO subiu
//     depois de voltar 1         profundidade=2    <- SUBIU ao voltar
//
// **O `hashchange` chega DEPOIS de o navegador mudar de entrada.**
//
// > *Quando o evento chega, o mundo ja mudou.*
//
// ---------------------------------------------------------------------------
// A SOLUCAO: O BOTAO AVISA ANTES
// ---------------------------------------------------------------------------
// `voltandoAgora` e marcado pelo botao ANTES de chamar o `back()`. O listener
// consulta a marca: se foi o botao, nao conta como navegacao nova.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o botao de voltar tem o guard da primeira tela;
// 2. **o listener de `hashchange` sabe distinguir a origem**;
// 3. a sonda mede os dois botoes nos limites.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o voltar tem o guard da primeira tela', async () => {
  // =======================================================================
  // SEM ELE, `history.back()` SAI DO APP
  // =======================================================================
  const app = await lerApp();

  const m = app.match(/historyBack\.addEventListener\(\s*["']click["'][\s\S]{0,600}/);
  assert.ok(m, 'nao ha handler no botao de voltar');

  assert.match(m[0], /telasAtras\s*<=\s*0/,
    'o voltar nao verifica se ha tela atras — `history.back()` na primeira tela sai do app');
  assert.match(m[0], /notify\(/,
    'o voltar nao avisa quando nao ha para onde ir — uma seta que nao faz nada parece defeito');
  assert.match(m[0], /history\.back\(\)/,
    'o voltar deixou de chamar `history.back()`');
});

test('o `hashchange` distingue a origem da mudanca', async () => {
  // =======================================================================
  // A MARCA QUE O BOTAO DEIXA
  // =======================================================================
  // **`history.back()` dispara `hashchange`.** Sem a marca, o listener conta a
  // volta como navegacao nova — e o contador nunca chega a zero.
  const app = await lerApp();

  const m = app.match(/addEventListener\(\s*["']hashchange["'][\s\S]{0,700}/);
  assert.ok(m, 'nao ha ouvinte de `hashchange`');

  // A marca tem de ser consultada no listener…
  assert.match(m[0], /voltandoAgora/,
    'o listener nao consulta a marca do botao — ele vai contar a volta como navegacao nova');

  // …e marcada pelo botao, ANTES de chamar o `back()`.
  const botao = app.match(/historyBack\.addEventListener\(\s*["']click["'][\s\S]{0,600}/);
  assert.match(botao[0], /voltandoAgora\s*=\s*true/,
    'o botao nao marca a origem antes de chamar `history.back()`');
});

test('o avançar tambem nao sai do app', async () => {
  // **`history.forward()` sem frente NAO sai** — ele fica parado. Mas o
  // contador precisa voltar, senao ele mente na proxima vez.
  const app = await lerApp();

  const m = app.match(/historyForward\.addEventListener\(\s*["']click["'][\s\S]{0,700}/);
  assert.ok(m, 'nao ha handler no botao de avancar');

  assert.match(m[0], /notify\(/,
    'o avancar nao avisa quando nao ha tela a frente');
  assert.match(m[0], /telasAtras\s*=\s*Math\.max\(0,\s*telasAtras\s*-\s*1\)/,
    'o avançar sem frente nao desfaz o proprio incremento — o contador vai mentir depois');
});

test('a sonda do voltar mede os DOIS limites', async () => {
  // **Voltar demais** e **avancar demais** sao limites diferentes, e os dois
  // precisam ser exercitados.
  const sonda = join(APP, 'sondas', 'medir-voltar-e-avancar.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'falta `sondas/medir-voltar-e-avancar.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /history-back/, 'a sonda nao testa o voltar');
  assert.match(fonte, /history-forward/, 'a sonda nao testa o avancar');
  assert.match(fonte, /SAIU DO APP/,
    'a sonda nao detecta a saida do app — ela nao ve o defeito que originou isto');
});

test('o comentario registra as TRES contagens que falharam', async () => {
  // **O proximo leitor vai tentar uma dessas.** O comentario e a unica coisa
  // que o impede de repetir a terceira — que e a mais enganosa.
  const app = await lerApp();

  assert.match(app, /contar so `hashchange` nao funciona|estado inicial nao dispara/i,
    'a nota sobre a contagem 1 saiu');
  assert.match(app, /dispara `hashchange`/,
    'a nota sobre a contagem 2 saiu');
  assert.match(app, /chega DEPOIS de o navegador mudar de entrada/i,
    'a nota sobre a contagem 3 saiu — e ela e a mais enganosa das tres');
});
