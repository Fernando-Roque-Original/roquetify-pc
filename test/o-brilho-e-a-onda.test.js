/**
 * O BRILHO e a ONDA — os dois ultimos shaders do repo `swiftify`.
 *
 * ===========================================================================
 * PORTADOS DE `gleam.frag` e `ripple.frag`
 * ===========================================================================
 *     // `gleam`: um brilho suave a correr ao longo de uma linha … uma faixa
 *     // brilhante que entra por um lado e sai pelo outro, desvanecendo-se nas
 *     // pontas, **para nunca parar numa borda nem saltar de volta ao inicio
 *     // a vista.**
 *
 *     // `ripple`: a onda do toque do material, **cortada na forma arredondada
 *     // do botao numa so passagem**, para os botoes nunca precisarem de uma
 *     // camada fora da tela nem de uma mascara de opacidade.
 *
 * ---------------------------------------------------------------------------
 * E AS TRES COISAS QUE ESTES TESTES PRENDEM
 * ---------------------------------------------------------------------------
 * ***1. O brilho ATRAVESSA, e nao pisca.*** *A posicao vai de menos de `0` a
 * mais de `1` — *se fosse de `0` a `1`, o pico nasceria colado a borda.*
 *
 * ***2. E o `ends` garante que ele NUNCA toca na borda.*** *E a razao do
 * `smoothstep` duplo, nas palavras deles.*
 *
 * ***3. E o `band *= band` estreita a faixa.*** *A parabola sozinha e larga; o
 * quadrado e o que faz o brilho parecer **um fio de luz**.*
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  brilhoEm,
  posicaoDoBrilho,
  ondaEm,
  raioParaCobrir,
  MEIA_LARGURA_PADRAO,
  BORDA_PADRAO,
} from "../src/brilho-e-onda.mjs";
import { distanciaAoRetangulo, suave } from "../src/sombra-suave.mjs";

// ===========================================================================
// 1. O BRILHO — o morrote
// ===========================================================================

test("o brilho e mais forte NO MEIO da faixa", () => {
  const pico = brilhoEm(0.5, 0.5);
  assert.ok(pico > 0, "o pico devia acender");
  // **e cai dos dois lados, simetricamente**
  assert.ok(brilhoEm(0.4, 0.5) < pico, "a esquerda devia ser mais fraca");
  assert.ok(brilhoEm(0.6, 0.5) < pico, "a direita devia ser mais fraca");
  assert.ok(
    Math.abs(brilhoEm(0.4, 0.5) - brilhoEm(0.6, 0.5)) < 1e-9,
    "o morrote nao e simetrico"
  );
});

test("e ele chega a ZERO nas duas pontas da faixa", () => {
  const meia = 0.14;
  // **`offset = ±1` e onde a parabola toca no zero** - *`1 - 1² = 0`.*
  assert.equal(brilhoEm(0.5 - meia, 0.5, meia), 0);
  assert.equal(brilhoEm(0.5 + meia, 0.5, meia), 0);
  // **e fora da faixa tambem** - *o `clamp` prende.*
  assert.equal(brilhoEm(0.1, 0.5, meia), 0);
  assert.equal(brilhoEm(0.9, 0.5, meia), 0);
});

test("e a queda e SUAVE — nao tem vinco no pico", () => {
  // **A derivada no pico tem de ser ~zero** - *e o que distingue um morrote de
  // *um triangulo.*
  const h = 1e-6;
  const d = (brilhoEm(0.5 + h, 0.5) - brilhoEm(0.5 - h, 0.5)) / (2 * h);
  assert.ok(Math.abs(d) < 1e-4, `a derivada no pico e ${d}`);
});

test("o `band *= band` ESTREITA a faixa", () => {
  // ***Sem o quadrado, a parabola valeria `0.75` a meio caminho do pico.***
  // ***Com o quadrado, vale `0.5625`.***
  const meia = 0.14;
  const meioCaminho = 0.5 + meia / 2;
  const parabola = 1 - 0.25;          // `offset = 0.5`
  assert.ok(Math.abs(parabola - 0.75) < 1e-9);
  const comQuadrado = parabola * parabola;
  assert.ok(Math.abs(comQuadrado - 0.5625) < 1e-9);
  // **e o valor que a funcao da e o do quadrado**
  assert.ok(
    Math.abs(brilhoEm(meioCaminho, 0.5, meia) - 0.5625) < 1e-6,
    "a funcao nao esta a usar o quadrado"
  );
});

// ===========================================================================
// 2. E O `ends` — o brilho NUNCA toca na borda
// ===========================================================================

test("nas BORDAS da linha o brilho e ZERO, mesmo com a faixa por cima", () => {
  // ***E este e o teste que prende a razao do `smoothstep` duplo:***
  // *"para nunca parar numa borda nem saltar de volta ao inicio a vista".*
  for (const x of [0, 1]) {
    assert.equal(
      brilhoEm(x, x, 0.3, BORDA_PADRAO), 0,
      `em x=${x} o brilho devia ser zero, e nao`
    );
  }
});

test("e ele CRESCE ao afastar-se da borda", () => {
  let anterior = 0;
  for (let x = 0.001; x < 0.4; x += 0.02) {
    const v = brilhoEm(x, 0.5, 0.5, BORDA_PADRAO);
    assert.ok(v >= anterior - 1e-9, `nao cresceu em x=${x.toFixed(3)}`);
    anterior = v;
  }
});

test("e o `ends` e SIMETRICO nas duas pontas", () => {
  for (const x of [0.02, 0.05, 0.09, 0.11]) {
    assert.ok(
      Math.abs(brilhoEm(x, 0.5, 0.6) - brilhoEm(1 - x, 0.5, 0.6)) < 1e-9,
      `as pontas nao sao iguais em x=${x}`
    );
  }
});

test("e uma borda MAIOR deixa o brilho mais contido — e eu escrevi isto ao contrario", () => {
  // =======================================================================
  // ***A PRIMEIRA VERSAO DESTE TESTE DIZIA O CONTRARIO, E FALHOU***
  // =======================================================================
  // **Eu escrevi:** *"uma borda maior deixa o brilho mais contido"* — *e
  // assertei `larga > estreita`.*
  //
  // **E o medido, em `x = 0.06` com a faixa toda (`posicao = 0.5`):**
  //
  //     borda=0.05   ends=1.0000   brilho=**0.2136**   <<< a borda CURTA acende MAIS
  //     borda=0.12   ends=0.5000   brilho=0.1068
  //     borda=0.20   ends=0.2160   brilho=0.0461
  //     borda=0.30   ends=0.1040   brilho=**0.0222**   <<< a borda LONGA apaga mais
  //
  // > ***E faz sentido, e o `suave` explica:*** *`smoothstep(0, borda, x)` vale
  // > `0.5` quando `x = borda / 2`.*
  // >
  // > ***Com a `borda = 0.05`, o `x = 0.06` ja passou dela** — *`suave = 1`.*
  // > ***Com a `borda = 0.30`, o mesmo `x = 0.06` esta a um quinto do caminho**
  // > — *`suave = 0.104`.*
  //
  // ### ***"Uma borda maior deixa o brilho mais contido" — e o numero diz
  // ### exactamente isso. Eu e que assertei ao contrario.***
  //
  // ***E e a SEXTA vez hoje que uma assercao minha e corrigida pelo codigo:***
  // ***o contador que contava comentarios; o `ordem` que era fotografia vazia;
  // ***o `ctx` sem `save`; "a vinheta chega ao escuro"; "o chao da vinheta e
  // ***preto"; e agora este.***
  // =======================================================================
  const estreita = brilhoEm(0.06, 0.5, 0.6, 0.05);
  const larga = brilhoEm(0.06, 0.5, 0.6, 0.3);
  assert.ok(
    larga < estreita,
    `a borda maior devia conter mais o brilho: estreita=${estreita.toFixed(4)} larga=${larga.toFixed(4)}`
  );
  // **E o `ends` no ponto explica o numero** - *e nao e magia.*
  const endsEstreita = suave(0, 0.05, 0.06) * suave(0, 0.05, 0.94);
  const endsLarga = suave(0, 0.3, 0.06) * suave(0, 0.3, 0.94);
  assert.ok(Math.abs(endsEstreita - 1) < 1e-9, `a borda curta devia estar a 1, e deu ${endsEstreita}`);
  assert.ok(endsLarga < 0.2, `a borda longa devia estar baixa, e deu ${endsLarga}`);
});

// ===========================================================================
// 3. E A POSICAO — o brilho ATRAVESSA a linha
// ===========================================================================

test("a posicao vai de MENOS de zero a MAIS de um", () => {
  // ***E isto e o que o comentario deles promete:*** *"vai de menos de `0` a
  // *mais de `1`".* ***Se fosse de `0` a `1`, o pico nasceria colado a borda.***
  let menor = Infinity;
  let maior = -Infinity;
  for (let t = 0; t < 2.6; t += 0.01) {
    const p = posicaoDoBrilho(t);
    menor = Math.min(menor, p);
    maior = Math.max(maior, p);
  }
  assert.ok(menor < 0, `a posicao nunca foi negativa (minimo ${menor.toFixed(3)})`);
  assert.ok(maior > 1, `a posicao nunca passou de 1 (maximo ${maior.toFixed(3)})`);
});

test("e ela anda sempre para a FRENTE, e sem saltos", () => {
  let anterior = posicaoDoBrilho(0);
  for (let t = 0.01; t < 2.6; t += 0.01) {
    const p = posicaoDoBrilho(t);
    assert.ok(p >= anterior - 1e-9, `recuou em t=${t.toFixed(2)}: ${anterior} -> ${p}`);
    assert.ok(p - anterior < 0.02, `saltou em t=${t.toFixed(2)}: ${anterior} -> ${p}`);
    anterior = p;
  }
});

test("e ela volta ao inicio no fim do ciclo", () => {
  assert.ok(Math.abs(posicaoDoBrilho(0) - posicaoDoBrilho(2.6)) < 1e-9);
  // **e um tempo negativo nao estoura** - *o modulo do `%`.*
  assert.ok(Number.isFinite(posicaoDoBrilho(-1.3)));
});

test("e ele APAGA nas duas pontas, quando entra e quando sai", () => {
  // **Na entrada** - *a posicao ainda esta fora, e a faixa mal toca.*
  const entrada = brilhoEm(0.5, posicaoDoBrilho(0.05), 0.14, 0.12);
  // **No meio da travessia** - *a faixa esta por cima do centro.*
  const meio = brilhoEm(0.5, 0.5, 0.14, 0.12);
  // **E na saida.**
  const saida = brilhoEm(0.5, posicaoDoBrilho(2.5), 0.14, 0.12);
  assert.ok(meio > entrada, "o brilho devia acender ao entrar");
  assert.ok(meio > saida, "o brilho devia apagar ao sair");
});

// ===========================================================================
// 4. A ONDA — e ela reusa o SDF da sombra
// ===========================================================================

test("a onda e MAIS FORTE no centro do toque", () => {
  const o = { largura: 100, altura: 40, cx: 50, cy: 20, distancia: distanciaAoRetangulo };
  const centro = ondaEm({ ...o, px: 50, py: 20, raio: 60 });
  const longe = ondaEm({ ...o, px: 95, py: 20, raio: 60 });
  assert.ok(centro > longe, `o centro (${centro}) devia ser mais forte que a ponta (${longe})`);
  assert.equal(centro, 1, `o centro devia ser solido, e deu ${centro}`);
});

test("e ela NAO passa da forma do botao", () => {
  // ***E este e o "cortada na forma arredondada numa so passagem" deles.***
  const o = { largura: 100, altura: 40, cx: 50, cy: 20, raio: 200, distancia: distanciaAoRetangulo };
  // **Um ponto FORA do botao** - *mesmo com a onda ja enorme*
  const fora = ondaEm({ ...o, px: -20, py: 20 });
  assert.equal(fora, 0, `um ponto fora do botao acendeu: ${fora}`);
  const foraTopo = ondaEm({ ...o, px: 50, py: -30 });
  assert.equal(foraTopo, 0, `um ponto acima do botao acendeu: ${foraTopo}`);
});

test("e a onda cresce: mais raio, mais area acesa", () => {
  const o = { largura: 100, altura: 40, cx: 50, cy: 20, distancia: distanciaAoRetangulo };
  const perto = ondaEm({ ...o, px: 80, py: 20, raio: 30 });
  const longe = ondaEm({ ...o, px: 80, py: 20, raio: 90 });
  assert.equal(perto, 0, "com raio 30 a onda ainda nao chegava");
  assert.ok(longe > 0, "com raio 90 a onda devia ter chegado");
});

test("e ela e SOLIDA ate aos 60% do raio", () => {
  // ***"solido ate 60% do raio, e depois uma borda suave"** — *o comentario deles.*
  const o = { largura: 200, altura: 200, cx: 100, cy: 100, distancia: distanciaAoRetangulo };
  // **A 50% do raio: solido.**
  assert.equal(ondaEm({ ...o, px: 150, py: 100, raio: 100 }), 1);
  // **A 80%: ja a desvanecer.**
  const a80 = ondaEm({ ...o, px: 180, py: 100, raio: 100 });
  assert.ok(a80 > 0 && a80 < 1, `a 80% do raio devia estar a meio, e deu ${a80}`);
  // **e no raio exacto: zero.**
  assert.equal(ondaEm({ ...o, px: 200, py: 100, raio: 100 }), 0);
});

test("e o canto do botao nao passa de metade do menor lado", () => {
  // **O `min(cornerRadius, 0.5 * min(itemSize))` deles.**
  const o = { largura: 100, altura: 40, cx: 50, cy: 20, raio: 200, distancia: distanciaAoRetangulo };
  const normal = ondaEm({ ...o, px: 50, py: 20, canto: 20 });
  const absurdo = ondaEm({ ...o, px: 50, py: 20, canto: 9999 });
  assert.equal(normal, 1);
  assert.equal(absurdo, normal, "um canto absurdo mudou o resultado");
});

test("sem o SDF nao desenha nada, e nao estoura", () => {
  assert.equal(ondaEm({ px: 10, py: 10, largura: 100, altura: 40, cx: 50, cy: 20, raio: 60 }), 0);
  assert.equal(ondaEm({ px: 10, py: 10, largura: 0, altura: 0, cx: 0, cy: 0, raio: 1, distancia: distanciaAoRetangulo }), 0);
});

// ===========================================================================
// 5. E O RAIO QUE COBRE O BOTAO
// ===========================================================================

test("o raio chega ao canto MAIS DISTANTE do toque", () => {
  // ***E ele depende de ONDE se tocou** — *nao e a largura do botao.*
  const noCentro = raioParaCobrir(50, 20, 100, 40);
  const naPonta = raioParaCobrir(5, 5, 100, 40);
  assert.ok(Number.isFinite(noCentro) && Number.isFinite(naPonta));
  // **do centro, o canto esta a `hypot(50, 20)`**
  assert.ok(Math.abs(noCentro - Math.hypot(50, 20)) < 1e-9, `deu ${noCentro}`);
  // **e da ponta, o canto oposto esta mais longe que do centro**
  assert.ok(naPonta > noCentro, `da ponta (${naPonta}) devia ser maior que do centro (${noCentro})`);
});

test("e tocar mesmo no canto da o maior raio de todos", () => {
  const canto = raioParaCobrir(0, 0, 100, 40);
  assert.ok(Math.abs(canto - Math.hypot(100, 40)) < 1e-9, `deu ${canto}`);
  // **e e o maximo** - *nenhum outro ponto do botao da mais.*
  for (let x = 0; x <= 100; x += 10) {
    for (let y = 0; y <= 40; y += 10) {
      assert.ok(raioParaCobrir(x, y, 100, 40) <= canto + 1e-9);
    }
  }
});

test("e as constantes sao as do shader deles", () => {
  assert.ok(MEIA_LARGURA_PADRAO > 0 && MEIA_LARGURA_PADRAO < 0.5);
  assert.ok(BORDA_PADRAO > 0 && BORDA_PADRAO < 0.5);
});
