import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import {
  calcularPontoDaOnda,
  desenharBarraOndulada
} from "../src/barra-ondulada.mjs";

import {
  FREQUENCIAS_EQ_10,
  ROTULOS_EQ_10,
  calcularCurvaDeRespostaEQ,
  desenharCurvaEEspectroEQ,
  normalizarTempoETom,
  aplicarVelocidadeETomNoAudio,
  formatarRotuloVelocidade,
  exportarLinhasParaLrc,
  gerarPaletaCincoCoresDeterministica
} from "../src/vitrine-estudio.mjs";

function criarCanvasMock({ clientWidth = 300, clientHeight = 26, width = 300, height = 26 } = {}) {
  const chamadas = [];
  let mutacoesDimensao = 0;
  let _width = width;
  let _height = height;

  const ctx = {
    lineCap: "butt",
    lineJoin: "miter",
    lineWidth: 1,
    strokeStyle: "#000",
    fillStyle: "#000",
    shadowColor: "transparent",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    save() {
      chamadas.push({ op: "save" });
    },
    restore() {
      chamadas.push({ op: "restore" });
    },
    setTransform(a, b, c, d, e, f) {
      chamadas.push({ op: "setTransform", args: [a, b, c, d, e, f] });
    },
    clearRect(x, y, w, h) {
      chamadas.push({ op: "clearRect", args: [x, y, w, h] });
    },
    beginPath() {
      chamadas.push({ op: "beginPath" });
    },
    closePath() {
      chamadas.push({ op: "closePath" });
    },
    moveTo(x, y) {
      chamadas.push({ op: "moveTo", x, y });
    },
    lineTo(x, y) {
      chamadas.push({ op: "lineTo", x, y });
    },
    quadraticCurveTo(cpx, cpy, x, y) {
      chamadas.push({ op: "quadraticCurveTo", cpx, cpy, x, y });
    },
    arc(x, y, r, start, end) {
      chamadas.push({ op: "arc", x, y, r, start, end });
    },
    fillRect(x, y, w, h) {
      chamadas.push({ op: "fillRect", x, y, w, h, fillStyle: this.fillStyle });
    },
    setLineDash(padrao) {
      chamadas.push({ op: "setLineDash", padrao: [...padrao] });
    },
    createLinearGradient(x0, y0, x1, y1) {
      const stops = [];
      const grad = {
        x0, y0, x1, y1, stops,
        addColorStop(offset, color) {
          stops.push({ offset, color });
        }
      };
      chamadas.push({ op: "createLinearGradient", grad });
      return grad;
    },
    stroke() {
      chamadas.push({
        op: "stroke",
        strokeStyle: this.strokeStyle,
        lineWidth: this.lineWidth
      });
    },
    fill() {
      chamadas.push({
        op: "fill",
        fillStyle: this.fillStyle
      });
    }
  };

  const canvas = {
    clientWidth,
    clientHeight,
    get width() {
      return _width;
    },
    set width(v) {
      mutacoesDimensao += 1;
      _width = v;
    },
    get height() {
      return _height;
    },
    set height(v) {
      mutacoesDimensao += 1;
      _height = v;
    },
    getContext(tipo) {
      return tipo === "2d" ? ctx : null;
    }
  };

  return {
    canvas,
    ctx,
    chamadas,
    getMutacoesDimensao: () => mutacoesDimensao
  };
}

function rgbParaSaturacaoHsl([r, g, b]) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;
  if (delta === 0) return 0;
  const l = (max + min) / 2;
  return delta / (1 - Math.abs(2 * l - 1));
}

// ============================================================================
// Módulo 1: src/barra-ondulada.mjs
// ============================================================================

