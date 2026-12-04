import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

/** **Tira os comentarios, MANTENDO as linhas** — *para o numero nao mentir.* */
function semComentarios(texto) {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, " "));
}

// ===========================================================================
// O `(1)` DO OPERADOR — *o botao direito na playlist*
// ===========================================================================
// > ### ***"açoes do botao direito ao clicar em cima da playlist ainda nao abre
// > ### o menuzinho igual quando abrimos na biblioteca, mas por exemplo se
// > ### clicarmos ali com o botao direito seria interessante tipo **mudar nome,
// > ### apagar** ao clicar com o direito"***
//
// ***E o `#132`: o defeito NAO ERA «falta o menu».*** *Os dois sitios que
// ouviam `contextmenu` chamavam `openTrackMenu` — *o das **faixas*** — *e o
// cartao da playlist nao tinha nenhum.*
// ===========================================================================

test("o cartao da playlist ouve o `contextmenu` — e as curtidas NAO", () => {
  const app = semComentarios(readFileSync(join(RAIZ, "src", "app.js"), "utf8"));

  // **1. O cartao tem o handler** - *dentro do `cardDeLista`.*
  const card = app.slice(app.indexOf("function cardDeLista"));
  const fim = card.indexOf("\nfunction ", 10);
  const corpo = fim > 0 ? card.slice(0, fim) : card;
  assert.match(corpo, /addEventListener\(\s*["']contextmenu["']/,
    "o cartao da playlist deixou de ouvir o `contextmenu` — *e o botao direito " +
    "volta a nao abrir nada*");

  // **2. E ele chama o abridor CERTO** - *o das listas, e nao o das faixas.*
  assert.match(corpo, /abrirMenuDaPlaylist\(/,
    "o cartao deixou de chamar o `abrirMenuDaPlaylist`");

  // **3. E as CURTIDAS ficam de fora** - *pela mesma razao do cabecalho:
  // ninguem renomeia «Musicas curtidas».*
  assert.match(corpo, /if\s*\(\s*!curtidas\s*\)\s*\{?[\s\S]{0,200}?contextmenu/,
    "o handler do `contextmenu` deixou de estar sob `if (!curtidas)` — *e as " +
    "curtidas passam a ter um menu que a regra recusa*");
});

test("o menu das playlists traz RENOMEAR e APAGAR", () => {
  const app = semComentarios(readFileSync(join(RAIZ, "src", "app.js"), "utf8"));
  const fn = app.match(/function abrirMenuDaPlaylist\([\s\S]*?\n\}/);
  assert.ok(fn, "a `abrirMenuDaPlaylist` saiu do `app.js`");

  // **As duas accoes que ele pediu, pelo nome.**
  assert.match(fn[0], /Renomear/,
    "o menu perdeu o «Renomear» — *e e uma das duas coisas que ele pediu*");
  assert.match(fn[0], /[Aa]pagar/,
    "o menu perdeu o «Apagar» — *e e a outra das duas que ele pediu*");

  // **E ele REUSA o dialogo e a confirmacao** - *e nao inventa outros.*
  assert.match(fn[0], /abrirDialogoDeRenomear\(/,
    "o menu deixou de usar o dialogo de renomear que ja existe");
  assert.match(fn[0], /apagarComConfirmacao\(/,
    "o menu deixou de usar a confirmacao que diz o que se perde");
});

// ===========================================================================
// E O `#134`/`#135` — *UM caminho para abrir o menu, e nao dois*
// ===========================================================================
// ***MEDIDO em 23/10/2026:***
//
//     eu inventei `fecharMenuDeContexto` ....... ** e existe `closeTrackMenu` **
//     eu inventei `posicionarMenu` com `240`/`120`  ** e o `openTrackMenu` ja
//                                                    calculava a altura PELO
//                                                    CONTEUDO, e dava o `focus` **
//
// > ### ***"Logo o que impede a repeticao e este guarda: ***um** sitio que
// > ### poe os filhos, mede e foca — *e os dois menus a passar por ele."***
// ===========================================================================
test("ha UM caminho para abrir o menu — e os dois menus passam por ele", () => {
  const app = semComentarios(readFileSync(join(RAIZ, "src", "app.js"), "utf8"));

  // **1. O caminho existe** - *e faz as tres coisas.*
  const fn = app.match(/function abrirOMenuDeContexto\([\s\S]*?\n\}/);
  assert.ok(fn, "a `abrirOMenuDeContexto` saiu do `app.js`");
  assert.match(fn[0], /replaceChildren\(/, "ele deixou de por os filhos no menu");
  assert.match(fn[0], /\.focus\(\)/,
    "ele deixou de dar o `focus` — *e o menu deixa de funcionar pelo teclado*");

  // **2. E o calculo da altura e PELO CONTEUDO** - *e nao um numero inventado.*
  assert.match(fn[0], /clicaveis\s*\*/, "a altura deixou de ser calculada pelo conteudo");
  assert.doesNotMatch(fn[0], /innerHeight\s*-\s*\d{2,3}\s*\)/,
    "a posicao passou a usar um numero INVENTADO em vez da altura calculada");

  // **3. E NINGUEM posiciona o menu por fora dele.**
  //
  // =========================================================================
  // O `#136` — *o guarda reprovou, e as quatro escritas eram **legitimas***
  // =========================================================================
  // ***A 1a versao procurou `trackContextMenu.(style|hidden) =` no ficheiro
  // INTEIRO, e achou **quatro**:***
  //
  //     L1927  `trackContextMenu.hidden = true` .... ** o `closeTrackMenu` **  (*legitimo*)
  //     L2075  `// L2066 \`trackContextMenu.hidden = false\``  <<< ** um COMENTARIO **
  //     L2107  `trackContextMenu.hidden = false` ... ** dentro da `abrirOMenuDeContexto` **
  //     L2114  `trackContextMenu.style.left = …` ... ** dentro dela **
  //
  // > ### ***"Logo o guarda nao sabia **onde** a coisa deve estar — *e o `#128`
  // > ### outra vez: *«um guarda tem de saber **onde**, *e nao so que existe»."***
  //
  // ***E a correccao tem duas partes:***
  //
  //     1. ** o COMENTARIO sai primeiro **  ...... *a `L2075` e um `//`, e nao codigo*
  //     2. ** e o CAMINHO UNICO sai do texto **  *as tres de dentro sao ELE*
  //
  // > ### ***"E o que sobra — *o `hidden = true` do FECHO — *e legitimo, *e tem de
  // > ### continuar a passar."***
  //
  // ***E o `semComentarios()` ja devia ter tirado a `L2075`: *ela **comeca** por
  // `//`.* *Mas o `matchAll` corre sobre o `app` cru, *e nao sobre o `semComentarios`
  // — *e era isso o defeito.*
  // =========================================================================
  const caminho = fn[0];
  const soChamadas = app.replace(caminho, "");
  const writes = [
    ...soChamadas.matchAll(/trackContextMenu\.(?:style\.(?:left|top)|hidden)\s*=[^\n]*/g),
  ].map((m) => m[0].trim())
    // **E o FECHO passa** - *ele e o unico sitio legitimo fora do caminho.*
    .filter((l) => !/hidden\s*=\s*true/.test(l));
  assert.deepEqual(writes, [],
    "ha uma escrita direta na posicao/visibilidade do `trackContextMenu` FORA do " +
    `caminho unico:\n  ${writes.join("\n  ")}`);

  // **4. E os DOIS menus passam por ele** - *o das faixas e o das listas.*
  const chamadas = (app.match(/abrirOMenuDeContexto\(/g) ?? []).length;
  assert.ok(chamadas >= 3,
    `so ha ${chamadas - 1} chamadas a \`abrirOMenuDeContexto\` — *e sao **duas** ` +
    "(as faixas e as playlists)*");

  // **5. E o nome inventado nao voltou.**
  assert.doesNotMatch(app, /fecharMenuDeContexto|posicionarMenu/,
    "voltou um dos nomes INVENTADOS — *o ficheiro ja tem `closeTrackMenu`, e o " +
    "posicionamento vive na `abrirOMenuDeContexto`*");
});
