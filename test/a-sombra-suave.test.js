/**
 * A SOMBRA SUAVE — o SDF, a queda quadratica, e o nucleo solido.
 *
 * ===========================================================================
 * PORTADO DE `shaders/soft_shadow.frag`, do repo `swiftify`
 * ===========================================================================
 *     // a sombra suave de um retangulo arredondado, como o `RectangularShadow`
 *     // do Qt desenha: **solida sobre um nucleo um pouco DENTRO do retangulo**,
 *     // e desvanecendo **como o QUADRADO de um smoothstep** a partir da borda
 *     // do nucleo.
 *
 *     float outside = length(max(abs(vFromCentre) - vBox.xy + vec2(radius), vec2(0.0))) - radius;
 *     float a = 1.0 - smoothstep(0.0, max(vBox.w, 0.0001), outside);
 *     fragColor = vColor * (qt_Opacity * a * a);
 *
 * ---------------------------------------------------------------------------
 * E OS TESTES ABAIXO PERGUNTAM TRES COISAS
 * ---------------------------------------------------------------------------
 * ***1. O SDF esta certo?*** *Negativo dentro, `0` na borda, positivo fora —
 * *e a distancia certa em cada caso.*
 * ***2. O nucleo e SOLIDO?*** *A opacidade e `1` dentro, e so cai fora.*
 * ***3. A queda e QUADRATICA?*** *E isto que a distingue de um `box-shadow`
 * comum — *e e o que o comentario deles promete.*
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  distanciaAoRetangulo,
  opacidadeDaSombra,
  suave,
  sombraEmCss,
  DESVANECIMENTO_PADRAO,
} from "../src/sombra-suave.mjs";

// ===========================================================================
// 1. O SDF — a distancia ao retangulo arredondado
// ===========================================================================

test("o centro do retangulo da uma distancia NEGATIVA", () => {
  const d = distanciaAoRetangulo(0, 0, 100, 60, 12);
  assert.ok(d < 0, `o centro devia ser negativo, e deu ${d}`);
  // **e a distancia ao lado mais proximo** - *o de cima, `60`.*
  // *O raio come a esquina, mas no centro o mais perto e o lado.*
  assert.equal(d, -60);
});

test("na BORDA do lado, a distancia e zero", () => {
  assert.equal(distanciaAoRetangulo(0, 60, 100, 60, 12), 0);
  assert.equal(distanciaAoRetangulo(100, 0, 100, 60, 12), 0);
  assert.equal(distanciaAoRetangulo(-100, 0, 100, 60, 12), 0);
});

test("FORA do lado, a distancia e positiva e exacta", () => {
  assert.equal(distanciaAoRetangulo(0, 68, 100, 60, 12), 8);
  assert.equal(distanciaAoRetangulo(108, 0, 100, 60, 12), 8);
});

test("e o canto respeita o RAIO", () => {
  const raio = 20;
  // **Na quina, o ponto da borda esta a `raio` de distancia do canto do nucleo.**
  // *O canto do retangulo sem raio seria `(100, 60)`; com raio `20`, a curva
  // passa por `(100 - 20 + 20·cos45, 60 - 20 + 20·sin45)`... simplificando:*
  // *o centro do circulo do canto e `(80, 40)`, e o ponto da borda a 45 graus
  // esta em `(80 + 20·cos45, 40 + 20·sin45)`.*
  const c = Math.SQRT1_2 * raio;
  const d = distanciaAoRetangulo(80 + c, 40 + c, 100, 60, raio);
  assert.ok(Math.abs(d) < 0.001, `na curva do canto a distancia devia ser 0, e deu ${d}`);
  // **e o canto "cru" `(100,60)` fica FORA da curva** - *a distancia e positiva.*
  const noCanto = distanciaAoRetangulo(100, 60, 100, 60, raio);
  assert.ok(noCanto > 0, `o canto cru devia estar fora, e deu ${noCanto}`);
  assert.ok(Math.abs(noCanto - (raio * Math.SQRT2 - raio)) < 0.001);
});

test("um raio grande demais nao estoura", () => {
  // **O raio nao pode passar de metade do menor lado** - *senao o retangulo
  // deixa de existir.*
  const d = distanciaAoRetangulo(0, 0, 100, 60, 9999);
  assert.ok(Number.isFinite(d), `deu ${d}`);
  assert.equal(d, -60, "o raio devia ser limitado a 60");
});

// ===========================================================================
// 2. O NUCLEO E SOLIDO
// ===========================================================================

test("a sombra e OPACA dentro do nucleo", () => {
  const op = opacidadeDaSombra({ px: 0, py: 0, meiaLargura: 100, meiaAltura: 60, raio: 12 });
  assert.equal(op, 1, `o centro devia ser opaco, e deu ${op}`);
  // **e em qualquer ponto DENTRO**, nao so no centro
  for (const [px, py] of [[0, 59], [99, 0], [-99, 0], [0, -59]]) {
    assert.equal(
      opacidadeDaSombra({ px, py, meiaLargura: 100, meiaAltura: 60, raio: 12 }),
      1,
      `o ponto (${px},${py}) esta dentro e nao ficou opaco`
    );
  }
});

test("e ela cai para ZERO a uma distancia do desvanecimento", () => {
  const D = 18;
  const exatamente = opacidadeDaSombra({
    px: 0, py: 60 + D, meiaLargura: 100, meiaAltura: 60, raio: 12, desvanecimento: D,
  });
  assert.equal(exatamente, 0, `a ` + D + `px da borda devia ser zero, e deu ${exatamente}`);
  const longe = opacidadeDaSombra({
    px: 0, py: 60 + D * 3, meiaLargura: 100, meiaAltura: 60, raio: 12, desvanecimento: D,
  });
  assert.equal(longe, 0);
});

test("e ela e MONOTONA: nunca sobe ao afastar-se", () => {
  let anterior = 1;
  for (let d = 0; d <= 40; d += 2) {
    const op = opacidadeDaSombra({
      px: 0, py: 60 + d, meiaLargura: 100, meiaAltura: 60, raio: 12, desvanecimento: 18,
    });
    assert.ok(op <= anterior + 1e-9, `a opacidade subiu em d=${d}: ${anterior} -> ${op}`);
    anterior = op;
  }
});

// ===========================================================================
// 3. E A QUEDA E QUADRATICA — e isto que a distingue de um `box-shadow` comum
// ===========================================================================

test("a queda e o QUADRADO, e nao linear", () => {
  const D = 18;
  const emFracao = (f) => opacidadeDaSombra({
    px: 0, py: 60 + D * f, meiaLargura: 100, meiaAltura: 60, raio: 12, desvanecimento: D,
  });

  // **No meio da queda, a quadratica da `1/4` e a linear daria `1/2`.**
  // *O `smoothstep` no meio da `1/2` (por simetria), e o quadrado da `1/4`.*
  const meio = emFracao(0.5);
  assert.ok(Math.abs(meio - 0.25) < 1e-9, `no meio da queda esperava 0.25, e deu ${meio}`);

  // **A linear seria `1 - f`** - *e nos extremos as duas concordam, e é isso
  // que torna o teste do meio o que decide.*
  assert.ok(Math.abs(meio - (1 - 0.5)) > 0.2, "a queda parece linear");
});

test("o `suave` do GLSL tem derivada zero nos dois extremos", () => {
  // **E isto e o que faz a transicao NAO ter vinco** - *uma rampa linear tem
  // um canto visivel onde comeca.*
  const h = 1e-5;
  const derivada = (x) => (suave(0, 1, x + h) - suave(0, 1, x - h)) / (2 * h);
  assert.ok(Math.abs(derivada(0)) < 1e-4, `a derivada em 0 e ${derivada(0)}`);
  assert.ok(Math.abs(derivada(1)) < 1e-4, `a derivada em 1 e ${derivada(1)}`);
  // **e no meio ela e a maior de todas** - *`1.5` e o maximo da `3t²-2t³`.*
  assert.ok(Math.abs(derivada(0.5) - 1.5) < 1e-3, `a derivada no meio e ${derivada(0.5)}`);
});

test("o `suave` prende o valor entre 0 e 1", () => {
  assert.equal(suave(0, 1, -5), 0);
  assert.equal(suave(0, 1, 0), 0);
  assert.equal(suave(0, 1, 1), 1);
  assert.equal(suave(0, 1, 9), 1);
  // **e uma borda degenerada nao divide por zero** - *o shader tem o
  // `max(vBox.w, 0.0001)` exactamente para isto.*
  assert.equal(suave(0, 0, -1), 0);
  assert.equal(suave(0, 0, 1), 1);
});

test("um desvanecimento de zero nao divide por zero", () => {
  // **O `max(vBox.w, 0.0001)` do shader** - *e aqui ele tem de fazer o mesmo.*
  const dentro = opacidadeDaSombra({ px: 0, py: 0, meiaLargura: 10, meiaAltura: 10, desvanecimento: 0 });
  const fora = opacidadeDaSombra({ px: 0, py: 20, meiaLargura: 10, meiaAltura: 10, desvanecimento: 0 });
  assert.equal(dentro, 1);
  assert.equal(fora, 0);
});

// ===========================================================================
// 4. E A SOMBRA EM CSS — a ponte para o `box-shadow` do app
// ===========================================================================

test("a sombra em CSS tem a forma do `box-shadow`", () => {
  const v = sombraEmCss();
  assert.match(v, /^0 \d+px \d+px \d+px rgb\(0 0 0 \/ [\d.]+\)$/, `valor estranho: ${v}`);
});

test("e o desfoque acompanha o desvanecimento", () => {
  const pequeno = sombraEmCss({ desvanecimento: 8 });
  const grande = sombraEmCss({ desvanecimento: 40 });
  const blur = (v) => Number(v.match(/px (\d+)px \d+px/)[1]);
  assert.ok(blur(grande) > blur(pequeno), "o desfoque nao acompanhou");
  // **e a relacao e a metade** - *a do `DESVANECIMENTO_PADRAO`.*
  assert.equal(blur(sombraEmCss({ desvanecimento: DESVANECIMENTO_PADRAO })), DESVANECIMENTO_PADRAO / 2);
});

test("e a opacidade fica presa entre 0 e 1", () => {
  assert.match(sombraEmCss({ opacidade: 9 }), /\/ 1\.00\)/);
  assert.match(sombraEmCss({ opacidade: -3 }), /\/ 0\.00\)/);
});
