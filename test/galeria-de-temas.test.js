/**
 * A GALERIA DE TEMAS — os oito, a previa, e o credito.
 *
 * ===========================================================================
 * E O DEFEITO QUE ISTO IMPEDE, medido em 22/10/2026
 * ===========================================================================
 * **Eu escrevi a galeria com as cores de cabeca, e ERREI SETE DAS OITO:**
 *
 *     tema          o que eu escrevi      o `theme.css` diz
 *     ------------------------------------------------------
 *     black ....... #000000              #000000         OK
 *     midnight .... #0a1220              **#0e1726**
 *     soft ........ #1a1a1c  (cinza)     **#141d2a**     azulado
 *     fluent ...... #1f1f1f              **#202024**
 *     galaxy ...... #0b0620              **#120a24**
 *     hazy ........ #161018  (escuro)    **#e8ecf2**     ***CLARO***
 *     retroblur ... #101418  (azul)      **#221a15**     ***MARROM***
 *
 * > ***E duas estavam erradas no OPOSTO:*** *o `hazy` e **claro**, e o
 * > `retroblur` e **marrom**.*
 *
 * ***Este teste existe para isso nao voltar a acontecer.***
 * *Ele le o `theme.css` de verdade e compara com o que a galeria promete - *e se
 * alguem mexer num tema e esquecer a previa, **a suite acusa.***
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  GALERIA_DE_TEMAS,
  TEMAS_DO_APP,
  TEMAS_DO_SPICETIFY,
  TEMAS_DO_ROQUETIFY,
  TEMAS_ASSIMILADOS,
  acharOTema,
  temasValidos,
} from "../src/galeria-de-temas.mjs";

const RAIZ = new URL("../", import.meta.url);
const CSS_DO_TEMA = readFileSync(new URL("src/theme.css", RAIZ), "utf8");
const CSS_BASE = readFileSync(new URL("styles.css", RAIZ), "utf8");

/** *As variaveis de um tema, lidas do `theme.css` de verdade.* */
function variaveisDe(id) {
  if (id === "dark") {
    // **O `dark` e o `:root` do `styles.css`** - *ele nao tem regra propria.*
    const bloco = CSS_BASE.match(/:root\s*\{([^}]*)\}/);
    return bloco ? pares(bloco[1]) : null;
  }
  const bloco = CSS_DO_TEMA.match(
    new RegExp(`html\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`)
  );
  return bloco ? pares(bloco[1]) : null;
}

function pares(corpo) {
  const saida = {};
  for (const [, nome, valor] of corpo.matchAll(/--([a-z-]+)\s*:\s*([^;]+)/g)) {
    saida[nome] = valor.trim().toLowerCase();
  }
  return saida;
}

// ===========================================================================
// ***E ESTE TESTE CONTAVA. Agora conta outra coisa.***
// ===========================================================================
// **MEDIDO em 22/10/2026:** *o operador pediu mais temas, e a galeria passou de
// **oito** para **doze** — *e este teste ficou vermelho, e estava CERTO.*
//
// > ***"Um teste que conta e um teste que envelhece — *e ele atualiza-se com a
// > mudanca, e nao se contorna."***
//
// ***E o que ele NAO pode perder:*** *a soma das partes tem de dar o todo, e os
// quatro novos sao um grupo proprio (`TEMAS_DO_ROQUETIFY`), com credito proprio.*
// ===========================================================================
test("a galeria tem os dezesseis temas", () => {
  assert.equal(GALERIA_DE_TEMAS.length, 16);
  assert.equal(TEMAS_DO_APP.length, 4);
  assert.equal(TEMAS_DO_SPICETIFY.length, 4);
  // **E os quatro do Roquetify sao o terceiro grupo** - *com credito proprio.*
  assert.equal(TEMAS_DO_ROQUETIFY.length, 4);
  // **E os quatro temas MIT assimilados sao o quarto grupo.**
  assert.equal(TEMAS_ASSIMILADOS.length, 4);
  assert.equal(
    TEMAS_DO_APP.length +
      TEMAS_DO_SPICETIFY.length +
      TEMAS_DO_ROQUETIFY.length +
      TEMAS_ASSIMILADOS.length,
    GALERIA_DE_TEMAS.length,
    "as partes tem de somar o todo"
  );
});

