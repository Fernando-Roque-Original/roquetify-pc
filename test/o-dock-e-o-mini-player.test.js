/**
 * O DOCK E O MINI PLAYER — *e os `(1)` e `(5)` da nona lista.*
 *
 * ===========================================================================
 * O `(1)` — *«player desalinhado como o tempo da musica ali»*
 * ===========================================================================
 * ***Ele desenhou uma ELIPSE a volta do dock, e escreveu «como o TEMPO».***
 * *Logo nao era a largura: *era o **tempo**.*
 *
 * ---------------------------------------------------------------------------
 * E O DEFEITO ERA A COLUNA ERRADA
 * ---------------------------------------------------------------------------
 *     `.transport` tem `grid-template-columns: minmax(0, 1fr)`  -> ** UMA ** coluna
 *     e o `.timeline` dizia `grid-column: 2`                    -> uma coluna que NAO existe
 *     -> o grid criava a coluna IMPLICITA ** `276px` **, e a barra ia para la
 *
 * ***E ele disse o numero, medido:*** *o `.timeline` foi de `x 889` para `x 750`,
 * e o centro de `1099` para ** `960` ** — *o desvio caiu de ** `+139px` para `0` **.*
 *
 * > ### ***"E ele estava em DUAS regras — *o `#87` do dia, na forma de CSS:
 * > ### *duas ocorrencias, *e eu corrigi uma."***
 *
 * ===========================================================================
 * O `(5)` — *«mini player perdeu a capa da musica ficou minusculo»*
 * ===========================================================================
 *     DOCK NORMAL ... a capa ** 52x52 **   · o dock 1920x88
 *     MINI PLAYER ... a capa ** 17x17 **   · o dock 464x237   <<< o dock cresceu, a capa encolheu
 *     `grid-template-rows` = ** `17px 82px` **   <<< ** A LINHA 1 E 17px **
 *
 * ***A CAUSA:*** *`grid-template-columns: ** auto ** minmax(0,1fr)` — *a coluna 1
 * media o **conteudo**, *e o conteudo era a `<img>` com `max-height: 100%`:*
 * ***CIRCULAR*** — *e um ciclo assim resolve pelo **min-content**, *que e `17px`.*
 *
 * ***E A SEGUNDA CAUSA, so visivel depois:*** *QUATRO filhos num grid de DUAS
 * colunas, *todos com `grid-row: auto`. *E o `auto-placement` punha o texto na
 * **linha 2**.*
 *
 * ***MEDIDO DEPOIS:*** *a capa ** `17x17` -> `68x109` **, as linhas ** `17px 82px` -> `109px` **.*
 *
 * > ### ***"E o `auto` erra para os dois lados: *noutra tentativa deu `250px`
 * > ### (demasiado), *e aqui deu `17px` (de menos) — *porque ele nao tem
 * > ### tamanho, *e mede o que a imagem disser."***
 *
 * ===========================================================================
 * E ESTES GUARDAS EXISTEM PORQUE OS DOIS DEFEITOS NAO TINHAM TESTE
 * ===========================================================================
 * ***O `segmentos` desapareceu em silencio DUAS vezes, *e o cartao inclinado
 * estava na mesma situacao ate hoje.***
 *
 * > ### ***"Uma coisa que se ve e nao se testa volta a desaparecer — *e o
 * > ### proximo a olhar para ela vai achar que nunca existiu."***
 *
 * **A PROVA NEGATIVA:** *isto le TEXTO do CSS. *Nao prova que o tempo esta
 * centrado no ecra — *isso e a medida, no vivo.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const CSS = readFileSync(join(RAIZ, "styles.css"), "utf8");

/** **O CSS sem comentarios** - *um nome citado num comentario nao e uma regra.* */
const semComentarios = () => CSS.replace(/\/\*[\s\S]*?\*\//g, (b) => b.replace(/[^\n]/g, " "));

// ===========================================================================
// 1. O TEMPO NA COLUNA CERTA — *o `(1)`*
// ===========================================================================
test("o `.timeline` do dock NAO pede a coluna 2 — ela nao existe", () => {
  // ***Este e o `(1)`, na forma de guarda.*** *O `.transport` tem **uma**
  // coluna; *pedir a `2` faz o grid criar uma coluna implicita de `276px`,
  // e o tempo vai para la.*
  const css = semComentarios();

  // **Todas as regras que dao `display: grid` ao `.timeline` do dock** - *e sao
  // DUAS, e foi por isso que a correccao precisou de dois `edit`.*
  const regras = [...css.matchAll(/body:not\(\.is-mini-player\)\s*\.timeline\s*\{[^}]*\}/g)]
    .map((m) => m[0]);
  assert.ok(regras.length >= 2,
    `so achei ${regras.length} regra(s) do \`.timeline\` no dock — *eram duas*`);

  for (const regra of regras) {
    assert.doesNotMatch(regra, /grid-column:\s*2/,
      "uma regra do `.timeline` voltou a pedir a coluna 2 — *e o `.transport` so tem UMA coluna*\n" +
      regra.slice(0, 160));
  }
  // **E ela diz a coluna certa** - *para nao ficar sem nenhuma.*
  assert.ok(regras.every((r) => /grid-column:\s*1/.test(r)),
    "toda regra do `.timeline` no dock tem de dizer `grid-column: 1`");
});