test("calcularPontoDaOnda: suaviza extremidades com smoothstep cúbico e mantém seno puro no miolo", () => {
  const base = {
    inicioX: 10,
    fimX: 110,
    centroY: 13,
    amplitudePx: 4,
    comprimentoOndaPx: 20,
    faseRad: 0
  };

  // Bordas exatas retornam centroY (envelope = 0)
  assert.equal(calcularPontoDaOnda({ ...base, x: 10 }), 13);
  assert.equal(calcularPontoDaOnda({ ...base, x: 110 }), 13);
  assert.equal(calcularPontoDaOnda({ ...base, x: 4 }), 13);
  assert.equal(calcularPontoDaOnda({ ...base, x: 120 }), 13);

  // Ponto no meio do taper esquerdo (5px -> t = 0.5 -> smoothstep = 0.5)
  // x - inicioX = 5 -> (5/20)*2pi = pi/2 -> sin = 1 -> y = 13 + 4 * 0.5 = 15
  assert.ok(Math.abs(calcularPontoDaOnda({ ...base, x: 15 }) - 15) < 1e-9);

  // Miolo fora dos 10px de taper (x = 35 -> x - inicioX = 25 -> 1.25 ciclos -> sin = 1 -> y = 17)
  assert.ok(Math.abs(calcularPontoDaOnda({ ...base, x: 35 }) - 17) < 1e-9);

  // Fase desloca corretamente (faseRad = pi/2 zera sin(pi/2 - pi/2))
  assert.ok(Math.abs(calcularPontoDaOnda({ ...base, x: 35, faseRad: Math.PI / 2 }) - 13) < 1e-9);
});

test("calcularPontoDaOnda: escala sem NaN em trechos curtos (<20px) e degenerados", () => {
  for (const largura of [0, -5, 1, 6, 12, 19.5]) {
    const yMeio = calcularPontoDaOnda({
      x: 10 + largura / 2,
      inicioX: 10,
      fimX: 10 + largura,
      centroY: 20,
      amplitudePx: 3.5,
      comprimentoOndaPx: 24,
      faseRad: 0.4
    });
    assert.equal(Number.isFinite(yMeio), true, `esperava número finito para largura=${largura}`);
    assert.ok(Math.abs(yMeio - 20) <= 3.5 + 1e-9);
  }

  assert.equal(
    calcularPontoDaOnda({ x: 50, inicioX: 10, fimX: 100, centroY: 12, amplitudePx: 0, comprimentoOndaPx: 24, faseRad: 0 }),
    12
  );
});

test("desenharBarraOndulada: protege contra canvas ausente, sem contexto ou largura <= 0", () => {
  assert.deepEqual(desenharBarraOndulada(null), { progressoX: 0, ampEfetiva: 0, largura: 0, altura: 0 });
  assert.deepEqual(desenharBarraOndulada({}), { progressoX: 0, ampEfetiva: 0, largura: 0, altura: 0 });
  assert.deepEqual(
    desenharBarraOndulada({ clientWidth: 200, clientHeight: 20, getContext: () => null }),
    { progressoX: 0, ampEfetiva: 0, largura: 0, altura: 0 }
  );

  const mockZero = criarCanvasMock({ clientWidth: 0, clientHeight: 26, width: 0, height: 26 });
  const resZero = desenharBarraOndulada(mockZero.canvas, { progresso: 0.5, amplitude: 1 });
  assert.deepEqual(resZero, { progressoX: 0, ampEfetiva: 0, largura: 0, altura: 0 });
  assert.equal(mockZero.chamadas.length, 0);
});

function extrairCaminhoPorCorTraco(chamadas, corEsperada) {
  let atual = [];
  for (const c of chamadas) {
    if (c.op === "beginPath") {
      atual = [];
    } else if (c.op === "moveTo" || c.op === "lineTo") {
      atual.push(c);
    } else if (c.op === "stroke" && c.strokeStyle === corEsperada) {
      return atual;
    }
  }
  return [];
}

