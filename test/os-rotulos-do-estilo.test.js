import test from "node:test";
import assert from "node:assert/strict";

// ===========================================================================
// DE ONDE VEM CADA COISA — *e sao DOIS modulos, e nao um*
// ===========================================================================
//     `visualizador-desenho.mjs` ..... `FORMAS`, `ESTILOS`  (as LISTAS)
//     `visualizador-preferencia.mjs` . os QUATRO mapas de ROTULO
//
// > ### ***"E eu ia importar tudo do `desenho` — *e o `node` teria reclamado
// > ### que os rotulos nao existem la."***
//
// ***Logo a primeira linha deste teste e a `ESTILOS` do `desenho`, *e os mapas
// vem do `preferencia`** — *que e onde eles sao escritos.*
// ===========================================================================
import { ESTILOS, FORMAS } from "../src/visualizador-desenho.mjs";
import {
  ROTULO_DO_ESTILO, ROTULO_CURTO_DO_ESTILO,
  ROTULO_DA_FORMA, ROTULO_CURTO_DA_FORMA,
} from "../src/visualizador-preferencia.mjs";

// ===========================================================================
// O `#127` — *os DOIS mapas de rotulo, e a divergencia entre eles*
// ===========================================================================
// ***MEDIDO em 23/10/2026, ao acrescentar o estilo `curva`:***
//
//     `ROTULO_DO_ESTILO` ....... ** quatro **  (normal, circular, segmentos, curva)
//     `ROTULO_CURTO_DO_ESTILO` . ** dois **    <<< ** o `segmentos` ja faltava **
//
// ***E o `app.js:6999` escondia o defeito:***
//
//     const estilo = ROTULO_CURTO_DO_ESTILO[e.estilo] ?? ** e.estilo **;
//
// > ### ***"Ou seja: *sem o curto, o botao mostrava o valor **CRU** — *`segmentos`
// > ### em vez de `Segmentos`."***
//
// > ### ***"E o operador **veria** isso: *a palavra em **minuscula**, *ao lado de
// > ### `Normal` e `Circular` em **maiuscula** — *e e o tipo de coisa que ele
// > ### chama «textos desalinhados»."***
//
// ***E o `?? e.estilo` e o `#86` outra vez:*** *um fallback que **amordaca** o
// defeito, *em vez de o mostrar.*
// ===========================================================================

test("cada estilo tem rotulo LONGO e CURTO — e nenhum ficou por tras", () => {
  for (const estilo of ESTILOS) {
    assert.ok(ROTULO_DO_ESTILO[estilo],
      `o estilo \`${estilo}\` nao tem rotulo LONGO — *e o \`title\` mostraria o valor cru*`);
    assert.ok(ROTULO_CURTO_DO_ESTILO[estilo],
      `o estilo \`${estilo}\` nao tem rotulo CURTO — *e o botao mostraria \`${estilo}\` ` +
      "em minuscula, ao lado de `Normal` e `Circular`*");
  }

  // **E os mapas nao podem ter CHAVES A MAIS** - *um rotulo para um estilo que
  // nao existe e codigo morto que ninguem ve.*
  assert.deepEqual(Object.keys(ROTULO_DO_ESTILO).sort(), [...ESTILOS].sort(),
    "o mapa LONGO tem chaves que nao sao estilos");
  assert.deepEqual(Object.keys(ROTULO_CURTO_DO_ESTILO).sort(), [...ESTILOS].sort(),
    "o mapa CURTO tem chaves que nao sao estilos");
});

test("cada forma tem rotulo LONGO e CURTO", () => {
  assert.deepEqual(Object.keys(ROTULO_DA_FORMA).sort(), [...FORMAS].sort(),
    "o mapa LONGO das formas divergiu da lista");
  assert.deepEqual(Object.keys(ROTULO_CURTO_DA_FORMA).sort(), [...FORMAS].sort(),
    "o mapa CURTO das formas divergiu da lista");
});

// ===========================================================================
// E O QUE O DEFEITO CAUSAVA — *o `?? e.estilo`*
// ===========================================================================
// ***Este teste fixa o EFEITO, e nao so a causa:*** *para cada estilo, o que o
// botao MOSTRA tem de ser o rotulo curto, *e nunca o valor cru.*
// ===========================================================================
test("o botao mostra o rotulo, e nunca o valor cru do estilo", () => {
  for (const estilo of ESTILOS) {
    // **A mesma expressao do `app.js:6999`.** - *e ela tem de devolver o rotulo.*
    const mostrado = ROTULO_CURTO_DO_ESTILO[estilo] ?? estilo;
    assert.notEqual(mostrado, estilo,
      `o botao mostraria \`${estilo}\` — *o valor CRU, em minuscula*`);
    assert.match(mostrado, /^[A-ZÀ-Ú]/,
      `o rotulo curto de \`${estilo}\` nao comeca em maiuscula: \`${mostrado}\``);
  }
});

test("os rotulos CURTOS cabem nos 30px do botao", () => {
  // ***MEDIDO em 22/10/2026, com a vitrine aberta:***
  //
  //     #vtr-visual-estilo ......... **30x44**   <<< a largura do botao
  //
  // > ### ***"E o rotulo longo («Circular (o anel em volta da capa)», `33`
  // > ### caracteres) **nao cabe em `30px`** — *o botao estoura ou corta."***
  //
  // ***Logo o limite e dos curtos** — *e `Segmentos` (9) e `Curva` (5) passam.*
  for (const [estilo, curto] of Object.entries(ROTULO_CURTO_DO_ESTILO)) {
    assert.ok(curto.length <= 9,
      `o rotulo curto de \`${estilo}\` tem ${curto.length} caracteres — ` +
      "*e o botao so tem `30px`*");
  }
});
