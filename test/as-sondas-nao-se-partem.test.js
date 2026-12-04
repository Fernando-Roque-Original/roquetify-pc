import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

// ===========================================================================
// O `**` DE MARKDOWN — *e as CINCO vezes que ele me mordeu em 23/10/2026*
// ===========================================================================
//     `#85`   o heredoc do PowerShell ....... *o `@"…"@` comeu os backticks*
//     `#138`  o `'''` dentro de um `f'''` ... *SyntaxError no Python*
//     `#187`  o `Set-Content -Encoding` ..... *releu UTF-8 como CP1252*
//     `#195`  o `**` em CODIGO JavaScript ... *SyntaxError: Unexpected token*
//     `#241`  o `**` em CODIGO numa `f-string` .. *SyntaxError no Python*
//
// > ### ***"E o que as torna caras: *rebentam **em silencio**. *O `SyntaxError`
// > ### aparece, *o `Select-Object` corta-o, *e a sonda devolve `NONE` — *que eu
// > ### leio como resposta."***
//
// ---------------------------------------------------------------------------
// E O `#250` A `#254`: *eu tentei fazer o guarda a MAO, e foram CINCO versoes*
// ---------------------------------------------------------------------------
// ***Cada versao reprovou por uma razao diferente, e **todas as cinco eram
// falsas**: ***
//
//     1. `/** ** … **/` ................ *comentario — *o JS aceita*
//     2. `'** nao ha botao'` ........... *string — *o JS aceita*
//     3. `f"   ** {x} ** "` ........... *texto dentro da `f-string` — *o Python aceita*
//     4. `{'** parado' if … }` ........ *string dentro das chaves — *o Python aceita*
//     5. o **docstring** da sonda ..... *e o `**` do MEU comentario de topo*
//
// > ### ***"E o `#250`: *o defeito real — o `#195` e o `#241` — **eu ja corrigi**,
// > ### *e eu estava a tentar descrever uma regra **geral** a partir de
// > ### **dois** casos."***
//
// > ### ***"E uma regra escrita a partir de dois casos **acusa os inocentes** —
// > ### *e acusou **cinco** vezes."***
//
// > ### ***"E o `#252`: *o meu proprio caso-de-teste do `#241` estava **errado**,
// > ### *e o teste apanhou-o."***
//
// ---------------------------------------------------------------------------
// A CURA: *nao descrever a linguagem — *CORRER O PARSER DELA*
// ---------------------------------------------------------------------------
// > ### ***"E é a licao que eu **ja tinha escrito** hoje: *«ler a logica nao e
// > ### correr a logica» (`#192`)."***
//
// > ### ***"E o `ast.parse` **e** o Python a ler, *e o `node --check` **e** o
// > ### Node a ler — *e eles apanham o `**` em codigo *sem eu o descrever."***
//
// ***Logo o guarda tem DUAS partes:***
//     1. ** o Python compila cada sonda **  (*`.py` -> `ast.parse`*)
//     2. ** e o JavaScript compila **        (*`.js`/`.mjs` do app -> `node --check`*)
//
// > ### ***"E uma delas ja teria apanhado os cinco defeitos, *e nenhuma acusa
// > ### os inocentes."***
// ===========================================================================

/** **Todos os ficheiros de um directorio, recursivamente.** */
function todosOsFicheiros(dir, extensoes) {
  const saida = [];
  const anda = (d) => {
    for (const nome of readdirSync(d)) {
      if (nome === "node_modules" || nome === ".git") continue;
      const caminho = join(d, nome);
      if (statSync(caminho).isDirectory()) anda(caminho);
      else if (extensoes.some((e) => nome.endsWith(e))) saida.push(caminho);
    }
  };
  anda(dir);
  return saida;
}

