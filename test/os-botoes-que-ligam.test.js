import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

const lerHtml = () => readFileSync(join(RAIZ, "index.html"), "utf8");
const lerCss = () => readFileSync(join(RAIZ, "styles.css"), "utf8");

/** **Tira os comentarios, MANTENDO as linhas** — *para o numero nao mentir.* */
function semComentarios(texto) {
  return texto
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, " "));
}

// ===========================================================================
// A DEMANDA B DO OPERADOR — *«nao da pra saber se estao ativos»*
// ===========================================================================
// ***Ele escreveu DUAS vezes:***
//
// > ### ***"nao tem como saber se esta ativado nao tem mudança ao clicar"***
// > ### ***"alguns icones por exemplo da letra nao da pra saber se estao ativos
// > ### pois nao tem diferenciaçao de ativo ou desativo … sempre antes de dizer
// > ### que estaa tivo para nao lançar **ativo falso**"***
//
// ---------------------------------------------------------------------------
// O `#197`: *o defeito estava isolado em UM botao — *e isso foi MEDIDO*
// ---------------------------------------------------------------------------
// ***`sondas/os-botoes-ativos.py`, em 23/10/2026:*** ***`19` botoes com
// `aria-pressed`; *`18` mudavam de cor; *`1` nao mudava NADA — o `#lyrics-follow`.***
//
// ---------------------------------------------------------------------------
// E O `#170`: *a correccao tem de ser MEDIVEL, e nao so escrita*
// ---------------------------------------------------------------------------
// > ### ***"Logo este guarda nao testa a regra: *ele testa o **efeito** — *que e
// > ### o que o operador ve."***
// ===========================================================================

test("todo botao com `aria-pressed` tem regra que o pinte nos DOIS estados", () => {
  const html = semComentarios(lerHtml());
  const css = semComentarios(lerCss());

  // **1. Quem sao os botoes, e com que `id`, `class` e com que PAI.**
  const botoes = [...html.matchAll(/<button[^>]*aria-pressed[^>]*>/g)].map((m) => {
    const tag = m[0];
    const antes = html.slice(0, m.index);
    // **O pai e o ultimo `<div class="…">` aberto antes dele.**
    const pais = [...antes.matchAll(/<([a-z]+)[^>]*class="([^"]+)"/g)];
    const ultimo = pais.length ? pais[pais.length - 1] : null;
    return {
      id: (tag.match(/id="([^"]+)"/) ?? [])[1] ?? null,
      classes: ((tag.match(/class="([^"]+)"/) ?? [])[1] ?? "").split(/\s+/).filter(Boolean),
      paiClasses: ultimo ? ultimo[2].split(/\s+/).filter(Boolean) : [],
    };
  });

  assert.ok(botoes.length >= 15,
    `so ${botoes.length} botoes com \`aria-pressed\` — *o \`index.html\` mudou de forma?*`);

  // **2. E a prova NEGATIVA: todos tem `id`** — *senao a sonda do DOM nao os alcanca.*
  const semId = botoes.filter((b) => !b.id).length;
  assert.equal(semId, 0,
    `${semId} botao(oes) com \`aria-pressed\` sem \`id\` — *e a sonda do DOM so os ` +
    "alcanca por id*");

  // =========================================================================
  // O `#220` — *a regra pode ancorar no PAI, e nao no botao*
  // =========================================================================
  // ***MEDIDO em 23/10/2026, com o guarda a acusar DOIS botoes:***
  //
  //     #library-list-view  (classes: nenhuma)
  //     #library-grid-view  (classes: nenhuma)
  //
  // ***E a varredura do DOM dizia **MUDA** nos dois.***
  //
  // > ### ***"Logo o guarda era **falso-positivo** — *e a razao esta na `L1560`:*
  // > ### *a regra que os pinta e **`.library-view-switch button[aria-pressed]`**
  // > ### — *ancora no **PAI**, *e nao no botao."***
  //
  // > ### ***"E e o `#157` outra vez: *o `min-width` morava no **pai**; *e esta
  // > ### regra tambem."***
  //
  // > ### ***"E o `#221`: *um guarda que da **falso-positivo** mente para o lado
  // > ### pior — *faz-me corrigir o que esta certo."***
  //
  // ***Logo o guarda aprende a ver o pai, tal como a regra real.***
  // =========================================================================
  const pintado = (b) =>
    b.classes.some((c) => new RegExp(`\\.${c.replace(/[-]/g, "\\-")}\\[aria-pressed`).test(css))
    || new RegExp(`#${b.id}\\[aria-pressed`).test(css)
    // **E a forma do PAI:** *`.pai button[aria-pressed]`*
    || b.paiClasses.some((c) =>
      new RegExp(`\\.${c.replace(/[-]/g, "\\-")}\\s+[a-z]*\\[?[^,{]*\\[aria-pressed`).test(css)
      || new RegExp(`\\.${c.replace(/[-]/g, "\\-")}[^,{]*button\\[aria-pressed`).test(css));

  const orfaos = [];
  for (const b of botoes) {
    if (!pintado(b)) orfaos.push(`#${b.id}  (classes: ${b.classes.join(" ") || "nenhuma"})`);
  }

  assert.deepEqual(orfaos, [],
    "botao(oes) que ligam sem se ver — *o `aria-pressed` muda e o ecra nao*:\n  " +
    orfaos.join("\n  ") +
    "\n\n*Ou o botao ganha uma classe que ja tenha `[aria-pressed]` no CSS, ou ganha " +
    "a sua propria regra, ou o PAI ganha uma que o apanhe.*");
});

// ===========================================================================
// E O `#205`/`#206` — *o ligado NAO PODE parecer um `hover`*
// ===========================================================================
// ***O `:hover` ja faz `underline` + `color: var(--text)`.***
//
// > ### ***"Logo o estado tem de se ver **sem** o rato — *e por isso e o
// > ### **fundo**, *e nao o sublinhado."***
//
// ***E a regra do `.text-button` foi escrita com as DUAS marcas:***
// *fundo (`var(--highlight)`) e cor (`var(--brand)`).*
// ===========================================================================
test("o `.text-button` ligado tem FUNDO, e nao so cor", () => {
  const css = semComentarios(lerCss());

  const regra = css.match(/\.text-button\[aria-pressed="true"\]\s*\{([^}]*)\}/);
  assert.ok(regra, "a `.text-button[aria-pressed=\"true\"]` saiu do `styles.css`");

  const corpo = regra[1];
  assert.match(corpo, /background\s*:/,
    "a regra do `.text-button` ligado perdeu o `background` — *e sem fundo ela " +
    "confunde-se com o `:hover`, que tambem muda a cor*");
  assert.match(corpo, /color\s*:/,
    "a regra do `.text-button` ligado perdeu a `color`");

  // **E o `#lyrics-follow` tem de ser um `text-button`** - *senao a regra nao o apanha.*
  const html = semComentarios(lerHtml());
  const btn = html.match(/<button[^>]*id="lyrics-follow"[^>]*>/);
  assert.ok(btn, "o `#lyrics-follow` saiu do `index.html` — *e ele e o da foto 13*");
  assert.match(btn[0], /class="[^"]*text-button/,
    "o `#lyrics-follow` deixou de ser `text-button` — *e a regra que o pinta aponta " +
    "para essa classe*");
});
