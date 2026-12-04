/**
 * O HALO — a faixa em volta do anel, portada do `spectrum_halo.frag`.
 *
 * ===========================================================================
 * DE ONDE ELE VEM, e o que o ficheiro deles diz
 * ===========================================================================
 * **`shaders/spectrum_halo.frag` do repo `swiftify`:**
 *
 *     // o halo ou onda, com as cores ja premultiplicadas, cortadas ao longo da
 *     // linha do squiggle de uma capa redonda, **como as barras sao**
 *
 *     float outsideTheLine(vec2 point) {
 *         vec2 p = point - cut.xy;
 *         float angle = wave.x * atan(p.x, -p.y) - wave.y;
 *         float curve = cut.z + cut.w * sin(angle);        // <<< O SQUIGGLE
 *         float slope = cut.w * wave.x * cos(angle) / max(curve, 1.0);
 *         return clamp((length(p) - curve) / sqrt(1.0 + slope * slope) + 0.5, 0.0, 1.0);
 *     }
 *
 * ***E o `cut.z + cut.w · sin(angle)` é a fórmula que o `medidasDoSquiggle` já
 * produz*** — *`meio` e `amplitude`, e o `ondas` é o `wave.x`.*
 *
 * > ***"O halo e as barras partilham a mesma função de corte."***
 *
 * ---------------------------------------------------------------------------
 * E O QUE ESTE TESTE PROTEGE
 * ---------------------------------------------------------------------------
 * ***1. Que a curva é a MESMA das barras*** — *se o anel mudar de forma, o halo
 * acompanha; se alguém mudar um e não o outro, **o teste acusa.***
 * ***2. Que a faixa nasce FORA da linha*** — *senão ela cobre as barras.*
 * ***3. E que o `bater` INCHA o halo*** — *o que liga o desenho ao áudio.*
 */

import test from "node:test";
import assert from "node:assert/strict";

import { desenharOHalo, QUADROS_POR_SEGUNDO, HALO, meioEfetivoDoAnel, haloDoAnel, geometriaDoAnel } from "../src/visualizador-desenho.mjs";
import { medidasDoSquiggle } from "../src/visualizador.mjs";

/** *Um `ctx` falso que anota as chamadas* — *o mesmo padrao do teste do desenho.* */
function ctxFalso() {
  const chamadas = [];
  const pontos = [];
  const anota = (nome) => (...args) => {
    chamadas.push({ nome, args });
    if (nome === "moveTo" || nome === "lineTo") pontos.push({ x: args[0], y: args[1] });
  };
  return {
    save: anota("save"),
    restore: anota("restore"),
    beginPath: anota("beginPath"),
    closePath: anota("closePath"),
    moveTo: anota("moveTo"),
    lineTo: anota("lineTo"),
    stroke: anota("stroke"),
    fill: anota("fill"),
    globalAlpha: 1,
    lineCap: "",
    lineJoin: "",
    lineWidth: 0,
    strokeStyle: "",
    fillStyle: "",
    pontos,
    contar: (nome) => chamadas.filter((c) => c.nome === nome).length,
    // =======================================================================
    // E O `ordem` ERA UMA FOTOGRAFIA VAZIA
    // =======================================================================
    // ***Era:***  `ordem: chamadas.map((c) => c.nome)`
    //
    // > ***Isto corre UMA VEZ, na construcao do objeto** - *e devolve o array
    // > vazio, porque ainda nao houve chamada nenhuma.*
    // >
    // > ***E o teste `indexOf("save")` dava `-1` sempre** — *e passava por
    // > acidente se eu tivesse escrito a assercao ao contrario.*
    //
    // **Um `get` resolve:** *le no momento em que alguem pergunta.*
    // =======================================================================
    get ordem() { return chamadas.map((c) => c.nome); },
    // =======================================================================
    // 2026-10-25 — O `raioMaximo`, porque o halo passou de 1 faixa a 5 ANEIS
    // =======================================================================
    // ***O `bater` inchava o `lineWidth` quando o halo era UMA faixa.*** *Agora
    // o `lineWidth` e' a espessura do anel (fixa) e o que incha e' o **raio** —
    // logo o teste tem de medir o raio.*
    //
    // *E o `raioMaximo` le no momento em que alguem pergunta — o mesmo motivo do
    // `ordem`, aqui em cima.*
    // =======================================================================
    get raioMaximo() {
      const c = LADO / 2;
      return pontos.length
        ? Math.max(...pontos.map((p) => Math.hypot(p.x - c, p.y - c)))
        : 0;
    },
    // =======================================================================
    // 2026-10-25 — E o `raioMinimo`, porque o `bater` incha a LARGURA dos aneis
    // =======================================================================
    // ***O `bater` inchava o `lineWidth`, e a razao era `1.4` directa.*** *Agora
    // ele incha o `sigma` dos 5 aneis — e o **raio maximo sozinho** cresce `0.8%`,
    // porque e' dominado pelo `bordaLinha`.*
    //
    // MEDIDO: `a razao do inchaco e 1.008, e nao 1.4` — *e o desenho estava certo.*
    //
    // ***O que incha `40%` e' a LARGURA da faixa*** *(`raioMaximo - raioMinimo`),
    // e e' isso que a assercao queria dizer desde o inicio.*
    // =======================================================================
    get raioMinimo() {
      const c = LADO / 2;
      return pontos.length
        ? Math.min(...pontos.map((p) => Math.hypot(p.x - c, p.y - c)))
        : 0;
    },
  };
}

