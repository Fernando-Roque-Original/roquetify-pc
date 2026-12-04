/**
 * AS VERSOES DOS RECURSOS — *e o `#77` da nona lista.*
 *
 * ===========================================================================
 * O DEFEITO QUE ISTO IMPEDE, medido em 23/10/2026
 * ===========================================================================
 *
 * ***O operador pediu o equalizador de segmentos, e o botao continuava a dizer
 * «Circular» — *como se o estilo novo nao existisse.***
 *
 * ***E existia: `ESTILOS` tinha os tres.***
 *
 * ---------------------------------------------------------------------------
 * E A CAUSA ERAM DOIS `import` PRESOS NUMA VERSAO ANTIGA
 * ---------------------------------------------------------------------------
 *
 *     `src/app.js` ................... `visualizador-desenho.mjs?` ** `v=3` **
 *     `sw.js` ........................ `visualizador-desenho.mjs?` ** `v=3` **
 *     `src/visualizador-preferencia` . `visualizador-desenho.mjs?` ** `v=1` **   <<< PRESO
 *     `src/visualizador-runtime.mjs` . `visualizador-desenho.mjs?` ** `v=1` **   <<< PRESO
 *
 * > ### ***"O browser trata `?v=1` e `?v=3` como **URLs diferentes** — *logo
 * > ### carrega o modulo **duas vezes**."***
 * > ### ***"E o `ESTILOS` que a tela lia era o **antigo**, com duas entradas."***
 *
 * ***E o `sondas/subir-a-versao.py` nao apanhava isto:*** *ele sobe o `?v=` nos
 * ficheiros que **conhece**, *e estes dois `import` internos ficavam de fora —
 * em silencio.*
 *
 * ---------------------------------------------------------------------------
 * A REGRA QUE ESTE TESTE GUARDA
 * ---------------------------------------------------------------------------
 * ***O MESMO recurso tem UMA versao, em TODOS os sitios que o citam.***
 *
 * > ### ***"Duas versoes do mesmo modulo nao dao erro: *dao **duas copias**, e
 * > ### metade do codigo a ler a copia velha."***
 *
 * **A PROVA NEGATIVA:** *este teste le os FICHEIROS. *Se um recurso for citado
 * por um URL construido em runtime — *concatenacao de strings, por exemplo — ele
 * nao o ve.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

// ***E o `fileURLToPath` e obrigatorio aqui:*** *o caminho deste projecto tem
// **espacos** (`03 - Projetos e Codigo`), *e o `URL.pathname` devolve-os como
// `%20` — *e o `readFileSync` procura um ficheiro que nao existe.*
const RAIZ = fileURLToPath(new URL("../", import.meta.url));

/**
 * **O que o teste compara, e o que ele NAO compara.**
 *
 * ***As `sondas/` sao INSTRUMENTOS, e nao o app.*** *Elas importam modulos por
 * conta propria, e um `?v=` diferente nelas **nao** parte o app — *parte a
 * **sonda**, que passa a medir um modulo que a app nao usa.*
 *
 * > ### ***"E isso e um defeito tambem — *mas e um defeito **noutro sitio**, e
 * > ### com outra correccao."***
 *
 * ***Logo este teste guarda os DOIS, com nomes diferentes:***
 *
 *     o APP ....... `index.html`, `sw.js`, `src/`, `server.mjs`, `electron/`
 *                  -> ** aqui uma divergencia e um defeito do app **
 *     as SONDAS ... `sondas/`, `test/`
 *                  -> ** aqui e um instrumento a medir outro modulo **
 */
const PASTAS_DO_APP = ["src", "electron"];
const FICHEIROS_DO_APP = ["index.html", "sw.js", "server.mjs"];

/** **Todos os ficheiros que podem citar um recurso com `?v=`.** */
function ficheirosDeFonte(dir, achados = []) {
  for (const nome of readdirSync(dir)) {
    if (nome === "node_modules" || nome === "backups" || nome === "prints" || nome.startsWith(".")) continue;
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) {
      ficheirosDeFonte(caminho, achados);
    } else if (/\.(js|mjs|html)$/.test(nome)) {
      achados.push(caminho);
    }
  }
  return achados;
}

function ehDoApp(caminho) {
  const rel = relative(RAIZ, caminho).replace(/\\/g, "/");
  if (FICHEIROS_DO_APP.includes(rel)) return true;
  return PASTAS_DO_APP.some((p) => rel.startsWith(p + "/"));
}

/** **Tira os comentarios, MANTENDO as linhas** — *para o numero nao mentir.* */
function semComentarios(texto) {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, " "));
}