test("o `.transport` do dock e `display: contents` — e por isso a coluna vem do PAI", () => {
  // =========================================================================
  // O `#100` — *eu supus que o `.transport` era o grid, e nao e*
  // =========================================================================
  // ***A guarda anterior procurava `grid-template-columns: minmax(0, 1fr)` no
  // `.transport`, e REPROVOU.*** *E ela estava certa em reprovar:*
  //
  //     L2190  `.transport` .................... `display: flex`
  //     L2292  `.transport` .................... `display: grid; columns: minmax(0, 1fr)`
  //     ** L3762  `body:not(.is-mini-player) .transport { display: contents }` **   <<< ESTA VENCE
  //
  // > ### ***"No dock o `.transport` e `display: contents`: *ele **desaparece**
  // > ### como caixa, *e os filhos vao para o grid do `player-dock`."***
  //
  // ***E e por isso que a coluna implicita nao vinha de la*** — *vinha do
  // `player-dock`, cujo `grid-template-columns` e `minmax(0,1fr) auto`.*
  // *E o `.timeline` com `grid-column: 2` ia para a coluna **`auto`** —*
  // *que media a **barra**, e nao o botao.*
  // =========================================================================
  const css = semComentarios();
  assert.match(css,
    /body:not\(\.is-mini-player\)\s*\.transport\s*\{\s*display:\s*contents\s*;?\s*\}/,
    "o `.transport` do dock deixou de ser `display: contents` — *e a coluna passa a vir dele*");

  // **E o PAI tem DUAS colunas** - *e e a `2` que recebe o tempo.*
  const dock = css.match(/body:not\(\.is-mini-player\)\s*\.player-dock\s*\{[^}]*\}/);
  assert.ok(dock, "nao achei o grid do `player-dock` no dock");
  assert.match(dock[0], /grid-template-columns:\s*minmax\(\s*0\s*,\s*1fr\s*\)\s*auto/,
    "o grid do `player-dock` mudou — *a coluna `auto` e a que media a barra*");
});

// ===========================================================================
// 2. A CAPA DO MINI PLAYER — *o `(5)`*
// ===========================================================================
test("a capa do mini player tem coluna FIXA — e a regra que VENCE e a ultima", () => {
  // =========================================================================
  // O `#101` — *o `auto` ainda esta no ficheiro, mas ja nao vence*
  // =========================================================================
  // ***Havia **duas** regras de colunas do `now-playing` no mini player:***
  //
  //     L4311  `body.is-mini-player .now-playing` ... ** `auto minmax(0, 1fr)` **
  //     L4766  `body.is-mini-player .now-playing` ... ** `68px minmax(0, 1fr) 32px` **   <<< VENCE
  //
  // > ### ***"Mesma especificidade, e a `L4766` vem depois: *ela vence, *e o
  // > ### `auto` da `L4311` e **codigo morto**."***
  //
  // ***E este teste mede a que VENCE*** — *porque a outra nao desenha nada.*
  // *Mas ele tambem **conta** as que ficaram para tras: *codigo morto nao e um
  // defeito, *e e um sinal.*
  //
  // > ### ***"Foi o `#101` do dia: *«duas ocorrencias, e eu vi uma» — *e agora
  // > ### ha um teste que as ve **todas**."***
  // =========================================================================
  const css = semComentarios();

  const regras = [...css.matchAll(/body\.is-mini-player\s*\.now-playing\s*\{[^}]*\}/g)]
    .map((m) => m[0])
    .filter((r) => /grid-template-columns/.test(r));
  assert.ok(regras.length > 0, "nao achei nenhuma regra de colunas do `now-playing`");

  // **A que vence e a ULTIMA** - *e essa e a que tem de ser fixa.*
  const vencedora = regras[regras.length - 1];
  assert.doesNotMatch(vencedora, /grid-template-columns:\s*auto\b/,
    "a regra que VENCE voltou ao `auto` — *e o `auto` mede a imagem, que mede a " +
    "coluna: *circular, e resolve em `17px`*\n" + vencedora.slice(0, 160));
  assert.match(vencedora, /grid-template-columns:\s*68px/,
    "a regra que vence tem de fixar a coluna da capa em `68px`");

  // **E as anteriores ficam CONTADAS** - *codigo morto nao desenha, mas engana.*
  const mortas = regras.slice(0, -1);
  console.log(`    regras de colunas do now-playing: ${regras.length}` +
    (mortas.length ? ` (${mortas.length} sem efeito: a ultima vence)` : ""));
});

