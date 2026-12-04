/**
 * AS VARIAVEIS DO TEMA — *e o `#86`, o nome inventado que o fallback escondeu.*
 *
 * ===========================================================================
 * O DEFEITO, medido em 23/10/2026
 * ===========================================================================
 *
 * ***Eu escrevi, no cartao inclinado da imagem 2 do operador:***
 *
 *     transition: transform var(--motion-normal, .28s) var(--motion-ease);
 *
 * ***E as variaveis de movimento desta casa sao TRES:***
 *
 *     `--motion-fast` .... 150ms
 *     `--motion-panel` ... 180ms
 *     `--motion-ease` .... cubic-bezier(0.3, 0, 0, 1)
 *
 * > ### ***"Logo o `--motion-normal` NAO EXISTE — *e o fallback `.28s` **tapou**
 * > ### o erro."***
 *
 * ---------------------------------------------------------------------------
 * E O FALLBACK E O QUE TORNA ISTO PIOR QUE UM ERRO COMUM
 * ---------------------------------------------------------------------------
 * ***Um `var()` SEM valor de recurso deixa a propriedade invalida, e o browser
 * ignora-a — *e isso ve-se.***
 *
 * ***Com fallback, nao: *ele usa o numero solto, *e nada avisa.***
 *
 * > ### ***"Um fallback num `var()` e uma MORDAÇA: *cala o defeito — *e o
 * > ### defeito e precisamente o NOME."***
 *
 * ---------------------------------------------------------------------------
 * E A PRIMEIRA VERSAO DESTE TESTE ACUSOU **CINCO INOCENTES**
 * ---------------------------------------------------------------------------
 * *E um teste que acusa o inocente e um teste que se desliga.*
 *
 *     `--motion-normal` ... ** dentro de um COMENTARIO meu ** — *nao e codigo*
 *     `--x` ............... ** dentro de um comentario **
 *     `--mini-art` ........ *codigo real, mas o JS escreve-a*
 *     `--dock-height` ..... ** tem fallback: `var(--dock-height, 94px)` **
 *     `--accent` .......... ** tem fallback: `var(--accent, #6ea8fe)` **
 *     `--brand-foreground`  *o `src/theme-bootstrap.js` escreve-a — e o leitor
 *                           so olhava tres ficheiros, e nao esse*
 *
 * ***Logo a regua tinha TRES furos:***
 *
 *     1. ** lia os COMENTARIOS como se fossem codigo **
 *     2. ** so olhava tres ficheiros de JS ** — *e o `theme-bootstrap.js` ficava de fora*
 *     3. ** tratava o mesmo que o diferente: ** *uma `var(--x, algo)` **funciona**
 *        sem definicao — *e e defeito MENOR, nao erro*
 *
 * > ### ***"A prova negativa deste teste e ele proprio: *nasceu a acusar cinco
 * > ### inocentes, *e so depois de o corrigir e que ele passou a valer."***
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const CSS = readFileSync(join(RAIZ, "styles.css"), "utf8");

/**
 * **O CSS sem os comentarios.**
 *
 * ***FURO 1:*** *a primeira versao procurava `var(--motion-normal` no ficheiro
 * inteiro — *e o **meu proprio comentario** que explica o `#86` era lido como
 * uma declaracao.*
 */
