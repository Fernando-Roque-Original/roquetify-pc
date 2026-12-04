// ===========================================================================
// O `ResizeObserver` NAO E' UM INSTRUMENTO NESTA APP
// ===========================================================================
// ***MEDIDO em 2026-10-26, na app a correr, com o CDP:***
//
//     janela 1920 ..... a caixa do canvas mede 475 px
//     janela 1180 ..... a caixa do canvas mede 414 px    <- mudou mesmo
//     janela  900 ..... a caixa do canvas mede 322 px    <- mudou mesmo
//     limpo   1920 .... a caixa do canvas mede 475 px    <- voltou
//
//     disparos do `ResizeObserver` ... ** 0 ** em todos os quatro.
//
// ***E nao e' um observador avariado: sao DOIS.*** *Um no canvas, e uma
// testemunha independente no `<html>` — **nem a testemunha disparou.***
//
// *A hipotese do compositor foi testada e **caiu**:* *com o
// `Emulation.setDeviceMetricsOverride` a forcar metricas diferentes, o
// observador continuou a zero.*
//
// ---------------------------------------------------------------------------
// A CONSEQUENCIA — *e ela ve-se no ecra*
// ---------------------------------------------------------------------------
// ***O recorte ondulado da capa e' calculado a partir do tamanho dela, e o
// unico gatilho do recalculo e' um `ResizeObserver`.*** *Logo ele fica
// congelado no primeiro tamanho medido:*
//
//     o aro mede ..... 389 px   ->  o `path` desenha ate' 472,79
//     o aro mede ..... 339 px   ->  o `path` desenha ate' 472,79   (igual)
//     o aro mede ..... 264 px   ->  o `path` desenha ate' 472,79   (igual)
//
// > ### ***"O recorte esta' desenhado para um circulo de 475 px e aplicado a
// > ### um elemento de 264. A onda deixa de ser uma onda."***
//
// ***E o buffer do canvas fica no tamanho de fabrica — `300x150` — com a
// caixa a medir `475x475`.*** *A onda e' desenhada a `300 px` e esticada a
// `475`, e **e' isso que o operador chama "pixelado".***
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE GUARDA
// ---------------------------------------------------------------------------
// *Ele nao pode correr o browser — e' um teste de `node`.* *O que ele guarda
// e' a **regra**: **nenhum caminho que precise de reagir a uma mudanca de
// tamanho pode depender so' do `ResizeObserver`.*** *Tem de haver um gatilho
// que nao dependa dele.*
// ===========================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const aqui = dirname(fileURLToPath(import.meta.url));
const raiz = join(aqui, "..");
const ler = (p) => readFileSync(join(raiz, p), "utf8");

/** *Os dois consumidores do `ResizeObserver` na app.* */
const CONSUMIDORES = [
  { nome: "o recorte da capa", gatilho: "aplicarORecorteDaCapa" },
  { nome: "o buffer do canvas", gatilho: "aplicarAsMedidasDoDisco" },
];

test("o `ResizeObserver` continua a ser a unica porta destes consumidores", () => {
  const app = ler("src/app.js");
  for (const c of CONSUMIDORES) {
    const chamadas = app.split(c.gatilho).length - 1;
    // *A definicao, mais as chamadas. Se houver so' a definicao, morreu tudo.*
    assert.ok(
      chamadas >= 2,
      `o gatilho \`${c.gatilho}\` (${c.nome}) so' aparece ${chamadas} vez(es) ` +
        "— *se for so' a definicao, ninguem o chama.*",
    );
  }
});

test("ha' um gatilho de tamanho que NAO passa pelo `ResizeObserver`", () => {
  const app = ler("src/app.js");
  // ***A REGRA.*** *O `window.resize` e' o caminho que funciona nesta app —
  // *ele e' entregue pelo evento, e nao pelos frames do compositor.*
  //
  // *Este teste falha enquanto a app nao tiver, para estes dois consumidores,
  // um gatilho que nao dependa do `ResizeObserver`.* *E' de proposito: ele
  // marca o trabalho por fazer, e nao o trabalho feito.*
  const temResizeDaJanela = /window\.addEventListener\(\s*["']resize["']/.test(app);
  assert.ok(
    temResizeDaJanela,
    "*a app nao tem um `window.addEventListener('resize')` — " +
      "*e o `ResizeObserver` esta' inerte, logo nao ha' gatilho nenhum.*",
  );

  // *E o gatilho da janela tem de CHEGAR aos consumidores.*
  // ***#192:*** *uma correcao que nao chega ao ponto de chamada nao e' correcao.*
  //
  // ***E cuidado com o instrumento:*** *a app tem **TREZ** `resize` da janela
  // (`aplicarFaixaDoMini`, o `closeTrackMenu`, e o do tamanho).* **Procurar
  // so' o primeiro — que foi o erro desta sonda na primeira versao — dava
  // `false` com a correcao ja' feita.** *E' a mesma armadilha do
  // `_o-embalar-chega-ao-ponto-de-chamada.py`: procurar para tras a partir do
  // sitio errado.*
  // =========================================================================
  // ***AS TRES VERSOES ANTERIORES DESTE TESTE ESTAVAM ERRADAS — e vale a pena
  // escrever por que, porque o defeito era sempre o mesmo.***
  // =========================================================================
  //
  //     (1) procurou o primeiro `addEventListener("resize")` ...... existe TREZ
  //     (2) seguiu um nivel de indirecao, mas procurando `nome(`  ... o `resize`
  //         *passa a funcao por REFERENCIA, sem parênteses*
  //     (3) idem, com mais um nome ............................... igual
  //
  // *Nas tres, `aplicarORecorteDaCapa=false`, **com a correcao ja' feita e
  // verificada** — o corpo de `refazerOQueDependeDoTamanho` contem os dois.*
  //
  // > ### ***"Procurar padroes de texto num ficheiro que eu proprio escrevi e'
  // > ### um instrumento que se engana — *e enganou-se tres vezes seguidas,
  // > ### do mesmo modo."***
  //
  // ***Logo o teste nao procura padroes: ele segue o SEGUNDO ARGUMENTO do
  // `addEventListener`, que e' um nome, e vai buscar o corpo DESSA funcao.***
  // *Um nome e' um facto; um padrao e' uma aposta.*
  // =========================================================================
  const resizes = [...app.matchAll(
    /window\.addEventListener\(\s*["']resize["']\s*,\s*([A-Za-z_$][\w$]*)/g,
  )].map((m) => m[1]);

  // *O corpo de uma funcao pelo nome — por `function nome(` ou `const nome = (`.*
  const corpoDe = (nome) => {
    const i = app.search(new RegExp(`function\\s+${nome}\\s*\\(`));
    if (i >= 0) return app.slice(i, i + 3000);
    const j = app.search(new RegExp(`(?:const|let|var)\\s+${nome}\\s*=`));
    return j < 0 ? "" : app.slice(j, j + 3000);
  };

  const alcanca = resizes.some((nome) =>
    CONSUMIDORES.every((c) => corpoDe(nome).includes(c.gatilho)),
  );
  assert.ok(
    alcanca,
    `*ha' ${resizes.length} \`resize\` da janela (${resizes.join(", ")}), mas ` +
      "NENHUM deles alcanca os DOIS consumidores — *o recorte da capa e as " +
      "medidas do disco.* *Logo o defeito continua.*",
  );
});
