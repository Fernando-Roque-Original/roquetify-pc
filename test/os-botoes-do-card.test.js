/**
 * OS BOTOES DO CARD — *e o defeito que a ALTURA nao apanha.*
 *
 * ===========================================================================
 * MEDIDO em 22/10/2026, com a Biblioteca em modo GRADE
 * ===========================================================================
 *
 * ***Os tres botoes do card estavam DESIGUAIS:***
 *
 *     «Ouvir» ............ ** 81x34 **   y 1167
 *     «Remover download» . ** 86x42 **   y ** 1163 **
 *     o `⋯` .............. ** 81x34 **   y 1167
 *     ** alinhados: false **
 *
 * ***E por baixo havia dois defeitos, com causas diferentes:***
 *
 *     1. o `⋯` era um `.icon-button` de ** `32x32` FIXOS ** - *e um `height` fixo
 *        vence um `min-height`: *ele ficava mais baixo que os irmaos.*
 *     2. e o «Remover download» ** partia em DUAS linhas ** - *porque o texto
 *        dele precisa de `153px` e o `flex: 1` dava-lhe `104`.*
 *
 * ---------------------------------------------------------------------------
 * E O ERRO `#70` — *que e a razao deste teste existir*
 * ---------------------------------------------------------------------------
 * ***Eu tentei apanhar a quebra pela ALTURA, e ela nao a apanha.***
 *
 *     duas linhas de `21px` somam `42px` - *e o botao tem `42`.*
 *     -> ** a altura NAO distingue uma linha de duas **
 *
 * > ### ***"E o PRINT mostrou-me a quebra duas rondas antes, *e a minha propria
 * > ### medida disse-me que nao havia nada - *e eu acreditei na medida."***
 *
 * ***A medida certa sao as CAIXAS DE LINHA:***
 *
 *     var rg = document.createRange(); rg.selectNodeContents(no);
 *     rg.getClientRects().length        // -> 2, para o «Remover download»
 *
 * ***Este teste fixa a REGRA no CSS, porque o `node --test` nao corre um browser:
 * ele nao pode contar caixas de linha.*** *Mas pode garantir que as tres
 * condicoes que fazem a quebra impossivel estao escritas.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const RAIZ = new URL("../", import.meta.url);
const STYLES = readFileSync(new URL("styles.css", RAIZ), "utf8");

/** **Tira os comentarios** - *o CSS cita o defeito num deles, e um teste que le
 * comentarios mede a prosa.* */
const limpo = STYLES.replace(/\/\*[\s\S]*?\*\//g, "");

/** **O corpo de todas as regras cujo selector contem a string dada.** */
function regrasCom(seletor) {
  const achadas = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(limpo)) !== null) {
    const sel = m[1].split("\n").pop().trim();
    if (sel.includes(seletor)) achadas.push({ seletor: sel, corpo: m[2] });
  }
  return achadas;
}

test("os botoes da grade nao quebram em duas linhas", () => {
  // ***O «Remover download» precisa de `153px` (texto `137` + padding `16`),
  // e o `flex: 1` dava-lhe `104` — *e ele partia.***
  //
  // **A defesa e o `white-space: nowrap`** - *o filho da regra da grade que
  // governa os botoes da fila.*
  const daGrade = regrasCom(".library-list.is-grid .library-row-actions button");
  assert.ok(daGrade.length > 0, "nao ha regra para os botoes da fila na grade");

  const temNowrap = daGrade.some((r) => /white-space\s*:\s*nowrap/.test(r.corpo));
  assert.ok(
    temNowrap,
    "os botoes da grade precisam de `white-space: nowrap` — " +
      "sem ele o rotulo longo parte em duas linhas, e a altura NAO o denuncia",
  );

  // **E o `flex` NAO pode ser `1`** - *porque o `1` da a todos a mesma largura,
  // e o do meio precisa de mais.*
  const comFlexUm = daGrade.some((r) => /flex\s*:\s*1(\s|;|$)/.test(r.corpo));
  assert.ok(
    !comFlexUm,
    "`flex: 1` da a mesma largura aos tres — mas o «Remover download» precisa de `153` " +
      "e o «Ouvir» de `57`: com larguras iguais o do meio quebra",
  );
});

test("o botao de menu do card nao estica nem fica mais baixo", () => {
  // ***O `⋯` e um `.track-more`*** - *e NAO um `.icon-button`: foi esse o erro
  // `#66`, e a regra escrita com o nome errado nunca o apanhou.*
  const regras = regrasCom(".library-list.is-grid .library-row-actions .track-more");
  assert.ok(regras.length > 0, "o `⋯` da grade precisa de regra propria (a classe e `track-more`)");

  const corpo = regras.map((r) => r.corpo).join(" ");
  // **Quadrado, e sem esticar.**
  assert.match(corpo, /flex\s*:\s*none/, "o `⋯` nao pode esticar: ele e um quadrado, nao uma barra");
  assert.match(corpo, /width\s*:\s*42px/, "o `⋯` tem a largura da altura da fila");

  // ***E `min-height` sozinho NAO chega*** - *porque o `.icon-button` traz um
  // `height: 32px` FIXO (`L611`), *e um `height` fixo vence um `min-height`.*
  //
  // > ### ***"Logo tem de ser `height: 42px` **explicito**."***
  //
  // -----------------------------------------------------------------------
  // E O ERRO `#72` — *a regex casava dentro de `min-height`*
  // -----------------------------------------------------------------------
  // ***Eu escrevi `/height\s*:\s*42px/`, e ela **casa dentro de**
  // `min-height: 42px` — *porque `height` e um SUFIXO de `min-height`.***
  //
  //     `min-height: 42px; padding: 0;`   ->  o `/height\s*:\s*42px/` **encontra**
  //
  // ***Logo o teste passava com o `height` removido — *e nao guardava nada.***
  // *E e o **mesmo** erro do `#70`: *uma verificacao que nao distingue os dois
  // casos.*
  //
  // **A correcao e ancorar: `(^|[;\s])height:`** - *para que o `min-` nao conte.*
  assert.match(
    corpo.replace(/\s+/g, " "),
    /(?:^|[;\s])height\s*:\s*42px/,
    "precisa de `height: 42px` EXPLICITO: um `min-height` sozinho perde para o `height: 32px` do `.icon-button`",
  );
  // **E o `min-height` sozinho tem de REPROVAR** - *e esta e a assercao que o
  // prova: sem o `height` explicito, o corpo nao pode satisfazer o teste.*
  assert.ok(
    /(?:^|[;\s])height\s*:\s*42px/.test(corpo.replace(/\s+/g, " ")),
    "o `⋯` nao pode depender so do `min-height`",
  );
});

test("a classe do botao de menu e `track-more`, e nao um nome inventado", () => {
  // ***Este teste existe por causa do erro `#66`:*** *escrevi `.icon-button`
  // tres vezes, e a classe e `track-more` — *e esta escrita no `app.js`.*
  const app = readFileSync(new URL("src/app.js", RAIZ), "utf8");
  assert.match(
    app,
    /className\s*=\s*["'`][^"'`]*track-more/,
    "o `app.js` tem de criar o botao com a classe `track-more` — é o nome que o CSS usa",
  );
});