test("desenharBarraOndulada: linha reta quando pausado (ampEfetiva < 0.12) e ondulada quando tocando", () => {
  const mockPausado = criarCanvasMock({ clientWidth: 212, clientHeight: 26, width: 212, height: 26 });
  const rPausado = desenharBarraOndulada(mockPausado.canvas, {
    progresso: 0.5,
    amplitude: 0,
    corMarca: "#ff4d9d",
    variante: "dock"
  });
  assert.equal(rPausado.largura, 212);
  assert.equal(rPausado.altura, 26);
  assert.equal(rPausado.ampEfetiva, 0);
  // padX = 6 -> inicioX = 6, fimTotalX = 206 -> 50% = 106
  assert.equal(rPausado.progressoX, 106);

  const caminhoPausado = extrairCaminhoPorCorTraco(mockPausado.chamadas, "#ff4d9d");
  assert.equal(caminhoPausado.length, 2);
  assert.equal(caminhoPausado[0].op, "moveTo");
  assert.equal(caminhoPausado[0].x, 6);
  assert.equal(caminhoPausado[0].y, 13);
  assert.equal(caminhoPausado[1].op, "lineTo");
  assert.equal(caminhoPausado[1].x, 106);
  assert.equal(caminhoPausado[1].y, 13);

  const mockAtivo = criarCanvasMock({ clientWidth: 212, clientHeight: 26, width: 212, height: 26 });
  const rAtivo = desenharBarraOndulada(mockAtivo.canvas, {
    progresso: 0.6,
    fase: 0.5,
    amplitude: 1,
    corMarca: "#22d3ee",
    variante: "vitrine"
  });
  assert.equal(rAtivo.ampEfetiva, 4.2);

  const caminhoOnda = extrairCaminhoPorCorTraco(mockAtivo.chamadas, "#22d3ee");
  assert.ok(caminhoOnda.length >= 60, `esperava >=60 vértices no trecho ondulado, veio ${caminhoOnda.length}`);
  assert.equal(caminhoOnda[0].y, 13);
  assert.equal(caminhoOnda[caminhoOnda.length - 1].y, 13);
  const pontosDeslocados = caminhoOnda.filter((p) => Math.abs(p.y - 13) > 0.25);
  assert.ok(pontosDeslocados.length >= 20, `esperava >=20 pontos ondulados, veio ${pontosDeslocados.length}`);
  assert.ok(caminhoOnda.every((p) => Math.abs(p.y - 13) <= 4.2 + 1e-6));
});

test("desenharBarraOndulada: variantes mini/dock/vitrine, hover, loop A-B e DPR sem mutação repetida", () => {
  const prevWindow = globalThis.window;
  globalThis.window = { devicePixelRatio: 2 };
  try {
    const mock = criarCanvasMock({ clientWidth: 200, clientHeight: 24, width: 200, height: 24 });

    const r1 = desenharBarraOndulada(mock.canvas, {
      progresso: 0.4,
      amplitude: 1,
      variante: "mini",
      hoverRatio: 0.75,
      loopA: 0.2,
      loopB: 0.8,
      temaClaro: true,
      corMarca: "#00aa88"
    });
    assert.equal(r1.ampEfetiva, 2.6);
    assert.equal(mock.canvas.width, 400);
    assert.equal(mock.canvas.height, 48);
    assert.equal(mock.getMutacoesDimensao(), 2);

    // Segunda chamada com mesmas dimensões NÃO deve mutar canvas.width / canvas.height
    desenharBarraOndulada(mock.canvas, {
      progresso: 0.45,
      amplitude: 0.5,
      variante: "dock"
    });
    assert.equal(mock.getMutacoesDimensao(), 2);

    // Verifica que hover desenhou ponto (arc) e loop A-B desenhou faixa (fillRect)
    assert.ok(mock.chamadas.some((c) => c.op === "arc"));
    assert.ok(mock.chamadas.some((c) => c.op === "fillRect"));
    assert.ok(mock.chamadas.some((c) => c.op === "setTransform" && c.args[0] === 2 && c.args[3] === 2));
  } finally {
    if (prevWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = prevWindow;
    }
  }
});

// ============================================================================
// Módulo 2: src/vitrine-estudio.mjs
// ============================================================================

test("FREQUENCIAS_EQ_10 e ROTULOS_EQ_10: constantes imutáveis de 10 bandas", () => {
  assert.equal(Object.isFrozen(FREQUENCIAS_EQ_10), true);
  assert.equal(Object.isFrozen(ROTULOS_EQ_10), true);
  assert.deepEqual([...FREQUENCIAS_EQ_10], [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]);
  assert.deepEqual([...ROTULOS_EQ_10], ["32", "64", "125", "250", "500", "1k", "2k", "4k", "8k", "16k"]);
});

