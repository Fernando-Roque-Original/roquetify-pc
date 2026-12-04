import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const HTML = join(RAIZ, "index.html");
const CSS = join(RAIZ, "styles.css");

function join(a, b) {
  return a.endsWith("/") || a.endsWith("\\") ? a + b : a + "/" + b;
}

// ===========================================================================
// O `#495` — *o `&nbsp;` que virou uma LINHA, *e nao um espaco*
// ===========================================================================
// ***MEDIDO em 23/10/2026, na FOTO 1 do operador («musicas curtidas estao
// deslinhadas»):***
//
//     `getComputedStyle(span).gridTemplateRows` = ** `18px 21px 15px` **
//        *as `18px` sao o `<strong>`, *as `15px` o `<small>` —
//        *e as **`21px` do MEIO sao o `&nbsp;`**
//
// > ### ***"E o `#492`: *numa `grid`, **cada filho E cada no de texto** vira
// > ### uma LINHA — *e o `&nbsp;` deixou de ser separacao *e passou a ser
// > ### **conteudo**."***
//
// > ### ***"E o `#495`: *o comentario do `L118` do `index.html` diz «O `&nbsp;`
// > ### garante a separacao mesmo se o CSS virar `flex`» — *e estava **certo**
// > ### quando foi escrito: *o `<span>` era `inline`."***
//
// > ### ***"E o `L806` (`.liked-shortcut > span:last-child { display: grid }`)
// > ### veio **depois** — *e o `&nbsp;` passou de **separacao** a **conteudo**."***
//
// ---------------------------------------------------------------------------
// A REGRA QUE ISTO ENSINA: *um `&nbsp;` entre filhos de uma `grid`/`flex` e um FILHO*
// ---------------------------------------------------------------------------
// > ### ***"E é a **terceira** vez hoje que uma correccao antiga produz um defeito
// > ### novo: *o `#181` (o id duplicado), *o `#282` (o tutorial), *e o `#495`."***
//
// ***Logo o guarda: *um `&nbsp;` **entre elementos** dentro de um contentor que o
// CSS torna `grid` ou `flex` *é uma linha a mais — *e tem de ser apanhado.***
// ===========================================================================
const CONTENTORES_GRELHA = [
  // **O caso medido, *e os irmaos com a mesma forma.**
  { seletor: ".liked-shortcut > span:last-child", motivo: "as curtidas da barra lateral" },
  { seletor: ".sidebar-favorite span", motivo: "as playlists da barra lateral" }
];

test("nenhum `&nbsp;` vive entre filhos de um contentor `grid`/`flex`", () => {
  const html = readFileSync(join(RAIZ, "index.html"), "utf8");
  const css = readFileSync(join(RAIZ, "styles.css"), "utf8");

  // **1. Quais contentores o CSS torna `grid` ou `flex`?**
  const grelhas = [];
  for (const c of CONTENTORES_GRELHA) {
    const re = new RegExp(
      c.seletor.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\s*\\{([^}]*)\\}", "g");
    let m;
    while ((m = re.exec(css)) !== null) {
      const display = /display:\s*(grid|flex)/.exec(m[1]);
      if (display) grelhas.push({ ...c, display: display[1] });
    }
  }

  assert.ok(grelhas.length >= 1,
    "nenhum contentor de grelha encontrado — *o guarda nao mediu nada*");

  // **2. E dentro deles, *ha `&nbsp;` entre elementos?**
  const achados = [];
  for (const g of grelhas) {
    // **O `&nbsp;` entre um `>` e um `<` *é o padrao perigoso.**
    const entre = /<\/[a-z]+>\s*&nbsp;\s*</gi;
    const linhas = html.split("\n");
    linhas.forEach((linha, i) => {
      if (!entre.test(linha)) return;
      entre.lastIndex = 0;
      achados.push(
        `index.html:${i + 1}  ${linha.trim().slice(0, 70)}\n` +
        `      e o \`${g.seletor}\` e \`display: ${g.display}\` (${g.motivo})`);
    });
  }

  assert.deepEqual(achados, [],
    "ha `&nbsp;` ENTRE elementos dentro de um contentor `grid`/`flex` — *e ali " +
    "ele nao e separacao: *e um FILHO, e vira uma linha a mais*:\n  " +
    achados.join("\n  "));
});
