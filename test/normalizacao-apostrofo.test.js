// language: JavaScript, file: normalizacao-apostrofo.test.js
//
// REGRESSAO DO DEFEITO RELATADO PELO OPERADOR
// ---------------------------------------------------------------------------
// "musica Fran's Cafe do froid ao procurar somente Frans Cafe aparece de
//  autores nada haver"
//
// Causa raiz (medida): `normalizar()` trocava pontuacao por ESPACO, entao o
// apostrofo de "Fran's Cafe" virava espaco ("fran s cafe") enquanto o usuario
// digita sem apostrofo ("frans cafe") — os dois nunca casavam.
//
// Efeito no rank: a faixa CERTA ficava em ULTIMO (identityScore=50) atras de
// um homonimo irrelevante (identityScore=470).
//
// Este arquivo trava a correcao nas DUAS normalizacoes. Elas sao copias
// deliberadas (rank.mjs roda no servidor, que nao importa search.js), e o
// autor documenta isso em rank.mjs:57-59 — por isso o teste cobre as duas e
// tambem verifica que elas CONCORDAM.

import { test } from "node:test";
import assert from "node:assert/strict";

import { normalizar } from "../src/rank.mjs";
import { normalizeText } from "../src/search.js";

// ---------------------------------------------------------------------------
// O CASO DO OPERADOR
// ---------------------------------------------------------------------------

test("apostrofo: o caso relatado -- 'Fran's Cafe' casa com 'Frans Cafe'", () => {
  assert.equal(
    normalizar("Fran's Cafe"),
    normalizar("Frans Cafe"),
    "rank.mjs: a faixa do catalogo precisa casar com o que o usuario digita"
  );
  assert.equal(
    normalizeText("Fran's Cafe"),
    normalizeText("Frans Cafe"),
    "search.js: mesma correcao na copia do catalogo local"
  );
});

test("apostrofo: os tres tipos aparecem em catalogo real e todos sao removidos", () => {
  const variantes = [
    "Fran's Cafe",       // reto U+0027
    "Fran\u2019s Cafe",  // curvo U+2019 (o que o Spotify costuma devolver)
    "Fran\u00b4s Cafe",  // agudo U+00B4, comum em digitacao PT
    "Fran`s Cafe",       // crase, aparece em teclado ABNT
  ];
  const esperado = "frans cafe";
  for (const v of variantes) {
    assert.equal(normalizar(v), esperado, `rank.mjs nao normalizou ${JSON.stringify(v)}`);
    assert.equal(normalizeText(v), esperado, `search.js nao normalizou ${JSON.stringify(v)}`);
  }
});

// ---------------------------------------------------------------------------
// O QUE NAO PODE REGREDIR
// ---------------------------------------------------------------------------
// A correcao remove apostrofo. Ela NAO deve mudar o tratamento de hifen, barra,
// ponto ou acento — esses ja funcionavam e mexer neles quebraria outros casos.

test("fronteira: hifen, barra e ponto continuam virando espaco", () => {
  assert.equal(normalizar("AC/DC"), "ac dc");
  assert.equal(normalizar("Rihanna - Umbrella"), "rihanna umbrella");
  assert.equal(normalizar("Rihanna-Umbrella"), "rihanna umbrella");
  assert.equal(normalizar("T.N.T."), "t n t");
});

test("fronteira: acento continua caindo pelo NFD", () => {
  assert.equal(normalizar("Beyonc\u00e9"), "beyonce");
  assert.equal(normalizar("Caf\u00e9"), "cafe");
  assert.equal(normalizar("Ac\u00fastico"), "acustico");
});

test("fronteira: caixa e espacos repetidos continuam normalizados", () => {
  assert.equal(normalizar("  THE   Weeknd  "), "the weeknd");
  assert.equal(normalizar("Deadmau5"), "deadmau5");
});

test("fronteira: entrada vazia ou nao-string nao quebra", () => {
  assert.equal(normalizar(""), "");
  assert.equal(normalizar(), "");
  assert.equal(normalizar(null), "");
  assert.equal(normalizar(undefined), "");
  assert.equal(normalizar(123), "123");
});

// ---------------------------------------------------------------------------
// AS DUAS COPIAS PRECISAM CONCORDAR
// ---------------------------------------------------------------------------
// Se divergirem, a deduplicacao (search.js:210) e a chave de cache (128)
// passam a discordar do ranking, e o mesmo item entra duas vezes.

test("as duas normalizacoes produzem o mesmo resultado", () => {
  const amostras = [
    "Fran's Cafe", "Fran\u2019s Cafe", "Frans Cafe", "AC/DC", "T.N.T.",
    "Beyonc\u00e9", "Beyonce", "Rihanna - Umbrella", "Rihanna-Umbrella",
    "Caf\u00e9  &  Bar", "50 Cent", "deadmau5", "The Weeknd",
    "Guns N' Roses", "Sweet Child O' Mine", "", "   ",
  ];
  for (const s of amostras) {
    assert.equal(
      normalizar(s),
      normalizeText(s),
      `divergencia em ${JSON.stringify(s)}: rank=${JSON.stringify(normalizar(s))} search=${JSON.stringify(normalizeText(s))}`
    );
  }
});

// ---------------------------------------------------------------------------
// IDEMPOTENCIA
// ---------------------------------------------------------------------------
// Normalizar duas vezes tem que dar o mesmo resultado. Sem isso, comparar um
// valor ja normalizado com um cru falha de forma imprevisivel.

test("normalizar e idempotente", () => {
  const amostras = ["Fran's Cafe", "AC/DC", "Beyonc\u00e9", "  THE Weeknd  "];
  for (const s of amostras) {
    const uma = normalizar(s);
    assert.equal(normalizar(uma), uma, `nao idempotente em ${JSON.stringify(s)}`);
  }
});