test("calcularCurvaDeRespostaEQ: pico de banda única, simetria logarítmica e ausência de overshoot", () => {
  const curvaPlana = calcularCurvaDeRespostaEQ([], 96);
  assert.ok(curvaPlana instanceof Float32Array);
  assert.equal(curvaPlana.length, 96);
  assert.ok(curvaPlana.every((v) => v === 0));

  // Banda única em 1 kHz (índice 5) = +6 dB
  const ganhos1k = [0, 0, 0, 0, 0, 6, 0, 0, 0, 0];
  const curva1k = calcularCurvaDeRespostaEQ(ganhos1k, 301);
  const max1k = Math.max(...curva1k);
  assert.ok(Math.abs(max1k - 6) < 0.05, `esperava pico ~6 dB, veio ${max1k}`);

  // Verifica simetria em distância logarítmica ao redor de 1 kHz (500 Hz vs 2000 Hz)
  const logMin = Math.log2(20);
  const logMax = Math.log2(20000);
  const idxParaFreq = (f) => Math.round(((Math.log2(f) - logMin) / (logMax - logMin)) * 300);
  const val500 = curva1k[idxParaFreq(500)];
  const val2000 = curva1k[idxParaFreq(2000)];
  assert.ok(Math.abs(val500 - val2000) < 0.08, `simetria falhou: 500Hz=${val500}, 2kHz=${val2000}`);

  // Todas as 10 bandas em +8 dB: mistura suave sem ultrapassar +8 dB
  const todosMais8 = calcularCurvaDeRespostaEQ(new Array(10).fill(8), 96);
  assert.ok(todosMais8.every((v) => v >= 0 && v <= 8.001), "overshoot detectado em boost plano");

  // Entradas extremas (+30 / -30 dB) ficam sempre limitadas a [-14, 14] dB
  const extremoPos = calcularCurvaDeRespostaEQ(new Array(10).fill(30), 96);
  const extremoNeg = calcularCurvaDeRespostaEQ(new Array(10).fill(-30), 96);
  assert.ok(extremoPos.every((v) => v <= 14 && v >= -14));
  assert.ok(extremoNeg.every((v) => v <= 14 && v >= -14));
});

test("desenharCurvaEEspectroEQ: reamostra qualquer tamanho de bandas para 48 barras e desenha curva/pontos", () => {
  // Guarda de canvas nulo
  assert.deepEqual(desenharCurvaEEspectroEQ(null), { barrasDesenhadas: 0, pontosCurva: 0 });

  // Upsampling (4 bandas em escala 0..1) + EQ ativo
  const mockAtivo = criarCanvasMock({ clientWidth: 360, clientHeight: 140, width: 360, height: 140 });
  const rAtivo = desenharCurvaEEspectroEQ(mockAtivo.canvas, {
    bandas: [0.2, 0.8, 0.5, 0.9],
    ganhosDb: [4, 2, 0, -2, -1, 1, 3, 4, 2, 1],
    eqAtivo: true,
    corMarca: "#ff4d9d",
    temaClaro: false
  });
  assert.deepEqual(rAtivo, { barrasDesenhadas: 48, pontosCurva: 96 });
  // 10 pontos de frequência central desenhados via arc()
  const arcos = mockAtivo.chamadas.filter((c) => c.op === "arc");
  assert.equal(arcos.length, 10);
  // Gradientes criados para barras e preenchimento da curva
  assert.ok(mockAtivo.chamadas.filter((c) => c.op === "createLinearGradient").length >= 49);

  // Downsampling (128 bandas Uint8Array 0..255) + EQ inativo (tracejado)
  const mockInativo = criarCanvasMock({ clientWidth: 320, clientHeight: 120, width: 320, height: 120 });
  const espectro255 = new Uint8Array(128).fill(180);
  const rInativo = desenharCurvaEEspectroEQ(mockInativo.canvas, {
    bandas: espectro255,
    ganhosDb: [3, 3, 0, 0, 0, 0, 0, 0, 0, 0],
    eqAtivo: false,
    temaClaro: true
  });
  assert.deepEqual(rInativo, { barrasDesenhadas: 48, pontosCurva: 96 });
  assert.ok(mockInativo.chamadas.some((c) => c.op === "setLineDash" && c.padrao[0] === 5));

  // Espectro vazio desenha 0 barras mas mantém a curva de 96 pontos
  const mockVazio = criarCanvasMock({ clientWidth: 300, clientHeight: 120, width: 300, height: 120 });
  const rVazio = desenharCurvaEEspectroEQ(mockVazio.canvas, { bandas: [], ganhosDb: [] });
  assert.deepEqual(rVazio, { barrasDesenhadas: 0, pontosCurva: 96 });
});

