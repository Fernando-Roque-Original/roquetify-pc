import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

import {
  CHAVE_AURA_CAPA,
  CHAVE_CENA_VITRINE,
  MODOS_CENA_VITRINE,
  ROTULOS_CENA_VITRINE,
  proximaCenaVitrine,
  lerCenaVitrine,
  salvarCenaVitrine,
  carregarPreferenciaAura,
  salvarPreferenciaAura,
  paletaDeterministicaDaFaixa,
  extrairPaletaDePixels,
  extrairPaletaDaImagem,
  aplicarAuraNoDocumento,
  descreverSeloDeAudio,
} from "../src/ambiente-da-capa.mjs";

import {
  GALERIA_DE_TEMAS,
  TEMAS_ASSIMILADOS,
} from "../src/galeria-de-temas.mjs";

import { temFundoClaro } from "../src/preset-de-tema.mjs";

const RE_HEX = /^#[0-9a-f]{6}$/;
const RE_RGB = /^(\d{1,3}), (\d{1,3}), (\d{1,3})$/;

function validarPaleta(paleta) {
  assert.ok(paleta && typeof paleta === "object", "paleta deve ser objeto");
  assert.match(paleta.primaria, RE_HEX, `primaria invalida: ${paleta.primaria}`);
  assert.match(paleta.secundaria, RE_HEX, `secundaria invalida: ${paleta.secundaria}`);
  assert.match(paleta.rgbPrimaria, RE_RGB, `rgbPrimaria invalido: ${paleta.rgbPrimaria}`);
  assert.match(paleta.rgbSecundaria, RE_RGB, `rgbSecundaria invalido: ${paleta.rgbSecundaria}`);

  for (const rgbStr of [paleta.rgbPrimaria, paleta.rgbSecundaria]) {
    const [, r, g, b] = rgbStr.match(RE_RGB);
    for (const canal of [Number(r), Number(g), Number(b)]) {
      assert.ok(canal >= 0 && canal <= 255, `canal fora de 0..255: ${canal}`);
    }
  }
}

function criarStorageFalso({ falharLeitura = false, falharEscrita = false } = {}) {
  const mapa = new Map();
  return {
    mapa,
    getItem(chave) {
      if (falharLeitura) throw new Error("StorageBlocked");
      return mapa.has(chave) ? mapa.get(chave) : null;
    },
    setItem(chave, valor) {
      if (falharEscrita) {
        const err = new Error("QuotaExceededError");
        err.name = "QuotaExceededError";
        throw err;
      }
      mapa.set(chave, String(valor));
    },
  };
}

function criarDocFalso() {
  const props = new Map();
  return {
    props,
    documentElement: {
      dataset: {},
      style: {
        setProperty(chave, valor) {
          props.set(chave, valor);
        },
      },
    },
  };
}

function montarRgba(pixels) {
  const saida = new Uint8ClampedArray(pixels.length * 4);
  for (let i = 0; i < pixels.length; i += 1) {
    const [r, g, b, a = 255] = pixels[i];
    saida[i * 4] = r;
    saida[i * 4 + 1] = g;
    saida[i * 4 + 2] = b;
    saida[i * 4 + 3] = a;
  }
  return saida;
}

test("constantes de chaves, modos e rótulos da vitrine estão congeladas e corretas", () => {
  assert.equal(CHAVE_AURA_CAPA, "roquetify:aura-capa");
  assert.equal(CHAVE_CENA_VITRINE, "roquetify:vitrine-cena");
  assert.deepEqual(MODOS_CENA_VITRINE, ["padrao", "cinema", "vinil"]);
  assert.equal(Object.isFrozen(MODOS_CENA_VITRINE), true);
  assert.deepEqual(ROTULOS_CENA_VITRINE, {
    padrao: "Cena: Padrão",
    cinema: "Cena: Cinema",
    vinil: "Cena: Vinil",
  });
  assert.equal(Object.isFrozen(ROTULOS_CENA_VITRINE), true);
});