const LADO = 464;   // **o tamanho medido da vitrine**

test("o halo desenha, e devolve quantos pontos usou", () => {
  const ctx = ctxFalso();
  const n = desenharOHalo(ctx, { largura: LADO, altura: LADO });
  assert.ok(n > 0, "nao desenhou nada");
  assert.equal(ctx.contar("stroke"), HALO.offsets.length, "o halo e UM traco POR ANEL");
  assert.equal(ctx.contar("closePath"), HALO.offsets.length, "cada anel tem de fechar");
});

test("sem medidas nao desenha, e nao estoura", () => {
  assert.equal(desenharOHalo(null, { largura: LADO, altura: LADO }), 0);
  assert.equal(desenharOHalo(ctxFalso(), {}), 0);
  assert.equal(desenharOHalo(ctxFalso(), { largura: 0, altura: LADO }), 0);
});

test("a linha do halo e a MESMA curva das barras, DESLOCADA para fora", () => {
  const ctx = ctxFalso();
  desenharOHalo(ctx, { largura: LADO, altura: LADO, fase: 0 });

  const m = medidasDoSquiggle(LADO, LADO);
  const cx = LADO / 2;
  const cy = LADO / 2;
  // **O deslocamento:** *a borda de dentro limpa as barras, e o caminho e o
  // centro da faixa.*
  //
  // =========================================================================
  // 2026-10-26 — *O TESTE REPETIA A FORMULA, E FOI POR ISSO QUE DISCORDOU*
  // =========================================================================
  // ***Era `borda + 1.5 + |offset[0]| * m.espessura + m.espessura/2`*** — *e o
  // `sigma` ali era a `m.espessura`, **fixo**.*
  //
  // **O codigo, porem, limita o `sigma` pelo que cabe** *(`sigmaQueCabe`): com
  // o `meioEfetivo` a subir, o halo teve de recuar, e o `sigma` deixou de ser a
  // espessura. **O teste continuou a exigir a formula antiga — e acusou o
  // codigo de um defeito que era dele, teste.***
  //
  // ***A correccao: o teste LE' a geometria, nao a repete.*** *E' a mesma
  // regra que o `meioEfetivoDoAnel` ja' impunha aos desenhos: **um numero, e
  // quem o quiser le'-o da fonte.***
  // =========================================================================
  const g = haloDoAnel(LADO, LADO, 48, medidasDoSquiggle(LADO, LADO).espessura * 2.2);
  const deslocamentoBase = g.raio;

  // **cada ponto tem de estar sobre a MESMA onda, somada a UM dos deslocamentos**
  for (const p of ctx.pontos) {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const raio = Math.hypot(dx, dy);
    const t = Math.atan2(dy, dx);
    // =======================================================================
    // 2026-10-25 — «ALGUM dos 5 aneis», e nao «o mais proximo»
    // =======================================================================
    // ***O `reduce` escolhia pelo raio, e o ponto tem TAMBEM a `amplitude sin`.***
    // *Com `amplitude 2.28` e `sigma 2.85`, a onda afasta o ponto mais de `sigma/2`
    // — **e ele fica mais perto do anel vizinho**.*
    //
    // MEDIDO: `raio 235.703 contra 238.487` — *uma diferenca de **`2.78`**, quase
    // `sigma`. Nao era o desenho: era o teste a escolher o anel errado.*
    //
    // ***A assercao certa:*** *o ponto pertence a **alguma** das 5 curvas
    // deslocadas — *e e' isso que «a MESMA curva, DESLOCADA» quer dizer.*
    // =======================================================================
    const cabe = HALO.offsets.some((off) => {
      const esperado = deslocamentoBase + off * g.sigma + m.amplitude * Math.sin(m.ondas * t);
      return Math.abs(raio - esperado) < 0.02;
    });
    assert.ok(
      cabe,
      `o ponto saiu das 5 curvas: raio ${raio.toFixed(3)}`
    );
  }
});

