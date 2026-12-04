// language: JavaScript
//
// O ESPACO DO DOCK NO FIM DA PAGINA — medido, e nao suspeitado
// ---------------------------------------------------------------------------
// A SUSPEITA, E POR QUE ELA ERA FALSA
// ---------------------------------------------------------------------------
// Eu medi `mainPaddingBottom: 0px` com o dock fixo de 174 px na tela, e concluí
// que **o ultimo item ficaria atras do dock**.
//
// **Errado, e medido:**
//
//     scrollY 2180 = maxScroll 2180          rolou ate o FIM
//     ultimo item: base 546, dock comeca em 670
//     cobertoPor: 0        fraccaoCoberta: 0%       alcancavel: true
//
// **A 546 px de distancia do dock.** O espaco existe — e vem de:
//
//     L666: .desktop-shell {
//             padding: 0 0 calc(var(--mobile-player-height)
//                             + var(--mobile-nav-height)
//                             + env(safe-area-inset-bottom, 0px));
//           }
//
// > *Eu media o `<main>`, e o padding esta no `.desktop-shell`. Container
// > errado, conclusao errada.*
//
// ---------------------------------------------------------------------------
// E A PROPRIEDADE QUE IMPORTA
// ---------------------------------------------------------------------------
// **O espaco nao e um numero solto — ele e a SOMA das duas variaveis.** Se o
// dock crescer (e ele cresceu: 44 px em vez de 28 nos botoes), **o padding
// acompanha sozinho, porque le a mesma variavel.**
//
// **O que pode quebrar:** alguem trocar o `calc()` por um valor fixo. Ai o dock
// cresce, e o padding nao.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o espaco do fim e `calc()` das duas variaveis — e nao um numero fixo;
// 2. as variaveis existem e sao positivas;
// 3. o `--mobile-player-height` bate com a altura REAL do dock medida no
//    navegador (174 px), porque um desencontro de 1 px vira item cortado.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerCss = () => readFile(join(APP, 'styles.css'), 'utf8');
const semComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

test('as variaveis do dock e da nav existem', async () => {
  const css = semComentarios(await lerCss());

  const player = css.match(/--mobile-player-height:\s*(\d+)px/);
  const nav = css.match(/--mobile-nav-height:\s*(\d+)px/);

  assert.ok(player, 'falta a variavel `--mobile-player-height`');
  assert.ok(nav, 'falta a variavel `--mobile-nav-height`');

  assert.ok(Number(player[1]) >= 100,
    `--mobile-player-height=${player[1]}px — o dock medido tem 174`);
  assert.ok(Number(nav[1]) >= 40,
    `--mobile-nav-height=${nav[1]}px — a nav medida tem 46`);
});

test('o espaco no fim e a SOMA das variaveis, e nao um numero fixo', async () => {
  // =======================================================================
  // POR QUE `calc()` E NAO UM NUMERO
  // =======================================================================
  // **O dock cresceu nesta sessao:** os botoes passaram de 28 para 44 px.
  // Se o espaco no fim fosse `padding-bottom: 228px`, ele **nao acompanharia**.
  //
  // Com o `calc()`, **o padding le a mesma variavel que define o dock** — e os
  // dois crescem juntos.
  const css = semComentarios(await lerCss());

  // =======================================================================
  // HA DUAS REGRAS, E A DE CELULAR E A QUE IMPORTA
  // =======================================================================
  // MEDIDO: o `.desktop-shell` aparece DUAS vezes —
  //
  //     `.desktop-shell { ... padding: 8px 8px 102px; }`            desktop
  //     `.desktop-shell { display: block; padding: 0 0 calc(...); }` celular
  //
  // **A primeira versao deste teste pegou a de desktop e acusou valor fixo.**
  // *Ler a primeira regra e parar produz um falso positivo.*
  const todas = [...css.matchAll(/\.desktop-shell\s*\{[^}]*padding:[^;]*;/g)].map((m) => m[0]);
  assert.ok(todas.length >= 2,
    `o \`.desktop-shell\` tem ${todas.length} regra(s) de padding — esperado duas (desktop e celular)`);

  const comCalc = todas.filter((t) => /calc\(/.test(t));
  assert.ok(comCalc.length >= 1,
    'nenhuma regra do shell usa `calc()` — o espaco do dock virou numero fixo');

  const deCelular = comCalc[0];
  assert.match(deCelular, /--mobile-player-height/,
    'a regra do shell nao le a altura do dock');
  assert.match(deCelular, /--mobile-nav-height/,
    'a regra do shell nao le a altura da nav');
  assert.match(deCelular, /env\(safe-area-inset-bottom/,
    'a regra perdeu o `safe-area-inset-bottom` — no iPhone com barra, o ultimo item entra embaixo');
});

test('o `--mobile-player-height` bate com o dock de verdade', async () => {
  // =======================================================================
  // UM DESENCONTRO DE 1 PX VIRA UM ITEM CORTADO
  // =======================================================================
  // A variavel **nao e uma estimativa** — ela e o que o padding reserva. **Se
  // ela for menor que o dock real, o ultimo item fica parcialmente atras.**
  //
  // MEDIDO no navegador a 390 px, com o dock visivel: **174 px**.
  const css = semComentarios(await lerCss());
  const valor = Number(css.match(/--mobile-player-height:\s*(\d+)px/)[1]);

  assert.equal(valor, 174,
    `--mobile-player-height=${valor}px, e o dock medido no navegador tem 174. ` +
    'Se o dock mudou de tamanho, atualize a variavel — senao o fim da pagina fica cortado');

  // E o dock usa a mesma variavel no `min-height`.
  assert.match(css, /\.player-dock\s*\{[^}]*min-height:\s*calc\(var\(--mobile-player-height\)/,
    'o dock nao usa a propria variavel — os dois podem divergir sem ninguem notar');
});

test('as outras regras que dependem do dock tambem usam `calc()`', async () => {
  // O toast, o painel da fila, as letras e os palcos do YouTube/Spotify **ficam
  // acima do dock.** Se um deles tiver valor fixo, ele aparece atras do player.
  const css = semComentarios(await lerCss());

  const dependentes = [
    '.toast',
    '.queue-panel',
    '.lyrics-panel',
    '.youtube-stage',
  ];

  // **Cada um tem DUAS regras:** a base (desktop, valor fixo) e a de celular
  // (com `calc()`). O defeito seria a de celular perder o `calc()` — e nao a
  // base ter valor fixo, que e o correto no desktop.
  const fixos = [];
  for (const sel of dependentes) {
    const re = new RegExp(`${sel.replace('.', '\\.')}[^{]*\\{[^}]*bottom:[^;]*;`, 'g');
    const regras = [...css.matchAll(re)].map((m) => m[0]);
    if (regras.length === 0) continue;

    // A regra da faixa de celular e a que usa as variaveis.
    const deCelular = regras.filter((r) => /--mobile-player-height/.test(r));
    if (deCelular.length === 0) {
      fixos.push(`${sel}: nenhuma regra usa \`--mobile-player-height\` (${regras.length} regra(s) com valor fixo)`);
    }
  }

  assert.deepEqual(fixos, [],
    `elemento(s) com \`bottom\` fixo, que ficariam atras do dock:\n      ${fixos.join('\n      ')}`);
});