// ===========================================================================
// 1. O PYTHON COMPILA CADA SONDA
// ===========================================================================
// ***E é o proprio Python a dizer se ha um `SyntaxError` — *e nao eu a
// descrever o que é um comentario e o que nao é.***
//
// > ### ***"E o `#241` — o `**` dentro de uma `f-string` — *o `ast.parse`
// > ### apanha-o **sozinho**, *porque ele **é** o parser."***
// ===========================================================================
test("todas as sondas compilam em Python", () => {
  const sondas = todosOsFicheiros(join(RAIZ, "sondas"), [".py"]);
  assert.ok(sondas.length > 20,
    `so ${sondas.length} sondas — *o directorio mudou de forma?*`);

  const partidas = [];
  for (const caminho of sondas) {
    const rel = relative(RAIZ, caminho).replace(/\\/g, "/");
    const r = spawnSync("python", ["-c", "import ast,sys,io;ast.parse(io.open(sys.argv[1],encoding='utf-8').read())", caminho],
      { encoding: "utf-8", timeout: 20000 });
    if (r.status !== 0) {
      const erro = String(r.stderr || "").trim().split("\n").slice(-2).join(" | ");
      partidas.push(`${rel}  ->  ${erro.slice(0, 110)}`);
    }
  }

  assert.deepEqual(partidas, [],
    "sonda(s) que NAO compilam — *e uma sonda partida mede o vazio*:\n  " +
    partidas.join("\n  "));
});

// ===========================================================================
// 2. E O NODE COMPILA O QUE ENTRA NA SUITE
// ===========================================================================
// > ### ***"E o `#195` — o `**` no JavaScript — *o `node --check` apanha-o,
// > ### *e sem eu escrever uma linha de analise."***
//
// ***E a lista de ficheiros vem do proprio app: *o `index.html` diz quais sao.***
//
// ---------------------------------------------------------------------------
// O `#255` — *e eu escrevi `>= 3` a partir da MEMORIA, e o ficheiro tem **2***
// ---------------------------------------------------------------------------
// ***MEDIDO, ao correr:***
//
//     AssertionError: so 2 scripts no `index.html` — *o ficheiro mudou de forma?*
//
//     <script src="./src/theme-bootstrap.js?v=75">
//     <script type="module" src="./src/app.js?v=138">
//
// > ### ***"E é o `#255`: *eu escrevi o numero a partir de uma **suposicao**,
// > ### *e nao de uma **contagem**."***
//
// > ### ***"E é o erro ao contrario do `#250`: *la a regra era **larga** de mais
// > ### e acusava inocentes; *aqui é **estreita** de mais e acusa o ficheiro certo."***
//
// > ### ***"E os dois tem a mesma raiz: *um numero escrito da **memoria**."***
//
// ***E o minimo certo nao é `3` nem `2`: *é **`1`** — *porque o que o guarda
// protege é «os scripts do app compilam», *e nao «ha tres».***
// ===========================================================================
test("o `index.html` so carrega `.js` que compilam", () => {
  const html = readFileSync(join(RAIZ, "index.html"), "utf8");

  // **Os `<script src="…">` do HTML** - *e sao esses que o browser carrega.*
  const fontes = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)]
    .map((m) => m[1].split("?")[0].replace(/^\.\//, ""))
    .filter((f) => f.endsWith(".js") || f.endsWith(".mjs"));

  // **A prova negativa:** *zero scripts nao e «esta tudo bem» — *e «nao medi nada».*
  assert.ok(fontes.length >= 1,
    "o `index.html` nao carrega script nenhum — *e entao este guarda nao mediu nada*");

  const partidos = [];
  for (const fonte of fontes) {
    const caminho = join(RAIZ, fonte);
    const r = spawnSync("node", ["--check", caminho], { encoding: "utf-8", timeout: 20000 });
    if (r.status !== 0) {
      const erro = String(r.stderr || "").trim().split("\n").slice(-2).join(" | ");
      partidos.push(`${fonte}  ->  ${erro.slice(0, 110)}`);
    }
  }

  assert.deepEqual(partidos, [],
    "script(s) do `index.html` que NAO compilam — *e o browser recusa-os inteiros*:\n  " +
    partidos.join("\n  "));
});