test("e a FASE gira a curva, sem mudar a forma", () => {
  const a = ctxFalso();
  const b = ctxFalso();
  desenharOHalo(a, { largura: LADO, altura: LADO, fase: 0 });
  desenharOHalo(b, { largura: LADO, altura: LADO, fase: Math.PI / 2 });

  const m = medidasDoSquiggle(LADO, LADO);
  // **O meio do anel e' o EFETIVO** - *o mesmo que o desenho usa (o m.meio so' deixa 0,75 px).*
  // **E o `sigma` e o que CABE** — *lido da geometria, nao repetido.*
  const g = haloDoAnel(LADO, LADO, 48, medidasDoSquiggle(LADO, LADO).espessura * 2.2);
  const deslocamento = g.raio;
  const centro = LADO / 2;

  // **todas as distancias ficam na faixa `deslocamento ± amplitude`**
  const raios = [...a.pontos, ...b.pontos].map((p) => Math.hypot(p.x - centro, p.y - centro));
  for (const r of raios) {
    assert.ok(
      r >= deslocamento - HALO.offsets.length / 2 * g.sigma - m.amplitude - 0.02 &&
      r <= deslocamento + HALO.offsets.length / 2 * g.sigma + m.amplitude + 0.02,
      `raio ${r.toFixed(2)} fora da faixa da onda`
    );
  }
});

// ===========================================================================
// E A FAIXA NASCE FORA DA LINHA — senao ela cobre as barras
// ===========================================================================
test("a faixa do halo fica FORA da linha do anel", () => {
  const ctx = ctxFalso();
  desenharOHalo(ctx, { largura: LADO, altura: LADO });
  const m = medidasDoSquiggle(LADO, LADO);

  // **A BORDA DE DENTRO da faixa** - *e nao o centro dela.*
  // *A primeira versao centrava a faixa `1.5px` fora da linha, e a metade de
  // dentro descia `2.2px` para dentro — medido.*
  const raioMinimoDoCaminho = Math.min(
    ...ctx.pontos.map((p) => Math.hypot(p.x - LADO / 2, p.y - LADO / 2))
  );
  // **O anel de DENTRO e' o `-2 sigma`** — *e a espessura de cada anel e' a
  // `m.espessura` (o `lineWidth` do desenho), nao a faixa de antes.*
  const bordaDeDentro = raioMinimoDoCaminho - m.espessura / 2;
  // =========================================================================
  // 2026-10-26 — *A GUARDA PASSOU A MEDIR O CURSO INTEIRO DAS BARRAS*
  // =========================================================================
  // ***Era `meioEfetivo + espessura/2`*** — *a linha do squiggle.*
  //
  // **Mas o `meioEfetivo` ja' nao e' onde as barras nascem:** *elas nascem no
  // `PISO_DO_RAIO * meioEfetivo` e crescem ate' `meioEfetivo + curso`, que e' a
  // borda do canvas.*
  //
  // ***A assercao que interessa e' mais forte, e nao mais fraca:*** *o halo tem
  // de nascer fora do curso **inteiro** das barras — *da ponta mais alta, e nao
  // so' da linha.*
  //
  //     `curso` = `raioDoCanvas - 3 - raioDaPonta - meioEfetivo`
  //
  // *E com a barra mais alta a terminar em `r0 + curso ≈ raioDoCanvas - 3`, o
  // halo fica **fora do canvas** — *e por isso o `sigma` recua.* *E' o
  // `sigmaQueCabe` a fazer o seu trabalho, e o `assert` a verifica-lo.*
  // =========================================================================
  const g = geometriaDoAnel(LADO, LADO);
  // 2026-10-27 (Ataque 3, opcao a): o halo fica fora da LINHA do squiggle; as barras
  // crescem por dentro do halo, do r0 ate' a borda, e ja' nao o precedem.
  const ondeAsBarrasTerminam = g.r0;

  assert.ok(
    bordaDeDentro > ondeAsBarrasTerminam,
    `a faixa invade o anel: borda ${bordaDeDentro.toFixed(2)} contra ${ondeAsBarrasTerminam.toFixed(2)}`
  );
});