test("paletaDeterministicaDaFaixa é determinística, válida em HEX + RGB e varia entre faixas", () => {
  const faixaA = { id: "trk-01", name: "Midnight City", creator: "M83" };
  const faixaAAlt = { id: "trk-01", title: "Midnight City", artist: "M83" };
  const faixaB = { id: "trk-02", name: "Instant Crush", creator: "Daft Punk" };

  const p1 = paletaDeterministicaDaFaixa(faixaA);
  const p2 = paletaDeterministicaDaFaixa(faixaAAlt);
  const p3 = paletaDeterministicaDaFaixa(faixaB);

  validarPaleta(p1);
  validarPaleta(p2);
  validarPaleta(p3);

  assert.deepEqual(p1, p2, "mesma faixa com title/artist deve gerar a mesma paleta");
  assert.notEqual(p1.primaria, p3.primaria, "faixas diferentes devem gerar cores distintas");
  assert.notEqual(p1.primaria, p1.secundaria, "primaria e secundaria devem diferir");

  // Entrada nula/vazia nunca lança e retorna paleta válida.
  validarPaleta(paletaDeterministicaDaFaixa(null));
  validarPaleta(paletaDeterministicaDaFaixa(undefined));
});

test("extrairPaletaDePixels detecta cores vibrantes reais e ignora preto, branco, cinza e transparente", () => {
  const fallback = { id: "fb", name: "Fallback", creator: "Artista" };
  const pixels = [
    // Pixels que DEVEM ser ignorados:
    [0, 0, 0, 255],         // preto puro (l = 0)
    [15, 10, 12, 255],      // muito escuro (l < 0.14)
    [255, 255, 255, 255],   // branco puro (l = 1)
    [245, 240, 245, 255],   // muito claro (l > 0.88)
    [128, 128, 128, 255],   // cinza dessaturado (s = 0)
    [255, 0, 0, 40],        // transparente (a < 128)
    // Pixels vibrantes reais: maioria azul vibrante + minoria laranja distante (>= 60°)
    [32, 120, 240, 255],
    [32, 120, 240, 255],
    [32, 120, 240, 255],
    [32, 120, 240, 255],
    [240, 128, 24, 255],
    [240, 128, 24, 255],
  ];

  const paleta = extrairPaletaDePixels(montarRgba(pixels), fallback);
  validarPaleta(paleta);
  assert.equal(paleta.primaria, "#2078f0");
  assert.equal(paleta.rgbPrimaria, "32, 120, 240");
  assert.equal(paleta.secundaria, "#f08018");
  assert.equal(paleta.rgbSecundaria, "240, 128, 24");
});

test("extrairPaletaDePixels desloca +42° quando só existe um setor de matiz e cai em fallback quando vazio/cinza", () => {
  const fallbackItem = { id: "fb-gray", name: "Cinza", creator: "Teste" };

  // Apenas um setor vibrante (vermelho): secundaria é gerada deslocando +42°.
  const mono = extrairPaletaDePixels(montarRgba([[230, 40, 40, 255], [230, 40, 40, 255]]), fallbackItem);
  validarPaleta(mono);
  assert.equal(mono.primaria, "#e62828");
  assert.notEqual(mono.secundaria, mono.primaria);

  // Buffer vazio, nulo ou só cinza/transparente -> cai exatamente em paletaDeterministicaDaFaixa.
  const esperadoFallback = paletaDeterministicaDaFaixa(fallbackItem);
  assert.deepEqual(extrairPaletaDePixels(new Uint8ClampedArray(0), fallbackItem), esperadoFallback);
  assert.deepEqual(extrairPaletaDePixels(null, fallbackItem), esperadoFallback);
  assert.deepEqual(
    extrairPaletaDePixels(
      montarRgba([
        [0, 0, 0, 255],
        [255, 255, 255, 255],
        [120, 122, 124, 255],
        [200, 30, 30, 0],
      ]),
      fallbackItem
    ),
    esperadoFallback
  );
});

test("extrairPaletaDaImagem é resiliente a CORS SecurityError, imagem nula/incompleta e extrai de canvas válido", () => {
  const fallbackItem = { id: "cors-1", name: "Track CORS", creator: "Label" };
  const esperadoFallback = paletaDeterministicaDaFaixa(fallbackItem);

  // Imagem nula ou incompleta
  assert.deepEqual(extrairPaletaDaImagem(null, fallbackItem), esperadoFallback);
  assert.deepEqual(extrairPaletaDaImagem({ complete: false, naturalWidth: 300 }, fallbackItem), esperadoFallback);
  assert.deepEqual(extrairPaletaDaImagem({ complete: true, naturalWidth: 0 }, fallbackItem), esperadoFallback);

  // Canvas contaminado por CORS (getImageData lança SecurityError)
  const imgCors = {
    complete: true,
    naturalWidth: 300,
    ownerDocument: {
      createElement() {
        return {
          width: 0,
          height: 0,
          getContext() {
            return {
              drawImage() {},
              getImageData() {
                const err = new Error("The canvas has been tainted by cross-origin data.");
                err.name = "SecurityError";
                throw err;
              },
            };
          },
        };
      },
    },
  };
  assert.deepEqual(extrairPaletaDaImagem(imgCors, fallbackItem), esperadoFallback);

  // Canvas válido 16x16 com cor real verde vibrante
  const pixelsVerdes = montarRgba([[30, 215, 96, 255], [30, 215, 96, 255]]);
  let tamanhoCanvas = null;
  const imgOk = {
    complete: true,
    naturalWidth: 500,
    ownerDocument: {
      createElement(tag) {
        assert.equal(tag, "canvas");
        const canvas = {
          width: 0,
          height: 0,
          getContext() {
            return {
              drawImage(_img, _x, _y, w, h) {
                tamanhoCanvas = [canvas.width, canvas.height, w, h];
              },
              getImageData() {
                return { data: pixelsVerdes };
              },
            };
          },
        };
        return canvas;
      },
    },
  };
  const extraida = extrairPaletaDaImagem(imgOk, fallbackItem);
  validarPaleta(extraida);
  assert.deepEqual(tamanhoCanvas, [16, 16, 16, 16]);
  assert.equal(extraida.primaria, "#1ed760");
  assert.equal(extraida.rgbPrimaria, "30, 215, 96");
});