test("e os MESMOS dezesseis do theme-bootstrap", () => {
  // **A lista do bootstrap e a fonte unica** - e a galeria nao pode divergir.
  const bootstrap = readFileSync(new URL("src/theme-bootstrap.js", RAIZ), "utf8");
  const bloco = bootstrap.match(/const TEMAS = Object\.freeze\(\[([\s\S]*?)\]\)/);
  assert.ok(bloco, "nao achei a lista TEMAS no theme-bootstrap");
  const doBootstrap = [...bloco[1].matchAll(/"([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    GALERIA_DE_TEMAS.map((t) => t.id).sort(),
    doBootstrap.sort(),
    "a galeria e o theme-bootstrap discordam sobre quais temas existem"
  );
});

test("todo tema da galeria TEM regra no CSS", () => {
  for (const tema of GALERIA_DE_TEMAS) {
    const vars = variaveisDe(tema.id);
    assert.ok(vars, `o tema "${tema.id}" esta na galeria e nao tem regra no CSS`);
    assert.ok(vars.base, `o tema "${tema.id}" nao define --base`);
  }
});

/**
 * **E ESTE E O TESTE QUE PEGA O QUE EU FIZ.**
 *
 * *A previa promete tres cores; o CSS tem as cores de verdade.*
 * ***Se a previa mentir, o usuario escolhe um tema pela cor errada.***
 */
test("a PREVIA de cada tema e a cor de verdade do CSS", () => {
  for (const tema of GALERIA_DE_TEMAS) {
    const vars = variaveisDe(tema.id);
    const esperado = [vars.base, vars.raised, vars.highlight].map((c) =>
      (c ?? "").toLowerCase()
    );
    assert.deepEqual(
      tema.amostras.map((c) => c.toLowerCase()),
      esperado,
      `a previa de "${tema.id}" nao bate com o CSS (${
        tema.amostras.join(", ")
      } contra ${esperado.join(", ")})`
    );
  }
});

test("todo tema tem nome, origem e CREDITO", () => {
  for (const tema of GALERIA_DE_TEMAS) {
    assert.ok(tema.nome && tema.nome.length > 2, `"${tema.id}" sem nome`);
    assert.ok(tema.origem, `"${tema.id}" sem origem`);
    // **O operador pediu o credito, no item (9).**
    assert.ok(tema.credito, `"${tema.id}" sem credito do autor`);
  }
});

test("os portados do Spicetify dizem que sao dele, e com a licenca", () => {
  for (const tema of TEMAS_DO_SPICETIFY) {
    assert.match(tema.origem, /Spicetify/i);
    assert.match(tema.credito, /Spicetify/);
    // **A licenca tambem** - *MIT e o que permite o porte.*
    assert.match(tema.credito, /MIT/i);
  }
});

test("os quatro temas assimilados tem ids esperados e citam licenca MIT", () => {
  assert.deepEqual(
    TEMAS_ASSIMILADOS.map((t) => t.id),
    ["catppuccin", "dracula", "amethyst", "nord"]
  );
  for (const tema of TEMAS_ASSIMILADOS) {
    assert.match(tema.credito, /MIT/i, `"${tema.id}" deve citar licenca MIT no credito`);
  }
});

test("nenhum tema se repete, e cada id e unico", () => {
  const ids = GALERIA_DE_TEMAS.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length, "ha um id repetido na galeria");
});

test("o hazy e CLARO e o retroblur e MARROM", () => {
  // **As duas que eu errei no oposto** - *e agora ficam presas.*
  const hazy = acharOTema("hazy");
  const retro = acharOTema("retroblur");
  const claro = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return (r * 0.2126 + g * 0.7152 + b * 0.0722) / 255 > 0.6;
  };
  assert.ok(claro(hazy.amostras[0]), "o hazy devia ser claro");
  assert.ok(!claro(retro.amostras[0]), "o retroblur devia ser escuro");
  // **E o retroblur e quente** - *vermelho acima de azul.*
  const r = parseInt(retro.amostras[0].slice(1, 3), 16);
  const b = parseInt(retro.amostras[0].slice(5, 7), 16);
  assert.ok(r > b, "o retroblur devia ser marrom (quente), e nao azulado");
});

test("acharOTema devolve o tema certo, e null quando nao existe", () => {
  assert.equal(acharOTema("galaxy")?.nome, "Galaxy");
  assert.equal(acharOTema("nao-existe"), null);
});

test("temasValidos filtra pela lista do app", () => {
  // **A lista que o `theme-bootstrap` aceita.**
  const validos = temasValidos(["dark", "galaxy", "hazy"]);
  assert.deepEqual(
    validos.map((t) => t.id),
    ["dark", "galaxy", "hazy"]
  );
  // **E um id que nao existe na galeria simplesmente nao entra.**
  assert.deepEqual(temasValidos(["dark", "inventado"]).map((t) => t.id), ["dark"]);
  // **Sem lista, devolve tudo** - *e quem chama decide.*
  // **E "tudo" passou para `16`** - *os quatro temas MIT assimilados entram aqui tambem.*
  assert.equal(temasValidos(null).length, 16);
  // **E os quatro do Roquetify e os quatro assimilados SAO validos.**
  assert.deepEqual(
    temasValidos(["ocean", "wine", "paper", "mint"]).map((t) => t.id),
    ["ocean", "wine", "paper", "mint"]
  );
  assert.deepEqual(
    temasValidos(["catppuccin", "dracula", "amethyst", "nord"]).map((t) => t.id),
    ["catppuccin", "dracula", "amethyst", "nord"]
  );
});