/** **Todas as citacoes `algo.js?v=N`, com o ficheiro onde estao.** */
function citacoes() {
  const porRecurso = new Map();
  for (const f of ficheirosDeFonte(RAIZ)) {
    // =======================================================================
    // O `#125` — *o guarda lia os COMENTARIOS como se fossem codigo*
    // =======================================================================
    // ***E o que o denunciou foi um comentario que eu escrevi **nesta mesma
    // ronda**, a explicar o `#77`:***
    //
    //     // *`app.js` pedia `visualizador-desenho.mjs?v=6`*
    //                                     ^^^^^^^^^^^^^^^^^^^^^
    //     ** e o guarda acusou: «o app usa ?v=5 e este teste usa ?v=4» **
    //
    // > ### ***"O comentario existia para EXPLICAR o defeito — *e o guarda
    // > ### acusou o comentario de SER o defeito."***
    //
    // ***Logo os comentarios saem antes de procurar.***
    //
    // > ### ***"E e a TERCEIRA vez hoje que eu escrevo a ferramenta e depois
    // > ### nao a uso onde ela faz falta."***
    // =======================================================================
    const texto = semComentarios(readFileSync(f, "utf8"));
    const re = /([A-Za-z0-9_.-]+\.(?:mjs|js|css))\?v=(\d+)/g;
    let m;
    while ((m = re.exec(texto)) !== null) {
      const recurso = m[1];
      const versao = m[2];
      if (!porRecurso.has(recurso)) porRecurso.set(recurso, new Map());
      const onde = porRecurso.get(recurso);
      if (!onde.has(versao)) onde.set(versao, []);
      const rel = relative(RAIZ, f).replace(/\\/g, "/");
      if (!onde.get(versao).includes(rel)) onde.get(versao).push(rel);
    }
  }
  return porRecurso;
}

test("o APP cita cada recurso com UMA versao, e nao duas", () => {
  // ***Este e o defeito do `#77`:*** *`app.js` pedia `visualizador-desenho.mjs?v=6`
  // e o `runtime` pedia `?v=1` — *e o browser carregava **duas copias**.*
  const divergentes = [];
  for (const [recurso, versoes] of citacoes()) {
    if (versoes.size <= 1) continue;
    // **So as citacoes do APP contam para esta regra.**
    const doApp = [...versoes.entries()]
      .map(([v, onde]) => [v, onde.filter((o) => !o.startsWith("sondas/") && !o.startsWith("test/"))])
      .filter(([, onde]) => onde.length > 0);
    if (doApp.length <= 1) continue;
    const linhas = doApp.map(([v, onde]) => `  ?v=${v}  em ${onde.join(", ")}`);
    divergentes.push(`${recurso}\n${linhas.join("\n")}`);
  }

  assert.deepEqual(
    divergentes,
    [],
    "o APP cita o mesmo recurso com versoes diferentes — o browser carrega DUAS copias:\n" +
      divergentes.join("\n\n"),
  );
});

test("as SONDAS citam a MESMA versao que o app — senao medem outro modulo", () => {
  // ***Uma sonda que carrega `playlists.mjs?v=75` enquanto o app carrega `?v=75`
  // esta a medir um modulo DIFERENTE do que roda.***
  //
  // > ### ***"E o resultado e uma sonda que passa, e um app que falha — *ou o
  // > ### contrario."***
  const divergentes = [];
  for (const [recurso, versoes] of citacoes()) {
    if (versoes.size <= 1) continue;
    const doApp = [...versoes.entries()].filter(([, onde]) =>
      onde.some((o) => !o.startsWith("sondas/") && !o.startsWith("test/")));
    if (doApp.length !== 1) continue; // *se o proprio app diverge, o teste acima apanha.*
    const versaoDoApp = doApp[0][0];
    const dasSondas = [...versoes.entries()].filter(([v]) => v !== versaoDoApp);
    for (const [v, onde] of dasSondas) {
      divergentes.push(`${recurso}: o app usa ?v=${versaoDoApp} e ${onde.join(", ")} usa ?v=${v}`);
    }
  }
  assert.deepEqual(divergentes, [], "sondas a medir outro modulo:\n  " + divergentes.join("\n  "));
});

test("os recursos que o `sw.js` guarda em cache existem no disco", () => {
  // ***O `sw.js` lista os ficheiros do shell.*** *Se um caminho de lá apontar
  // para um ficheiro que nao existe, o `install` do service worker falha — *e
  // a app fica sem cache offline, *em silencio.*
  const sw = readFileSync(join(RAIZ, "sw.js"), "utf8");
  const faltam = [];
  const re = /["'](\.\/[^"']+?)(?:\?v=\d+)?["']/g;
  let m;
  while ((m = re.exec(sw)) !== null) {
    const caminho = m[1].replace(/^\.\//, "");
    try {
      statSync(join(RAIZ, caminho));
    } catch {
      faltam.push(caminho);
    }
  }
  assert.deepEqual(faltam, [], `o sw.js cita ficheiros que nao existem:\n  ${faltam.join("\n  ")}`);
});