test("aplicarAuraNoDocumento grava variáveis CSS e dataset corretamente", () => {
  const doc = criarDocFalso();
  const paleta = {
    primaria: "#cba6f7",
    secundaria: "#89b4fa",
    rgbPrimaria: "203, 166, 247",
    rgbSecundaria: "137, 180, 250",
  };

  const aplicadaAtiva = aplicarAuraNoDocumento(doc, paleta, true);
  assert.deepEqual(aplicadaAtiva, paleta);
  assert.equal(doc.props.get("--aura-primaria"), "203, 166, 247");
  assert.equal(doc.props.get("--aura-secundaria"), "137, 180, 250");
  assert.equal(doc.props.get("--aura-opacidade"), "1");
  assert.equal(doc.documentElement.dataset.auraCapa, "ativa");

  aplicarAuraNoDocumento(doc, paleta, false);
  assert.equal(doc.props.get("--aura-opacidade"), "0");
  assert.equal(doc.documentElement.dataset.auraCapa, "desligada");

  assert.equal(aplicarAuraNoDocumento(null, paleta, true), null);
});

test("cenas da vitrine e preferência de aura: ciclo, leitura e persistência segura", () => {
  // Ciclo de cenas
  assert.equal(proximaCenaVitrine("padrao"), "cinema");
  assert.equal(proximaCenaVitrine("cinema"), "vinil");
  assert.equal(proximaCenaVitrine("vinil"), "padrao");
  assert.equal(proximaCenaVitrine("desconhecida"), "padrao");
  assert.equal(proximaCenaVitrine(null), "padrao");

  // Persistência da cena
  const storage = criarStorageFalso();
  assert.equal(lerCenaVitrine(storage), "padrao");
  assert.equal(salvarCenaVitrine(storage, "invalida"), false);
  assert.equal(salvarCenaVitrine(storage, "cinema"), true);
  assert.equal(storage.mapa.get(CHAVE_CENA_VITRINE), "cinema");
  assert.equal(lerCenaVitrine(storage), "cinema");
  assert.equal(salvarCenaVitrine(storage, "vinil"), true);
  assert.equal(lerCenaVitrine(storage), "vinil");

  // Storage corrompido ou bloqueado
  storage.mapa.set(CHAVE_CENA_VITRINE, "modo-alien");
  assert.equal(lerCenaVitrine(storage), "padrao");
  assert.equal(lerCenaVitrine(criarStorageFalso({ falharLeitura: true })), "padrao");
  assert.equal(salvarCenaVitrine(criarStorageFalso({ falharEscrita: true }), "cinema"), false);

  // Preferência de aura
  const stAura = criarStorageFalso();
  assert.equal(carregarPreferenciaAura(stAura), true);
  assert.equal(salvarPreferenciaAura(stAura, false), true);
  assert.equal(stAura.mapa.get(CHAVE_AURA_CAPA), "0");
  assert.equal(carregarPreferenciaAura(stAura), false);

  stAura.mapa.set(CHAVE_AURA_CAPA, "false");
  assert.equal(carregarPreferenciaAura(stAura), false);

  assert.equal(salvarPreferenciaAura(stAura, true), true);
  assert.equal(stAura.mapa.get(CHAVE_AURA_CAPA), "1");
  assert.equal(carregarPreferenciaAura(stAura), true);

  assert.equal(carregarPreferenciaAura(criarStorageFalso({ falharLeitura: true })), true);
  assert.equal(salvarPreferenciaAura(criarStorageFalso({ falharEscrita: true }), false), false);
});