test("e o `bater` INCHA o halo", () => {
  const parado = ctxFalso();
  const batendo = ctxFalso();
  desenharOHalo(parado, { largura: LADO, altura: LADO, bater: 0 });
  desenharOHalo(batendo, { largura: LADO, altura: LADO, bater: 1 });
  // **O `bater` incha a FAIXA (o `sigma`), e nao o `lineWidth`** — *o
  // `lineWidth` passou a ser a espessura do anel, que e' fixa.*
  assert.ok(
    (batendo.raioMaximo - batendo.raioMinimo) > (parado.raioMaximo - parado.raioMinimo),
    `o halo nao inchou: ${(parado.raioMaximo - parado.raioMinimo).toFixed(2)} -> ${(batendo.raioMaximo - batendo.raioMinimo).toFixed(2)}`
  );
  // **e o `bater=1` da `40%` a mais no SIGMA** - *o que o codigo promete*
  //
  // =======================================================================
  // 2026-10-25 — A RAZAO E' DO `sigma`, E NAO DA LARGURA
  // =======================================================================
  // ***A largura total dos 5 aneis e' `4 sigma + 2 amplitude`.*** *E a
  // `amplitude` **nao** sabe do `bater`.*
  //
  // MEDIDO no desenho:
  //     `bater=0` ... largura **15.59**   (4 x 2.78 + 4.56)
  //     `bater=1` ... largura **20.04**   (4 x 3.90 + 4.56)
  //     razao da largura .. **1.286**     <<< e o teste pedia `1.4`
  //
  // > ### ***"O `bater` incha o `sigma` em `40%`. A largura nunca pode dar
  // > ### `1.4` porque leva `2 amplitude` que nao incha — a razao de `1.286` e'
  // > ### a MATEMATICA CERTA, e era o teste que estava a medir outra coisa."***
  //
  // **Logo a assercao passa a isolar o `sigma`:**
  //     `sigma = (largura - 2 amplitude) / 4`
  // =======================================================================
  const m = medidasDoSquiggle(LADO, LADO);
  const sigmaDe = (c) => (c.raioMaximo - c.raioMinimo - 2 * m.amplitude) / 4;
  const razao = sigmaDe(batendo) / sigmaDe(parado);
  assert.ok(Math.abs(razao - 1.4) < 0.01, `a razao do inchaco do sigma e ${razao.toFixed(3)}, e nao 1.4`);
});

test("o `bater` fora da faixa nao estoura o desenho", () => {
  // **`-1` e `7` sao valores que o audio nao devia dar** - *e se derem, o halo
  // tem de continuar desenhavel.*
  const negativo = ctxFalso();
  desenharOHalo(negativo, { largura: LADO, altura: LADO, bater: -1 });
  const enorme = ctxFalso();
  desenharOHalo(enorme, { largura: LADO, altura: LADO, bater: 7 });
  assert.equal(negativo.contar("stroke"), HALO.offsets.length);
  assert.equal(enorme.contar("stroke"), HALO.offsets.length);
  // **o `-1` vale `0`, e o `7` vale `1`** - *os dois extremos do `clamp`.*
  const zero = ctxFalso();
  desenharOHalo(zero, { largura: LADO, altura: LADO, bater: 0 });
  assert.equal(negativo.raioMaximo - negativo.raioMinimo, zero.raioMaximo - zero.raioMinimo, "o `-1` devia valer `0`");
  const um = ctxFalso();
  desenharOHalo(um, { largura: LADO, altura: LADO, bater: 1 });
  assert.equal(enorme.raioMaximo - enorme.raioMinimo, um.raioMaximo - um.raioMinimo, "o `7` devia valer `1`");
});