test("normalizarTempoETom e aplicarVelocidadeETomNoAudio: limites, arredondamento e preservesPitch", () => {
  assert.deepEqual(normalizarTempoETom(), { velocidade: 1, manterTomOriginal: true });
  assert.deepEqual(normalizarTempoETom({ velocidade: 0.2 }), { velocidade: 0.5, manterTomOriginal: true });
  assert.deepEqual(normalizarTempoETom({ velocidade: 3.9 }), { velocidade: 2, manterTomOriginal: true });
  assert.deepEqual(normalizarTempoETom({ velocidade: 1.256, manterTomOriginal: false }), {
    velocidade: 1.26,
    manterTomOriginal: false
  });
  assert.deepEqual(normalizarTempoETom({ velocidade: NaN }), { velocidade: 1, manterTomOriginal: true });
  assert.deepEqual(normalizarTempoETom({ velocidade: null }), { velocidade: 1, manterTomOriginal: true });

  const audioMock = {};
  const aplicado1 = aplicarVelocidadeETomNoAudio(audioMock, { velocidade: 0.85, manterTomOriginal: false });
  assert.deepEqual(aplicado1, { velocidade: 0.85, manterTomOriginal: false });
  assert.equal(audioMock.playbackRate, 0.85);
  assert.equal(audioMock.defaultPlaybackRate, 0.85);
  assert.equal(audioMock.preservesPitch, false);
  assert.equal(audioMock.mozPreservesPitch, false);
  assert.equal(audioMock.webkitPreservesPitch, false);

  const aplicado2 = aplicarVelocidadeETomNoAudio(audioMock, { velocidade: 1.35, manterTomOriginal: true });
  assert.deepEqual(aplicado2, { velocidade: 1.35, manterTomOriginal: true });
  assert.equal(audioMock.preservesPitch, true);
  assert.equal(audioMock.mozPreservesPitch, true);
  assert.equal(audioMock.webkitPreservesPitch, true);

  // Não lança erro quando audioEl é nulo ou tem setter bloqueado
  assert.deepEqual(aplicarVelocidadeETomNoAudio(null, { velocidade: 1.5 }), {
    velocidade: 1.5,
    manterTomOriginal: true
  });
  const audioRestrito = {};
  Object.defineProperty(audioRestrito, "mozPreservesPitch", {
    set() {
      throw new Error("somente leitura");
    }
  });
  aplicarVelocidadeETomNoAudio(audioRestrito, { velocidade: 1.2, manterTomOriginal: false });
  assert.equal(audioRestrito.playbackRate, 1.2);
  assert.equal(audioRestrito.webkitPreservesPitch, false);
});

test("formatarRotuloVelocidade: formatação pt-BR e sufixos Slowed / Nightcore", () => {
  assert.equal(formatarRotuloVelocidade(1, true), "1,00×");
  assert.equal(formatarRotuloVelocidade(1, false), "1,00×");
  assert.equal(formatarRotuloVelocidade(0.98, false), "0,98×");
  assert.equal(formatarRotuloVelocidade(1.02, false), "1,02×");
  assert.equal(formatarRotuloVelocidade(0.85, false), "0,85× · Slowed");
  assert.equal(formatarRotuloVelocidade(0.85, true), "0,85×");
  assert.equal(formatarRotuloVelocidade(1.25, false), "1,25× · Nightcore");
  assert.equal(formatarRotuloVelocidade(1.25, true), "1,25×");
});