test("descreverSeloDeAudio cobre DSP ativo, EQ ativo, Offline e estado plano", () => {
  // DSP ativo
  const com8d = descreverSeloDeAudio({ efeitoDsp: "oito_d" });
  assert.equal(com8d.destaque, true);
  assert.match(com8d.texto, /8D/);

  const comVapor = descreverSeloDeAudio({ efeitoDsp: "vaporwave" });
  assert.equal(comVapor.destaque, true);
  assert.match(comVapor.texto, /Vaporwave/);

  const comLowpass = descreverSeloDeAudio({ efeitoDsp: "lowpass" });
  assert.equal(comLowpass.destaque, true);
  assert.match(comLowpass.texto, /Baixa fidelidade/);

  // EQ ativo com preset não-plano
  const comEq = descreverSeloDeAudio({ eqAtivo: true, eqPreset: "rock" });
  assert.equal(comEq.destaque, true);
  assert.equal(comEq.texto, "EQ · Rock");

  // EQ ativo mas plano -> não entra como efeito ativo
  const eqPlano = descreverSeloDeAudio({ eqAtivo: true, eqPreset: "plano", sourceLabel: "YouTube" });
  assert.equal(eqPlano.destaque, false);
  assert.equal(eqPlano.texto, "YouTube");
  assert.equal(eqPlano.titulo, "Abrir equalizador e efeitos de estúdio");

  // Combinação DSP + EQ + Offline
  const combinado = descreverSeloDeAudio({
    eqAtivo: true,
    eqPreset: "baixo",
    efeitoDsp: "subgrave",
    isOffline: true,
  });
  assert.equal(combinado.destaque, true);
  assert.equal(combinado.texto, "Sub-grave · EQ · Baixo · Offline");

  // Apenas Offline
  const soOffline = descreverSeloDeAudio({ isOffline: true });
  assert.equal(soOffline.texto, "Offline");
  assert.equal(soOffline.destaque, true);

  // Estado completamente plano sem sourceLabel
  const vazio = descreverSeloDeAudio();
  assert.deepEqual(vazio, {
    texto: "",
    destaque: false,
    titulo: "Abrir equalizador e efeitos de estúdio",
  });
});

test("src/ambiente-da-capa.mjs tem zero innerHTML e zero imports com ?v=", async () => {
  const fonte = await readFile(new URL("../src/ambiente-da-capa.mjs", import.meta.url), "utf8");
  const semComentarios = fonte
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .replace(/^\s*\/\/.*$/gm, " ");

  assert.equal(/innerHTML/i.test(semComentarios), false, "src/ambiente-da-capa.mjs não pode usar innerHTML");
  assert.equal(/\?v=/.test(semComentarios), false, "src/ambiente-da-capa.mjs não pode ter import com ?v=");
});

test("4 temas MIT assimilados integrados na galeria e classificados corretamente no preset-de-tema", () => {
  assert.equal(GALERIA_DE_TEMAS.length, 16);
  assert.deepEqual(
    TEMAS_ASSIMILADOS.map((t) => t.id),
    ["catppuccin", "dracula", "amethyst", "nord"]
  );
  for (const tema of TEMAS_ASSIMILADOS) {
    assert.match(tema.credito, /MIT/i);
    assert.equal(temFundoClaro(tema.id), false, `${tema.id} é tema escuro`);
  }
  // E os dois temas claros do Roquetify também reconhecidos no preset-de-tema
  assert.equal(temFundoClaro("paper"), true);
  assert.equal(temFundoClaro("mint"), true);
  assert.equal(temFundoClaro("ocean"), false);
  assert.equal(temFundoClaro("wine"), false);
});

test("zero ilhas na Onda 4: todos os 6 novos módulos estão importados em src/app.js e no SHELL do sw.js", async () => {
  const app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  const sw = await readFile(new URL("../sw.js", import.meta.url), "utf8");
  const modulosOnda4 = [
    "fila-shuffle.mjs",
    "lista-bloqueio.mjs",
    "playlists-inteligentes.mjs",
    "paleta-de-comandos.mjs",
    "estudio-controles.mjs",
    "ambiente-da-capa.mjs",
  ];
  for (const mod of modulosOnda4) {
    assert.ok(app.includes(`./${mod}`), `src/app.js não importa ./${mod}`);
    assert.ok(sw.includes(`./src/${mod}`), `sw.js SHELL não contém ./src/${mod}`);
  }
});