test("a capa e o texto estao em CELULAS explicitas — nao no `auto-placement`", () => {
  // ***A SEGUNDA causa do `(5)`, *so visivel depois da primeira:***
  // *QUATRO filhos num grid de DUAS colunas, *todos com `grid-row: auto` —
  // *e o `auto-placement` punha o texto na **linha 2**, *e a capa sozinha na 1.*
  const css = semComentarios();

  const capa = css.match(/body\.is-mini-player\s*\.now-playing\s+#player-art\s*\{[^}]*\}/);
  assert.ok(capa, "a capa (`#player-art`) perdeu a regra dela no mini player");
  assert.match(capa[0], /grid-column:\s*1/, "a capa tem de dizer `grid-column: 1`");
  assert.match(capa[0], /grid-row:\s*1/, "a capa tem de dizer `grid-row: 1` — *e nao ficar no `auto`*");

  const texto = css.match(/body\.is-mini-player\s*\.now-playing\s+\.player-copy\s*\{[^}]*\}/);
  assert.ok(texto, "o texto (`.player-copy`) perdeu a regra dele no mini player");
  assert.match(texto[0], /grid-column:\s*2/, "o texto tem de dizer `grid-column: 2`");
  assert.match(texto[0], /grid-row:\s*1/, "o texto tem de dizer `grid-row: 1` — *na MESMA linha da capa*");
});

test("o `+` VOLTA ao mini player, e o coracao e que fica fora", () => {
  // =========================================================================
  // O `#113` — *a decisao MUDOU, e este teste guarda a nova*
  // =========================================================================
  // ***Na nona lista, o `(5)` foi corrigido escondendo os **dois** botoes:***
  //
  //     body.is-mini-player .now-playing #player-add-playlist,
  //     body.is-mini-player .now-playing #player-favorite { display: none }
  //
  // ***E o operador deu pela falta do `+`:***
  //
  // > ### ***"agora que vc tentou consertar, nem o `+` tem la e nem a capa antiga"***
  //
  // ***Mas o `+` nao era o problema: *o que estragava a grelha era a coluna
  // `auto` (o `#101`).*** *E o `+` ja vivia numa terceira coluna de `32px` no
  // dock (`L4766`).*
  //
  // > ### ***"Logo o certo nao e esconder: *e dar-lhe a terceira coluna — *e a
  // > ### grelha passa a ter `68px minmax(0,1fr) 32px`."***
  //
  // ***E o **coracao** continua fora:*** *no mini player o coracao do dock ja
  // existe, *e dois coracoes na mesma peca confundem.
  // =========================================================================
  const css = semComentarios();

  // **1. A grelha tem TRES colunas** - *a terceira e do `+`.*
  const regras = [...css.matchAll(/body\.is-mini-player\s*\.now-playing\s*\{[^}]*\}/g)]
    .map((m) => m[0])
    .filter((r) => /grid-template-columns/.test(r));
  const vencedora = regras[regras.length - 1];
  assert.match(vencedora, /grid-template-columns:\s*68px\s+minmax\(0,\s*1fr\)\s+32px/,
    "a grelha do mini player deixou de ter a terceira coluna de `32px` — " +
    "*e o `+` nao tem onde viver*");

  // **2. O `+` esta NA GRELHA, na celula `3/1`** - *e nao escondido.*
  const mais = css.match(/body\.is-mini-player\s*\.now-playing\s+#player-add-playlist\s*\{[^}]*\}/);
  assert.ok(mais, "o `+` (`#player-add-playlist`) perdeu a regra dele no mini player");
  assert.match(mais[0], /grid-column:\s*3/, "o `+` tem de estar na coluna `3`");
  assert.match(mais[0], /grid-row:\s*1/, "o `+` tem de estar na linha `1`, ao lado da capa");
  assert.doesNotMatch(mais[0], /display:\s*none/,
    "o `+` voltou a ser escondido — *e o operador pediu-o de volta*");

  // **3. E o CORACAO continua fora** - *e de proposito.*
  const coracao = css.match(/body\.is-mini-player\s*\.now-playing\s+#player-favorite\s*\{[^}]*\}/);
  assert.ok(coracao, "a regra do coracao no mini player saiu");
  assert.match(coracao[0], /display:\s*none/,
    "o coracao tem de continuar `display: none` — *o coracao do dock ja existe*");
  // **E ele NAO pode voltar a esconder o `+`** - *que era a regra antiga.*
  assert.doesNotMatch(css,
    /#player-add-playlist,\s*\n?body\.is-mini-player\s*\.now-playing\s+#player-favorite\s*\{[^}]*display:\s*none/,
    "a regra ANTIGA voltou: *ela esconde os DOIS botoes numa lista so*");
});