test("exportarLinhasParaLrc: metadados sanitizados, ordenação, rollover e karaokê palavra-a-palavra", () => {
  // Sem linhas válidas retorna string vazia mesmo com metadados
  assert.equal(exportarLinhasParaLrc([], { titulo: "Faixa" }), "");
  assert.equal(
    exportarLinhasParaLrc([{ ms: -10, text: "inválido" }, { ms: NaN, text: "x" }, { ms: 1000, text: "   " }], {
      titulo: "Faixa"
    }),
    ""
  );

  const lrc = exportarLinhasParaLrc(
    [
      {
        ms: 59996,
        text: "Linha rollover",
        words: [
          { ms: 59996, text: "Linha" },
          { ms: 60450, text: "rollover" }
        ]
      },
      { ms: 1250, text: "Primeira\nlinha" }
    ],
    {
      titulo: "Noite [Ao Vivo]\n2026",
      artista: "Banda Roquetify",
      album: "Estúdio"
    }
  );

  const esperado = [
    "[ti:Noite Ao Vivo 2026]",
    "[ar:Banda Roquetify]",
    "[al:Estúdio]",
    "[00:01.25] Primeira linha",
    "[01:00.00] <01:00.00> Linha <01:00.45> rollover"
  ].join("\n");
  assert.equal(lrc, esperado);
});

test("gerarPaletaCincoCoresDeterministica: determinismo, 5 triplas RGB válidas e saturação >= 0.38", () => {
  const p1 = gerarPaletaCincoCoresDeterministica("Daft Punk - Digital Love");
  const p2 = gerarPaletaCincoCoresDeterministica("Daft Punk - Digital Love");
  const p3 = gerarPaletaCincoCoresDeterministica("Tim Maia - Azul da Cor do Mar");

  assert.equal(p1.length, 5);
  assert.deepEqual(p1, p2);
  assert.notDeepEqual(p1, p3);

  // Testa sementes diversas + cor base cinza neutra + cor base saturada
  const casos = [
    gerarPaletaCincoCoresDeterministica(""),
    p1,
    p3,
    gerarPaletaCincoCoresDeterministica("capa-cinza", [128, 128, 128]),
    gerarPaletaCincoCoresDeterministica("capa-preta", [8, 8, 8]),
    gerarPaletaCincoCoresDeterministica("capa-azul", [28, 132, 240])
  ];

  for (const paleta of casos) {
    assert.equal(paleta.length, 5);
    for (const cor of paleta) {
      assert.equal(cor.length, 3);
      for (const canal of cor) {
        assert.equal(Number.isInteger(canal), true);
        assert.ok(canal >= 0 && canal <= 255);
      }
      const sat = rgbParaSaturacaoHsl(cor);
      assert.ok(sat >= 0.38, `cor acinzentada detectada: rgb(${cor.join(",")}) sat=${sat.toFixed(3)}`);
    }
  }
});

test("contratos dos módulos ESM: sem innerHTML, sem imports Node, sem backdrop-filter/will-change, pt-BR explícito", async () => {
  const arquivos = [
    new URL("../src/barra-ondulada.mjs", import.meta.url),
    new URL("../src/vitrine-estudio.mjs", import.meta.url)
  ];

  for (const url of arquivos) {
    const conteudo = await readFile(fileURLToPath(url), "utf8");
    assert.equal(/\.innerHTML\s*=/.test(conteudo), false, `innerHTML proibido em ${url.pathname}`);
    assert.equal(/from\s+["']node:/.test(conteudo), false, `import node: proibido em ${url.pathname}`);
    assert.equal(/backdrop-filter/i.test(conteudo), false, `backdrop-filter proibido em ${url.pathname}`);
    assert.equal(/will-change/i.test(conteudo), false, `will-change proibido em ${url.pathname}`);

    const chamadasLocale = [...conteudo.matchAll(/\.toLocale\w*\(([^)]*)\)/g)];
    for (const m of chamadasLocale) {
      assert.ok(m[1].includes('"pt-BR"') || m[1].includes("'pt-BR'"), `toLocale sem pt-BR explícito: ${m[0]}`);
    }
  }
});
