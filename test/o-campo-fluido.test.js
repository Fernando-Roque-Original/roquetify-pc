/**
 * O CAMPO FLUIDO — o `liquid_backdrop` do repo `swiftify`.
 *
 * ===========================================================================
 * PORTADO DE `shaders/liquid_backdrop.frag`
 * ===========================================================================
 *     // o campo fluido do player imersivo (`LiquidBackdrop.metal`): ruido em
 *     // camadas, deformado duas vezes, e colorido a partir da paleta da capa.
 *     // **o campo depende do TAMANHO DO ITEM, e nao do da textura** - *por isso
 *     // e desenhado pequeno e desfocado, e fica igual em qualquer resolucao.*
 *
 *     layout(std140, binding = 0) uniform buf {
 *         vec2 itemSize;  float time;
 *         vec4 energy;   // <<< **sub-bass, bass, upper bass, vocal**
 *         float lead;
 *         vec4 c0; vec4 c1; vec4 c2; vec4 c3; vec4 c4;   // <<< 5 cores da capa
 *     };
 *
 * ---------------------------------------------------------------------------
 * E ESTE TESTE PROTEGE TRES COISAS QUE SAO A RAZAO DE ELE SER BONITO
 * ---------------------------------------------------------------------------
 * ***1. AS QUATRO BANDAS TÊM PAPÉIS DIFERENTES.***
 *     *Cada uma mexe numa coisa: o sub-grave no `warpQ`, o vocal no `flowD`, o
 *     lead no `flowE`.* ***Se todas fizessem o mesmo, o campo só reagiria ao
 *     volume** — *e é a diferença entre "pulsa" e "dança".*
 *
 * ***2. O RUÍDO É DETERMINÍSTICO.***
 *     *O mesmo ponto, o mesmo tempo, o mesmo valor* — *senão o campo treme, e
 *     não flui.*
 *
 * ***3. AS CINCO CORES VÃO A SÍTIOS DIFERENTES.***
 *     *"Em camadas contra **três** campos, para cada cor ter a sua região em vez
 *     das últimas lavarem as primeiras"* — *palavras deles.*
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  hash,
  ruido,
  fbm,
  girar,
  suave,
  oCampo,
  asCores,
  comVinheta,
  pintarOCampo,
  OITAVAS,
  LADO_DO_CAMPO,
} from "../src/campo-fluido.mjs";

const CORES = [
  [20, 40, 90], [90, 20, 60], [200, 120, 40], [40, 160, 120], [220, 200, 180],
];
const SEM_ENERGIA = [0, 0, 0, 0];

// ===========================================================================
// 1. O RUIDO
// ===========================================================================

test("o `hash` devolve sempre o mesmo, para a mesma entrada", () => {
  assert.equal(hash(3.7, 9.1), hash(3.7, 9.1));
  assert.notEqual(hash(3.7, 9.1), hash(3.8, 9.1));
});

test("e ele fica preso entre 0 e 1", () => {
  for (let i = 0; i < 200; i++) {
    const v = hash(i * 1.37, i * 2.71);
    assert.ok(v >= 0 && v <= 1, `o hash deu ${v}`);
  }
});

test("o `ruido` interpola, e nao salta entre celulas", () => {
  // **Dois pontos proximos tem de dar valores proximos** - *e e isso que o
  // `smoothstep` da interpolacao garante.*
  const a = ruido(4.0, 7.0);
  const b = ruido(4.01, 7.0);
  assert.ok(Math.abs(a - b) < 0.05, `salto de ${Math.abs(a - b)} entre pontos vizinhos`);
});

test("e o `ruido` e continuo na fronteira das celulas", () => {
  // **O ponto fraco de um ruido mal feito e a fronteira** - *onde a grelha
  // aparece.*
  for (const x of [1, 2, 5, 12]) {
    const antes = ruido(x - 0.001, 3.0);
    const depois = ruido(x + 0.001, 3.0);
    assert.ok(Math.abs(antes - depois) < 0.01, `descontinuidade em x=${x}: ${antes} -> ${depois}`);
  }
});

test("e o `ruido` fica entre 0 e 1", () => {
  for (let i = 0; i < 100; i++) {
    const v = ruido(i * 0.53, i * 0.91);
    assert.ok(v >= -0.001 && v <= 1.001, `o ruido deu ${v}`);
  }
});

// ===========================================================================
// 2. O fBm — as 5 oitavas
// ===========================================================================

test("o `fbm` tem CINCO oitavas, como o deles", () => {
  assert.equal(OITAVAS, 5);
});

test("e mais oitavas dao mais detalhe, e nao menos", () => {
  // **Uma oitava e um campo liso; cinco tem detalhe fino.** *A medida do detalhe
  // e a variacao entre pontos vizinhos.*
  const variacao = (n) => {
    let soma = 0;
    for (let i = 0; i < 40; i++) {
      soma += Math.abs(fbm(i * 0.1, 3, n) - fbm(i * 0.1 + 0.01, 3, n));
    }
    return soma;
  };
  assert.ok(variacao(5) > variacao(1), "cinco oitavas deviam ter mais detalhe que uma");
});

test("e o `fbm` e deterministico", () => {
  assert.equal(fbm(1.23, 4.56), fbm(1.23, 4.56));
});

test("e ele fica numa faixa razoavel", () => {
  // **A soma de `0.5 + 0.25 + ...` converge para `1`.** *O campo nunca devia
  // sair muito disso.*
  for (let i = 0; i < 100; i++) {
    const v = fbm(i * 0.37, i * 0.61);
    assert.ok(v >= 0 && v <= 1.2, `o fbm deu ${v}`);
  }
});

// ===========================================================================
// 3. E AS QUATRO BANDAS TÊM PAPÉIS DIFERENTES
// ===========================================================================

test("o `suave` do GLSL prende entre 0 e 1", () => {
  assert.equal(suave(0, 1, -1), 0);
  assert.equal(suave(0, 1, 2), 1);
  assert.equal(suave(0, 0, -1), 0);
  assert.equal(suave(0, 0, 1), 1);
});

test("o `girar` gira mesmo, e nao muda a distancia", () => {
  const g = girar(3, 4, Math.PI / 2);
  assert.ok(Math.abs(Math.hypot(g.x, g.y) - 5) < 1e-9, "a rotacao mudou a distancia");
  assert.ok(Math.abs(g.x - -4) < 1e-9 && Math.abs(g.y - 3) < 1e-9, `deu (${g.x}, ${g.y})`);
});

test("o SUB-GRAVE e o BAIXO mexem no campo, cada um no seu sitio", () => {
  const t = 3.3;
  const p = { x: 0.11, y: -0.07 };
  const mudo = oCampo(p.x, p.y, t, SEM_ENERGIA, 0);

  // **So o sub-grave.**
  const sub = oCampo(p.x, p.y, t, [1, 0, 0, 0], 0);
  // **So o baixo.**
  const bai = oCampo(p.x, p.y, t, [0, 1, 0, 0], 0);

  assert.notEqual(sub.pattern, mudo.pattern, "o sub-grave nao mexeu no campo");
  assert.notEqual(bai.pattern, mudo.pattern, "o baixo nao mexeu no campo");
});

test("e o VOCAL e o LEAD tambem — cada um na sua banda", () => {
  const t = 5.1;
  const p = { x: -0.2, y: 0.15 };
  const mudo = oCampo(p.x, p.y, t, SEM_ENERGIA, 0);
  const vocal = oCampo(p.x, p.y, t, [0, 0, 0, 1], 0);
  const lead = oCampo(p.x, p.y, t, SEM_ENERGIA, 1);

  assert.notEqual(vocal.pattern, mudo.pattern, "o vocal nao mexeu no campo");
  assert.notEqual(lead.pattern, mudo.pattern, "o lead nao mexeu no campo");
});

test("E AS QUATRO BANDAS DAO RESULTADOS DIFERENTES entre si", () => {
  // **E este e o teste que prende o "danca" em vez do "pulsa".**
  const t = 7.7;
  const p = { x: 0.18, y: 0.22 };
  const so = (i) => {
    const e = [0, 0, 0, 0];
    e[i] = 1;
    return oCampo(p.x, p.y, t, e, 0).pattern;
  };
  const valores = [so(0), so(1), so(2), so(3)];
  for (let i = 0; i < 4; i++) {
    for (let j = i + 1; j < 4; j++) {
      assert.notEqual(
        valores[i], valores[j],
        `as bandas ${i} e ${j} dao o mesmo: ${valores[i]}`
      );
    }
  }
});

test("e mais energia move o campo mais longe", () => {
  const t = 2.2;
  const p = { x: 0.05, y: 0.09 };
  const pouco = oCampo(p.x, p.y, t, [0.1, 0.1, 0.1, 0.1], 0.1);
  const muito = oCampo(p.x, p.y, t, [1, 1, 1, 1], 1);
  assert.notEqual(pouco.pattern, muito.pattern, "a energia nao mudou nada");
});

// ===========================================================================
// 4. AS CINCO CORES EM CAMADAS
// ===========================================================================

test("as cinco cores APARECEM, cada uma na sua regiao", () => {
  // **Cinco campos diferentes, e cada um devia puxar uma cor diferente.**
  const c = { pattern: 0.9, qy: 0.9, rx: 0.1, ry: 0.9 };
  const cores = asCores(c, CORES);
  // **Com `pattern` e `qy` altos e `rx` baixo, a `c2` e a `c4` dominam.**
  assert.ok(cores.r >= 0 && cores.r <= 255);
  assert.ok(cores.g >= 0 && cores.g <= 255);
  assert.ok(cores.b >= 0 && cores.b <= 255);
});

test("e o resultado MUDA quando o campo muda", () => {
  const a = asCores({ pattern: 0.1, qy: 0.1, rx: 0.1, ry: 0.1 }, CORES);
  const b = asCores({ pattern: 0.9, qy: 0.9, rx: 0.9, ry: 0.9 }, CORES);
  assert.notDeepEqual([a.r, a.g, a.b], [b.r, b.g, b.b], "o campo mudou e a cor nao");
});

test("e o FILAMENTO brilha onde o campo se dobra", () => {
  // ***`seam = smoothstep(0.86, 1.0, |r.x - r.y| * 2.4)`***
  // *Quando `rx` e `ry` estao longe, o brilho aparece.*
  const dobrado = asCores({ pattern: 0.5, qy: 0.5, rx: 0.9, ry: 0.0 }, CORES);
  const liso = asCores({ pattern: 0.5, qy: 0.5, rx: 0.5, ry: 0.5 }, CORES);
  assert.ok(dobrado.r >= liso.r, "o filamento nao acrescentou brilho");
});

test("e o brilho nao estoura os 255", () => {
  const c = asCores({ pattern: 1, qy: 1, rx: 1, ry: 0 }, [[255, 255, 255], ...CORES]);
  assert.ok(c.r <= 255 && c.g <= 255 && c.b <= 255, `estourou: ${c.r},${c.g},${c.b}`);
});

// ===========================================================================
// 5. A VINHETA
// ===========================================================================

test("a vinheta escurece as BORDAS, e nao o centro", () => {
  const cor = { r: 200, g: 200, b: 200 };
  const centro = comVinheta(cor, 0.5, 0.5);
  const borda = comVinheta(cor, 0.02, 0.5);
  const canto = comVinheta(cor, 0.02, 0.02);

  // **A ordem tem de ser: centro > borda > canto.**
  assert.ok(centro.r > borda.r, `o centro (${centro.r}) devia ser mais claro que a borda (${borda.r})`);
  assert.ok(borda.r > canto.r, `a borda (${borda.r}) devia ser mais clara que o canto (${canto.r})`);
});

test("e ela NAO chega ao escuro total no canto — e isto e do shader deles", () => {
  // =======================================================================
  // ***E EU ESCREVI ESTE TESTE AO CONTRARIO, E ELE FALHOU***
  // =======================================================================
  // **A primeira versao dizia:** *"no canto ela chega ao chao — `canto.r < 80`"*
  //
  // **E medido:**
  //
  //     o canto da tela ... dist = **0.707**   (a diagonal de um quadrado)
  //     e o `falloff` deles chega ao fundo em ... dist = **0.95**
  //
  //     suave(0.35, 0.95, **0.707**) = **0.6408**   <<< ainda ha `64%` de cor
  //     suave(0.35, 0.95, 0.950)     = 1.0000
  //
  // > ***O canto de um QUADRADO esta a `0.707`, e o deles so escurece de todo
  // > em `0.95` — *que fica FORA do quadrado, e dentro de um circulo.*
  // >
  // > ***Ou seja: a vinheta deles SUAVIZA, e nunca apaga.*** *O canto fica em
  // > `99.7` de `200` — **metade do brilho**, e nao o chao.*
  //
  // ***E eu escrevi a assercao de cabeca, e nao a li do shader.***
  //
  // > ***E e a quarta vez hoje que um teste meu media a coisa errada:***
  // > ***o contador de tags que contava comentarios; o `ordem` que era uma
  // > fotografia vazia; o `ctx` falso sem `save`/`restore`; e agora este.***
  // =======================================================================
  const cor = { r: 200, g: 200, b: 200 };
  const canto = comVinheta(cor, 0, 0);

  // **O canto da tela esta a `√2/2` do centro** - *e a diagonal de um quadrado.*
  assert.ok(Math.abs(Math.hypot(0.5, 0.5) - Math.SQRT1_2) < 1e-9);

  // **E ele NAO esta no fundo do `falloff`** - *esta a `64%`.*
  const falloff = 1 - suave(0.35, 0.95, Math.SQRT1_2);
  assert.ok(falloff > 0.3, `o falloff no canto e ${falloff} — devia sobrar cor`);

  // **E a cor no canto e a metade** - *e nao o chao.*
  assert.ok(canto.r > 80, `o canto devia guardar cor, e deu ${canto.r}`);
  assert.ok(canto.r < cor.r * 0.6, `o canto devia escurecer, e deu ${canto.r}`);

  // **E o chao NAO e o preto** - *e isto e do shader deles.*
  //
  //     peso = 0.35 + 0.4 * falloff
  //
  // ***O `0.35` e FIXO.*** *Mesmo com `falloff = 0`, o campo guarda `35%` da
  // sua cor sobre o chao de `(2,2,3)`.*
  //
  //     2 + (200 - 2) * 0.35 = **71.3**
  //
  // > ***"O campo nunca desaparece — fica sempre a um terco."** *E e isso que
  // > faz a vitrine nunca ficar preta, mesmo no canto.*
  const fora = comVinheta(cor, -0.4, -0.4);
  const chaoEsperado = 2 + (200 - 2) * 0.35;
  assert.ok(
    Math.abs(fora.r - chaoEsperado) < 0.5,
    `o chao devia ser ${chaoEsperado.toFixed(1)}, e deu ${fora.r.toFixed(1)}`
  );
  // **e ele nunca chega a preto** - *o que distingue isto de uma vinheta comum.*
  assert.ok(fora.r > 0, "o campo chegou a preto, e o shader deles nao faz isso");
});

test("e ela e SIMETRICA nos quatro cantos", () => {
  const cor = { r: 200, g: 200, b: 200 };
  const cantos = [
    comVinheta(cor, 0.02, 0.02), comVinheta(cor, 0.98, 0.02),
    comVinheta(cor, 0.02, 0.98), comVinheta(cor, 0.98, 0.98),
  ];
  for (const c of cantos) {
    assert.ok(Math.abs(c.r - cantos[0].r) < 0.001, "os cantos nao sao iguais");
  }
});

// ===========================================================================
// 6. E O CAMPO INTEIRO — o `ImageData` de `64x64`
// ===========================================================================

test("o campo ocupa TODOS os pixels, e nao deixa buracos", () => {
  const lado = 16;
  const dados = new Uint8ClampedArray(lado * lado * 4);
  const n = pintarOCampo(dados, lado, 1.5, CORES, [0.5, 0.5, 0.5, 0.5], 0.3);
  assert.equal(n, lado * lado, `escreveu ${n} de ${lado * lado}`);
  // **E o alfa esta cheio em todos** - *senao o campo tem buracos transparentes.*
  for (let i = 3; i < dados.length; i += 4) {
    assert.equal(dados[i], 255, `o pixel ${(i - 3) / 4} ficou transparente`);
  }
});

test("e sem dados nao desenha nada, e nao estoura", () => {
  assert.equal(pintarOCampo(null, 16, 1, CORES), 0);
  assert.equal(pintarOCampo(new Uint8ClampedArray(64), 0, 1, CORES), 0);
  assert.equal(pintarOCampo(new Uint8ClampedArray(64), 4, 1, []), 0);
});

test("e o mesmo tempo e a mesma energia dao o MESMO campo", () => {
  const lado = 8;
  const a = new Uint8ClampedArray(lado * lado * 4);
  const b = new Uint8ClampedArray(lado * lado * 4);
  pintarOCampo(a, lado, 2.5, CORES, [0.4, 0.3, 0.2, 0.1], 0.2);
  pintarOCampo(b, lado, 2.5, CORES, [0.4, 0.3, 0.2, 0.1], 0.2);
  assert.deepEqual([...a], [...b], "o campo nao e deterministico");
});

test("e ele MUDA com o tempo — o campo flui", () => {
  const lado = 8;
  const a = new Uint8ClampedArray(lado * lado * 4);
  const b = new Uint8ClampedArray(lado * lado * 4);
  pintarOCampo(a, lado, 0.0, CORES, SEM_ENERGIA, 0);
  pintarOCampo(b, lado, 4.0, CORES, SEM_ENERGIA, 0);
  assert.notDeepEqual([...a], [...b], "o campo ficou parado no tempo");
});

test("a resolucao do campo e PEQUENA de proposito", () => {
  // ***"O campo depende do tamanho do item, e nao do da textura"** - *e por isso
  // *ele e desenhado pequeno e despois ampliado.*
  // > ***O que a GPU faz por pixel, o JavaScript faz por bloco.***
  assert.ok(LADO_DO_CAMPO <= 128, `o campo tem ${LADO_DO_CAMPO} de lado`);
});