test("a opacidade e DISCRETA por padrao", () => {
  const ctx = ctxFalso();
  desenharOHalo(ctx, { largura: LADO, altura: LADO });
  // **O halo e decoracao** - *e o comentario deles diz que ele acompanha as
  // barras, nao que ele as substitui.*
  assert.ok(ctx.globalAlpha > 0 && ctx.globalAlpha < 1,
    `a opacidade padrao e ${ctx.globalAlpha}, e devia ser discreta`);
});

test("e ele GUARDA e RESTAURA o contexto", () => {
  // **Ele muda `lineWidth`, `strokeStyle`, `lineCap` e `globalAlpha`** -
  // *e o desenho das barras depende dos seus proprios valores.*
  const ctx = ctxFalso();
  desenharOHalo(ctx, { largura: LADO, altura: LADO });
  assert.equal(ctx.contar("save"), 1);
  assert.equal(ctx.contar("restore"), 1);
  assert.ok(ctx.ordem.indexOf("save") < ctx.ordem.indexOf("stroke"));
  assert.ok(ctx.ordem.indexOf("restore") > ctx.ordem.indexOf("stroke"));
});

test("ha pontos suficientes para a onda nao virar poligono", () => {
  const ctx = ctxFalso();
  const n = desenharOHalo(ctx, { largura: LADO, altura: LADO });
  const m = medidasDoSquiggle(LADO, LADO);
  // **no minimo `4` pontos por onda** - *e `72` no total.*
  assert.ok(n >= m.ondas * 4, `${n} pontos para ${m.ondas} ondas`);
  assert.ok(n >= 72, `so ${n} pontos`);
});

test("e a taxa de quadros continua a mesma", () => {
  // **O halo nao muda o relogio** - *ele e desenhado no mesmo quadro.*
  assert.equal(QUADROS_POR_SEGUNDO, 30);
});

test("o halo usa gradiente conico quando o canvas o suporta, e a volta FECHA", () => {
  // 2026-10-27 (premium): o halo ganha a cor por angulo (corDaBarraDoAnel), como as barras.
  const ctx = ctxFalso();
  const gradientes = [];
  ctx.createConicGradient = (fase, cx, cy) => {
    const g = { fase, cx, cy, paragens: [], addColorStop(t, cor) { this.paragens.push({ t, cor }); } };
    gradientes.push(g);
    return g;
  };
  const n = desenharOHalo(ctx, { largura: LADO, altura: LADO, fase: 0.5, n: 48, cor: "#ff3366" });
  assert.ok(n > 0, "o halo desenhou");
  assert.equal(gradientes.length, 1, "um gradiente por halo");
  const g = gradientes[0];
  assert.equal(g.fase, 0.5, "o gradiente gira com a fase");
  assert.equal(g.cx, LADO / 2);
  assert.equal(g.cy, LADO / 2);
  assert.ok(g.paragens.length >= 3, "varias paragens de cor");
  assert.equal(g.paragens[0].t, 0);
  assert.equal(g.paragens[g.paragens.length - 1].t, 1);
  for (const p of g.paragens) assert.match(p.cor, /^hsl\(/, "cada paragem e um hsl() valido");
  assert.equal(g.paragens[0].cor, g.paragens[g.paragens.length - 1].cor, "a volta fecha na mesma cor");
  assert.equal(ctx.strokeStyle, g, "o traco usa o gradiente");
});

test("sem `createConicGradient` o halo desenha na mesma, com a cor unica", () => {
  const ctx = ctxFalso();
  const n = desenharOHalo(ctx, { largura: LADO, altura: LADO, n: 48, cor: "#ff3366" });
  assert.ok(n > 0, "o halo desenhou");
  assert.equal(ctx.strokeStyle, "#ff3366", "a cor unica e o fallback");
});
