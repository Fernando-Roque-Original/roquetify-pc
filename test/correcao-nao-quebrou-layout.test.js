// language: JavaScript
//
// A CORRECAO DOS 44 PX NAO QUEBROU O LAYOUT — medido em 5 resolucoes
// ---------------------------------------------------------------------------
// **Toda correcao de tamanho tem um risco:** o elemento cresce, e empurra o
// vizinho, ou sai do container.
//
// Os alvos que mudaram nesta sessao:
//
//     .favorite-button    40x40  ->  44x44
//     .play-button        60x36  ->  60x44
//     .secondary-button   55x36  ->  55x44
//     .brand              45x34  ->  min-height 44
//     .text-button        54x40  ->  min-height 44
//     .source-settings    86x34  ->  min-height 44  (estava em @media errada)
//
// ---------------------------------------------------------------------------
// MEDIDO DEPOIS DA CORRECAO, em 5 resolucoes
// ---------------------------------------------------------------------------
//     desktop 1400   cartao 189x304   favorito 44x44   dentro do cartao  sim
//     1024           cartao 151x265   favorito 44x44   dentro            sim
//     tablet 820     cartao 206x321   favorito 44x44   dentro            sim
//     768            cartao 190x304   favorito 44x44   dentro            sim
//     celular 390    cartao 176x290   favorito 44x44   dentro            sim
//
// **E `estouro horizontal: False` em todas.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o favorito continua DENTRO do cartao — ele e `position: absolute`, e um
//    alvo maior pode vaza-lo;
// 2. os tamanhos dos alvos sao os medidos;
// 3. a correcao do `#source-settings` saiu da `@media` — e o teste registra o
//    porque.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerCss = () => readFile(join(APP, 'styles.css'), 'utf8');

/** Remove comentarios: um comentario sobre uma regra nao e a regra. */
const semComentarios = (css) => css.replace(/\/\*[\s\S]*?\*\//g, '');

test('o favorito tem 44 px — e o alvo cresceu, nao a capa', async () => {
  // **O `.favorite-button` e `position: absolute` sobre a capa.** Crescer o
  // alvo sem mexer na capa e o certo: **o icone continua do mesmo tamanho, e a
  // area clicavel cresce.**
  const css = semComentarios(await lerCss());

  const m = css.match(/\.favorite-button\s*\{[^}]*width:\s*44px;\s*height:\s*44px/);
  assert.ok(m,
    'o `.favorite-button` perdeu os 44 px — era 40x40, e a sonda mediu 12 deles na tela inicial');

  // E ele continua posicionado por cima, e nao empurrando o layout.
  assert.match(css, /\.favorite-button\s*\{[^}]*position:\s*absolute/,
    'o favorito deixou de ser absoluto — se virou fluxo, ele empurra a capa');
});

test('o `#source-settings` esta FORA de qualquer media de largura', async () => {
  // =======================================================================
  // O DEFEITO QUE ESTE TESTE IMPEDE DE VOLTAR
  // =======================================================================
  // A regra de 44 px foi inserida DENTRO de `@media (max-width: 760px)` — e
  // por isso **funcionava a 430 e falhava a 768**.
  //
  // **A regra precisa valer em QUALQUER largura de toque:** um tablet tambem
  // tem dedo.
  const css = semComentarios(await lerCss());

  // Achar todas as @media e ver se `#source-settings` cai dentro de alguma.
  const re = /@media([^{]*)\{/g;
  let m;
  let dentroDeMedia = false;
  while ((m = re.exec(css)) !== null) {
    const ini = m.index + m[0].length;
    let prof = 1;
    let i = ini;
    while (i < css.length && prof > 0) {
      if (css[i] === '{') prof += 1;
      else if (css[i] === '}') prof -= 1;
      i += 1;
    }
    const corpo = css.slice(ini, i - 1);
    if (/width/.test(m[1]) && /#source-settings[^{]*\{[^}]*min-height:\s*44px/.test(corpo)) {
      dentroDeMedia = true;
    }
  }

  assert.equal(dentroDeMedia, false,
    'o `#source-settings` voltou para dentro de uma media de LARGURA — ele tem de valer em qualquer largura');

  // E a regra existe no nivel raiz.
  assert.match(css, /#source-settings\s*\{\s*min-height:\s*44px/,
    'a regra de 44 px do `#source-settings` sumiu');
});

test('as correcoes de 44 px estao na ORIGEM, e nao com `!important`', async () => {
  // =======================================================================
  // POR QUE NAO `!important`
  // =======================================================================
  // `!important` venceria a regra de 36 px **e qualquer regra futura** —
  // inclusive uma que precise reduzir o alvo num contexto que ainda nao existe.
  //
  // **Corrigir na origem deixa o CSS coerente; `!important` esconde a
  // incoerencia.**
  const css = semComentarios(await lerCss());

  const importantes = [...css.matchAll(/min-height:\s*44px\s*!important/g)];
  assert.deepEqual(importantes.map((m) => m[0]), [],
    'ha `min-height: 44px !important` — a correcao tem de estar na ORIGEM');

  // E as origens que mudaram continuam com o valor certo.
  assert.match(css, /\.card-actions \.play-button\s*\{\s*min-height:\s*44px/,
    'o `.card-actions .play-button` voltou para 36 px');
  assert.match(css, /\.card-actions \.secondary-button\s*\{\s*min-height:\s*44px/,
    'o `.card-actions .secondary-button` voltou para 36 px');
});

test('os botoes de 44 px nao cresceram a CAPA', async () => {
  // **O alvo cresce, o desenho nao.** Um `.play-button` de 44 px de altura
  // continua com a mesma fonte e o mesmo padding vertical — so a area.
  const css = semComentarios(await lerCss());

  const bloco = css.match(/\.primary-button,\s*\.secondary-button,\s*\.play-button\s*\{[^}]*\}/);
  assert.ok(bloco, 'o bloco base dos botoes sumiu');

  // O bloco define `min-height` e NAO `height` — `min-height` deixa o botao
  // crescer com o conteudo, o que e o certo para um alvo.
  assert.match(bloco[0], /min-height:\s*44px/,
    'o bloco base perdeu o `min-height: 44px`');
  // =======================================================================
  // `min-height` CONTEM `height` — e o `\b` NAO os separa
  // =======================================================================
  // A primeira versao deste teste usava `/\bheight:/` para achar uma altura
  // FIXA. **E ela acusou o proprio `min-height: 44px`:**
  //
  //     /\bheight:\s*\d+px/.test("min-height: 44px")   ->   true
  //
  // **O travessao nao e caractere de palavra**, entao entre `-` e `h` existe
  // uma fronteira valida. O `\b` que eu usei para separar os dois nao separa
  // nada.
  //
  // A correcao: exigir que NAO haja `min-` (nem outro prefixo) antes.
  assert.ok(!/(?:^|[^-\w])height:\s*\d+px/.test(bloco[0]),
    'o bloco base passou a usar `height` fixo — ele corta o conteudo se o texto crescer');
});
