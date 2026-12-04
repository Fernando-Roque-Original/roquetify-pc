/**
 * O TUTORIAL DO TEMA — e as variáveis que ele ensina TÊM de existir.
 *
 * ===========================================================================
 * E ESTE TESTE EXISTE PORQUE EU INVENTEI UMA DELAS
 * ===========================================================================
 * **MEDIDO em 22/10/2026:**
 *
 *     o tutorial listava 9 variaveis:
 *         --base · --raised · --highlight · --text · --subtext
 *         --muted · --brand · --line · **--shadow**
 *
 *     e o `:root` do `styles.css` tinha **8**:
 *         o `--shadow` **nao existe**
 *
 * ***E a sombra, no app, é `rgba(0,0,0,...)` escrita à mão nas regras** —
 * *não há variável nenhuma.*
 *
 * > ***E isto é pior do que um erro comum:*** *o tutorial **mandava** o usuário
 * > escrever `--shadow: …`, e ele não ia pintar **nada**.*
 * > *Um tutorial que ensina errado é pior do que não ter tutorial.*
 *
 * ---------------------------------------------------------------------------
 * E ESTE É O QUARTO "ESCREVI DE CABEÇA" DO DIA, e o mais sério
 * ---------------------------------------------------------------------------
 *     1. as cores da galeria ....... 7 das 8 erradas (o `hazy` e o `retroblur` ao contrario)
 *     2. o campo `fonte` do preset .. faria o app RECUSAR os oito
 *     3. as tags do preset .......... inventei `color` e `retro`
 *     **4. o `--shadow` do tutorial .. uma variavel que nao existe**
 *
 * > ***O primeiro foi pego por `grep`. O segundo e o terceiro, pelo `lerPreset`.***
 * > ***Este é pego por **este teste**, e a diferença é que agora está escrito.***
 *
 * ***A regra que fica:*** ***um texto que ensina código tem de ser verificado
 * contra o código.*** *Senão ele envelhece - e ensina errado em silêncio.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const RAIZ = new URL("../", import.meta.url);
const HTML = readFileSync(new URL("index.html", RAIZ), "utf8");
const CSS = readFileSync(new URL("styles.css", RAIZ), "utf8");

/** *As variáveis que o `:root` do `styles.css` define.* */
function asVariaveisDaRaiz() {
  const bloco = CSS.match(/:root\s*\{([^}]*)\}/);
  if (!bloco) return new Set();
  return new Set([...bloco[1].matchAll(/--([a-z-]+)\s*:/g)].map((m) => m[1]));
}

/** *O HTML do tutorial de criar tema.* */
function oTutorialDoTema() {
  const i = HTML.indexOf("Criar o seu próprio tema");
  assert.ok(i > 0, "nao achei o tutorial de criar tema no index.html");
  // **vai do `<details>` ate ao `</details>`**
  const inicio = HTML.lastIndexOf("<details", i);
  const fim = HTML.indexOf("</details>", i);
  assert.ok(inicio > 0 && fim > inicio, "nao consegui delimitar o tutorial");
  return HTML.slice(inicio, fim);
}

test("o tutorial de criar tema existe", () => {
  const texto = oTutorialDoTema();
  assert.match(texto, /data-theme=/, "o tutorial nao mostra o `data-theme`");
  assert.match(texto, /Parte 1/, "o tutorial nao tem as partes");
});

/**
 * **E ESTE E O TESTE QUE PEGA O `--shadow`.**
 */
test("TODA variavel que o tutorial ENSINA existe no CSS", () => {
  const texto = oTutorialDoTema();
  const ensinadas = [...texto.matchAll(/--([a-z-]+)/g)].map((m) => m[1]);
  assert.ok(ensinadas.length >= 8, `o tutorial so ensina ${ensinadas.length} variaveis`);

  const reais = asVariaveisDaRaiz();
  const inventadas = [...new Set(ensinadas)].filter((v) => !reais.has(v));

  assert.deepEqual(
    inventadas,
    [],
    `o tutorial ENSINA variavel(is) que nao existem no :root: ${inventadas.join(", ")}`
  );
});

test("e a LISTA e o BLOCO DE CODIGO ensinam as mesmas", () => {
  const texto = oTutorialDoTema();

  // **a lista (`<ul class="tutorial-lista">`)**
  const lista = texto.slice(
    texto.indexOf("tutorial-lista"),
    texto.indexOf("</ul>", texto.indexOf("tutorial-lista"))
  );
  const daLista = [...new Set([...lista.matchAll(/<code>--([a-z-]+)<\/code>/g)].map((m) => m[1]))];

  // **e o bloco de codigo (`<pre class="tutorial-codigo">`)**
  const codigo = texto.slice(
    texto.indexOf("tutorial-codigo"),
    texto.indexOf("</pre>", texto.indexOf("tutorial-codigo"))
  );
  const doCodigo = [...new Set([...codigo.matchAll(/--([a-z-]+)\s*:/g)].map((m) => m[1]))];

  assert.ok(daLista.length >= 8, `a lista so tem ${daLista.length} variaveis`);
  assert.deepEqual(
    doCodigo.sort(),
    daLista.sort(),
    "a lista e o bloco de codigo ensinam variaveis diferentes"
  );
});

test("o tutorial diz QUANTAS sao, e o numero bate com a lista", () => {
  const texto = oTutorialDoTema();
  // **"Estas sao as <strong>oito</strong> variaveis"**
  const m = texto.match(/as\s+<strong>([a-z]+)<\/strong>\s+variáveis/i);
  assert.ok(m, "o tutorial nao diz quantas variaveis sao");

  const porExtenso = { seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };
  const dito = porExtenso[m[1].toLowerCase()];
  assert.ok(dito, `nao sei ler o numero "${m[1]}"`);

  const lista = texto.slice(
    texto.indexOf("tutorial-lista"),
    texto.indexOf("</ul>", texto.indexOf("tutorial-lista"))
  );
  const contadas = [...new Set([...lista.matchAll(/<code>--([a-z-]+)<\/code>/g)].map((x) => x[1]))];

  assert.equal(
    dito,
    contadas.length,
    `o tutorial diz ${dito} e lista ${contadas.length}`
  );
});

/**
 * **E a nota que explica a sombra** - *porque tirar a variavel sem explicar
 * deixaria o usuario a procura-la.*
 */
test("o tutorial diz que a sombra NAO e uma variavel", () => {
  const texto = oTutorialDoTema();
  assert.match(texto, /A sombra não é uma\s+variável|sombra não é uma/, "o tutorial nao explica a sombra");
});

test("o bloco de codigo tem a FORMA que o CSS usa", () => {
  const texto = oTutorialDoTema();
  const codigo = texto.slice(texto.indexOf("tutorial-codigo"));
  // **`html[data-theme="..."] {`** - a mesma forma do `theme.css`
  assert.match(codigo, /html\[data-theme="[a-z-]+"\]\s*\{/, "o bloco nao mostra o seletor certo");
  // **e as variaveis com `:` e `;`**
  assert.match(codigo, /--base:\s*#[0-9a-f]{6};/i, "o bloco nao mostra um valor de cor valido");
});

test("o seletor do exemplo e um `data-theme` valido", () => {
  const texto = oTutorialDoTema();
  const m = texto.match(/html\[data-theme="([^"]+)"\]/);
  assert.ok(m, "nao achei o seletor de exemplo");
  // **so minusculas e hifens** - e o tutorial diz isso
  assert.match(m[1], /^[a-z][a-z0-9-]*$/, `"${m[1]}" nao e um id valido de tema`);
});