function cssSemComentarios() {
  return CSS.replace(/\/\*[\s\S]*?\*\//g, (bloco) => bloco.replace(/[^\n]/g, " "));
}

/** **As variaveis DEFINIDAS no CSS** — *`--nome:` dentro de uma declaracao.* */
function definidasNoCss(css) {
  return new Set([...css.matchAll(/(?:^|[;{\s])(--[a-z0-9-]+)\s*:/gi)].map((m) => m[1]));
}

/**
 * **As variaveis ESCRITAS pelo JavaScript.**
 *
 * ***FURO 2:*** *a primeira versao lia tres ficheiros a mao — `app.js`,
 * `qol-ui.mjs` e `theme.mjs` — *e o `theme-bootstrap.js` escreve o
 * `--brand-foreground`, *e ficou de fora.*
 *
 * > ***"Ler uma LISTA de ficheiros e uma armadilha: *basta um novo para o teste
 * > ***"mentir por omissao."***
 */
function escritasPeloJs() {
  const achadas = new Set();
  const fontes = [];
  const recolhe = (dir) => {
    for (const nome of readdirSync(dir)) {
      if (nome === "node_modules" || nome.startsWith(".")) continue;
      const caminho = join(dir, nome);
      if (statSync(caminho).isDirectory()) recolhe(caminho);
      else if (/\.(js|mjs|html)$/.test(nome)) fontes.push(caminho);
    }
  };
  // **TODOS os ficheiros de `src/`, mais o `index.html` e o `sw.js`.**
  recolhe(join(RAIZ, "src"));
  for (const f of ["index.html", "sw.js"]) {
    try { fontes.push(join(RAIZ, f)); } catch { /* ausente: nao conta */ }
  }

  for (const caminho of fontes) {
    let texto;
    try { texto = readFileSync(caminho, "utf8"); } catch { continue; }
    // **Tira os comentarios: um nome citado num comentario nao e uma escrita.**
    const limpo = texto.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/^\s*\/\/.*$/gm, " ");
    // **`setProperty("--x")`** - *a forma canonica.*
    for (const m of limpo.matchAll(/setProperty\(\s*["'`](--[a-z0-9-]+)/gi)) achadas.add(m[1]);
    // **E um objeto `style` com a chave entre aspas** - *`{ "--x": valor }`.*
    for (const m of limpo.matchAll(/["'`](--[a-z0-9-]+)["'`]\s*:/gi)) achadas.add(m[1]);
    // **E a forma de template** - *`--x: ${valor}`.*
    for (const m of limpo.matchAll(/(--[a-z0-9-]+)\s*:\s*\$\{/gi)) achadas.add(m[1]);
  }
  return achadas;
}

/**
 * **Todas as USADAS no CSS, com fallback ou sem ele.**
 *
 * ***FURO 3:*** *uma `var(--x, algo)` **funciona** sem definicao — *porque o
 * fallback entra.* *Logo ela nao e o mesmo defeito que uma `var(--x)` seca, *e
 * o teste tem de as separar.*
 *
 *     COM fallback .... ** funciona, e fica nomeada **   (defeito menor)
 *     SEM fallback .... ** a propriedade e ignorada **    (defeito a serio)
 */
function usadas(css) {
  const comFallback = new Map();
  const semFallback = new Map();
  for (const m of css.matchAll(/var\(\s*(--[a-z0-9-]+)\s*(,)?/gi)) {
    const nome = m[1];
    const tem = Boolean(m[2]);
    const linha = css.slice(0, m.index).split("\n").length;
    const alvo = tem ? comFallback : semFallback;
    if (!alvo.has(nome)) alvo.set(nome, []);
    alvo.get(nome).push(linha);
  }
  return { comFallback, semFallback };
}

test("nenhuma variavel e usada SEM fallback e SEM definicao", () => {
  const css = cssSemComentarios();
  const definidas = definidasNoCss(css);
  const doJs = escritasPeloJs();
  const { semFallback } = usadas(css);

  const faltam = [];
  for (const [nome, linhas] of semFallback) {
    if (definidas.has(nome) || doJs.has(nome)) continue;
    faltam.push(`${nome}  (linhas ${linhas.slice(0, 4).join(", ")})`);
  }

  assert.deepEqual(faltam, [],
    "variaveis usadas SEM fallback e NUNCA definidas — *o browser ignora a " +
    "propriedade inteira:*\n  " + faltam.join("\n  "));
});

test("as variaveis que so vivem de fallback estao NOMEADAS", () => {
  // ***Este teste NAO falha: ele CONTA.*** *As que so funcionam porque o
  // fallback entra sao um sinal — *e o numero tem de ser conhecido, e nao
  // descoberto por acaso.*
  //
  // > ### ***"Uma variavel que so vive de fallback e uma variavel que
  // > ### provavelmente ja foi definida, *e alguem a apagou."***
  const css = cssSemComentarios();
  const definidas = definidasNoCss(css);
  const doJs = escritasPeloJs();
  const { comFallback } = usadas(css);

  const orfas = [...comFallback.keys()].filter((n) => !definidas.has(n) && !doJs.has(n));
  console.log(`    variaveis que so vivem de fallback: ${orfas.length}`);
  for (const n of orfas) console.log(`      ${n}`);
  assert.ok(orfas.length < 12,
    `demasiadas variaveis a viver de fallback (${orfas.length}) — *o tema esta a perder nomes*`);
});

test("as variaveis de MOVIMENTO sao tres, e o nome e o numero combinam", () => {
  // ***Este e o guarda do `#86`:*** *ele fixa os nomes que EXISTEM — *e assim um
  // `--motion-normal` inventado nao passa.*
  const css = cssSemComentarios();
  for (const nome of ["--motion-fast", "--motion-panel", "--motion-ease"]) {
    assert.match(css, new RegExp(`(?:^|[;{\\s])${nome}\\s*:`, "m"),
      `a variavel ${nome} desapareceu do \`styles.css\``);
  }
  // **E as duas de tempo sao milissegundos** - *e nao `s`, que seria 1000x mais lento.*
  assert.match(css, /--motion-fast\s*:\s*\d+ms/, "o `--motion-fast` tem de ser em `ms`");
  assert.match(css, /--motion-panel\s*:\s*\d+ms/, "o `--motion-panel` tem de ser em `ms`");
  // **E o nome inventado NAO existe** - *em codigo nenhum.*
  assert.doesNotMatch(css, /var\(\s*--motion-normal/,
    "o `--motion-normal` voltou: *as variaveis de movimento sao `fast`, `panel` e `ease`*");
});

// ===========================================================================
// 4. A IMAGEM 2 DO OPERADOR — *o cartao com a capa INCLINADA*
// ===========================================================================
// ***Ele escreveu:*** *«refs do switifty tambem tinha algo parecido com
// **foto 2 e 3**» — *e a imagem 2 e o cartao com a **capa inclinada (~-6°)** e
// **tracos nos cantos**.*
//
// ---------------------------------------------------------------------------
// E A REFERENCIA TEM TRES PECAS, e nao uma
// ---------------------------------------------------------------------------
//     1. ** a capa gira ** ......... `rotate(-6deg)`
//     2. ** os CANTOS tem tracos ** . o `::before`/`::after` e dois `inset`
//     3. ** e o cartao ACORDA ** .... ao rato o traco acende, e a capa ASSENTA
//
// > ***"Logo nao e «uma capa torta»: *e um CARTAO EMOLDUADO."***
//
// ---------------------------------------------------------------------------
// E O GUARDA EXISTE PORQUE O `segmentos` ME ENSINOU
// ---------------------------------------------------------------------------
// ***O equalizador de segmentos desapareceu em silencio DUAS vezes:***
// *no `?v=` desencontrado, e no `display: none`. *E nenhum teste o guardava.*
//
// > ***"Uma coisa que se ve e nao se testa volta a desaparecer — *e o proximo a
// > ### olhar para ela vai achar que nunca existiu."***
// ===========================================================================
test("o cartao tem a capa INCLINADA — o `-6deg` da imagem 2", () => {
  const css = cssSemComentarios();
  // **O giro, com um valor negativo** - *e nao `0deg`, que seria «alinhado».*
  assert.match(css, /--giro-da-capa\s*:\s*-\s*\d+(?:\.\d+)?deg/,
    "o `--giro-da-capa` desapareceu — *a capa da imagem 2 e INCLINADA*");
  // **E ele e APLICADO na capa** - *nao basta estar declarado.*
  assert.match(css, /\.album-card \.cover[\s\S]{0,220}?transform:\s*rotate\(var\(--giro-da-capa\)\)/,
    "o `rotate(var(--giro-da-capa))` saiu da capa do cartao — *a variavel existe e nao e usada*");
  // **E ao passar o rato ela ASSENTA** - *o `0deg` da referencia.*
  assert.match(css, /\.album-card:hover \.cover[\s\S]{0,200}?transform:\s*rotate\(\s*0deg\s*\)/,
    "a capa deixou de assentar ao rato — *e o `0deg` que faz o cartao acordar*");
});

test("o cartao toca os QUATRO cantos — e nao um contorno", () => {
  const css = cssSemComentarios();
  // ***O `::before`/`::after` dao DOIS cantos.*** *Os dois de baixo vao no
  // `box-shadow` com `inset`.*
  //
  // > ### ***"E o guarda conta-os: *um canto a menos e o cartao deixa de ser
  // > ### emoldurado, *e passa a ser um cartao com uma linha."***
  // **Os dois de CIMA** - *com `border-top` e um lado.*
  assert.match(css, /\.album-card::before[\s\S]{0,300}?border-top:\s*2px solid var\(--brand\)/,
    "o canto de cima a ESQUERDA saiu — *e ele que faz a moldura*");
  assert.match(css, /\.album-card::after[\s\S]{0,300}?border-top:\s*2px solid var\(--brand\)/,
    "o canto de cima a DIREITA saiu");
  assert.match(css, /\.album-card::after[\s\S]{0,300}?border-right:\s*2px solid var\(--brand\)/,
    "o canto de cima a DIREITA perdeu o `border-right`");
  // **E os dois de BAIXO, no `box-shadow`** - *com `inset`, e um por lado.*
  assert.match(css, /inset 18px -18px 0 -17px var\(--brand\)/,
    "o canto de baixo a ESQUERDA saiu — *os dois de baixo vivem no `box-shadow`*");
  assert.match(css, /inset -18px -18px 0 -17px var\(--brand\)/,
    "o canto de baixo a DIREITA saiu");
});

test("o cartao respeita `prefers-reduced-motion` — a capa nao gira", () => {
  // ***O `css-na-media-certa.test.js` obrigou esta `@media` a ser justificada*** —
  // *e a `29` esta la, com o motivo escrito.*
  //
  // > ### ***"Uma capa inclinada e DECORAÇAO — *e decoraçao e a primeira coisa a
  // > ### sair quando alguem pede menos movimento."***
  const css = cssSemComentarios();
  const bloco = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/g) ?? [];
  const temGuarda = bloco.some((b) => /\.album-card \.cover[\s\S]{0,80}?transform:\s*none/.test(b));
  assert.ok(temGuarda,
    "a guarda de movimento da capa saiu — *com movimento reduzido ela nao pode girar*");
});
