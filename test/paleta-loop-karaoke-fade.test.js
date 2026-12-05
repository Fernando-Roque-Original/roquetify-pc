import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  normalizarBuscaComando,
  pontuarComandoFuzzy,
  filtrarComandos,
  criarPaletaDeComandos,
} from "../src/paleta-de-comandos.mjs";
import {
  formatarTempoMarcador,
  criarLoopAB,
  criarFadeDeSono,
  calcularRmsPcm,
  devePularSilencioFinal,
} from "../src/estudio-controles.mjs";
import {
  parseWordSyncedLyrics,
  progressoDaLinha,
  ehLinhaInstrumental,
} from "../src/lyrics.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// ---------------------------------------------------------------------------
// Mock DOM mínimo para testar a Paleta de Comandos sem navegador
// ---------------------------------------------------------------------------
function criarMockDocument() {
  class MockClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    _syncFromAttr(val) {
      this._set = new Set(String(val ?? "").split(/\s+/).filter(Boolean));
    }
    add(...names) {
      for (const n of names) if (n) this._set.add(n);
      this._el._attrs.set("class", [...this._set].join(" "));
    }
    remove(...names) {
      for (const n of names) this._set.delete(n);
      this._el._attrs.set("class", [...this._set].join(" "));
    }
    contains(name) {
      return this._set.has(name);
    }
  }

  class MockElement {
    constructor(tagName, ownerDocument) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
      this.children = [];
      this.parentNode = null;
      this._attrs = new Map();
      this._listeners = new Map();
      this.classList = new MockClassList(this);
      this.textContent = "";
      this.value = "";
      this.open = false;
      this.focused = false;
      this.scrollCalls = [];
    }
    get firstChild() {
      return this.children[0] ?? null;
    }
    setAttribute(name, value) {
      const str = String(value);
      this._attrs.set(name, str);
      if (name === "class") this.classList._syncFromAttr(str);
      if (name === "open") this.open = true;
    }
    getAttribute(name) {
      return this._attrs.has(name) ? this._attrs.get(name) : null;
    }
    hasAttribute(name) {
      return this._attrs.has(name);
    }
    removeAttribute(name) {
      this._attrs.delete(name);
      if (name === "open") this.open = false;
    }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    addEventListener(type, fn) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this._listeners.get(type)?.delete(fn);
    }
    dispatchEvent(evento) {
      const ev = {
        target: this,
        defaultPrevented: false,
        preventDefault() {
          this.defaultPrevented = true;
        },
        ...evento,
      };
      for (const fn of this._listeners.get(ev.type) ?? []) {
        fn(ev);
      }
      return ev;
    }
    focus() {
      this.focused = true;
    }
    scrollIntoView(opts) {
      this.scrollCalls.push(opts);
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    querySelectorAll(selector) {
      const encontrados = [];
      const match = (el) => {
        if (selector.startsWith(".")) return el.classList.contains(selector.slice(1));
        return el.tagName === selector.toUpperCase();
      };
      const andar = (node) => {
        for (const c of node.children) {
          if (match(c)) encontrados.push(c);
          andar(c);
        }
      };
      andar(this);
      return encontrados;
    }
  }

  const doc = {
    createElement(tag) {
      return new MockElement(tag, doc);
    },
  };
  return doc;
}

// ===========================================================================
// 1. Paleta de Comandos — busca fuzzy e ordenação
// ===========================================================================
test("normalizarBuscaComando remove acentos, aplica minúsculas e faz trim", () => {
  assert.equal(normalizarBuscaComando("  Ação: Áudio ÉPICO  "), "acao: audio epico");
  assert.equal(normalizarBuscaComando(null), "");
});

test("pontuarComandoFuzzy respeita hierarquia: exato > prefixo > substring > secundário > subsequência > 0", () => {
  const exato = { titulo: "Equalizador" };
  const prefixo = { titulo: "Equalizador Gráfico" };
  const substring = { titulo: "Abrir Equalizador" };
  const secundario = { titulo: "Ajuste de Som", categoria: "Equalizador", palavrasChave: ["eq"] };
  const fuzzy = { titulo: "Espaço Quântico de Luz e Ar" }; // e-q-l-z-a...
  const semMatch = { titulo: "Tema Claro", categoria: "Aparência" };

  assert.equal(pontuarComandoFuzzy("", exato), 1);
  assert.equal(pontuarComandoFuzzy("   ", exato), 1);

  const pExato = pontuarComandoFuzzy("equalizador", exato);
  const pPrefixo = pontuarComandoFuzzy("equalizador", prefixo);
  const pSub = pontuarComandoFuzzy("equalizador", substring);
  const pSec = pontuarComandoFuzzy("equalizador", secundario);
  const pSem = pontuarComandoFuzzy("equalizador", semMatch);

  assert.ok(pExato > pPrefixo, `esperado exato (${pExato}) > prefixo (${pPrefixo})`);
  assert.ok(pPrefixo > pSub, `esperado prefixo (${pPrefixo}) > substring (${pSub})`);
  assert.ok(pSub > pSec, `esperado substring (${pSub}) > secundário (${pSec})`);
  assert.equal(pSem, 0);

  // Subsequência com bônus de início de palavra vence correspondência no meio
  const inicioPalavra = pontuarComandoFuzzy("lb", { titulo: "Loop B" });
  const meioPalavra = pontuarComandoFuzzy("lb", { titulo: "calabouço" });
  assert.ok(inicioPalavra > meioPalavra && meioPalavra > 0);

  // Tolerância a acentos na consulta e no título
  assert.ok(pontuarComandoFuzzy("acao", { titulo: "Ação Rápida" }) > 800);
  assert.ok(pontuarComandoFuzzy("eq", fuzzy) > 0);
});

test("filtrarComandos ordena por pontuação, preserva ordem em empates e respeita limite", () => {
  const itens = [
    { id: "sub", titulo: "Mudar Tema Escuro" },
    { id: "pref", titulo: "Tema Escuro" },
    { id: "emp1", titulo: "Favoritar", categoria: "Tema" },
    { id: "emp2", titulo: "Curtir", categoria: "Tema" },
    { id: "fora", titulo: "Volume Máximo" },
  ];

  const filtrados = filtrarComandos("tema", itens);
  assert.deepEqual(
    filtrados.map((x) => x.id),
    ["pref", "sub", "emp1", "emp2"]
  );

  // Consulta vazia preserva ordem e limita
  const muitos = Array.from({ length: 40 }, (_, i) => ({ id: i, titulo: `Item ${i}` }));
  assert.equal(filtrarComandos("", muitos).length, 28);
  assert.equal(filtrarComandos("", muitos, 5).length, 5);
  assert.deepEqual(
    filtrarComandos("", muitos, 3).map((x) => x.id),
    [0, 1, 2]
  );
});

// ===========================================================================
// 2. Paleta de Comandos — interação DOM + teclado + zero innerHTML
// ===========================================================================
test("criarPaletaDeComandos monta DOM acessível, navega com teclado, executa com Enter e fecha com Esc", () => {
  const doc = criarMockDocument();
  const dialogEl = doc.createElement("dialog");
  let showModalChamado = 0;
  let closeChamado = 0;
  dialogEl.showModal = () => {
    showModalChamado += 1;
    dialogEl.open = true;
  };
  dialogEl.close = () => {
    closeChamado += 1;
    dialogEl.open = false;
  };

  const comandos = [
    { id: "play", titulo: "Reproduzir / Pausar", categoria: "Player", atalho: "Espaço" },
    { id: "tema", titulo: "Tema Escuro", subtitulo: "Interface noturna", categoria: "Tema", atalho: "T" },
    { id: "loop", titulo: "Alternar Loop A–B", categoria: "Estúdio" },
  ];

  const executados = [];
  let fechouVezes = 0;

  const paleta = criarPaletaDeComandos({
    dialogEl,
    obterComandos: () => comandos,
    onExecutar: (item) => executados.push(item.id),
    onFechar: () => { fechouVezes += 1; },
  });

  const input = dialogEl.querySelector(".paleta-busca");
  const lista = dialogEl.querySelector(".paleta-lista");
  assert.ok(input, "deve criar input .paleta-busca");
  assert.ok(lista, "deve criar ul .paleta-lista");
  assert.equal(lista.getAttribute("role"), "listbox");

  // Abrir
  paleta.abrir();
  assert.equal(paleta.estaAberta(), true);
  assert.equal(showModalChamado, 1);
  assert.equal(input.focused, true);
  assert.equal(lista.querySelectorAll(".paleta-item").length, 3);

  // Setas com wrap-around e scrollIntoView({ block: "nearest" })
  input.dispatchEvent({ type: "keydown", key: "ArrowDown" });
  const itens = lista.querySelectorAll(".paleta-item");
  assert.equal(itens[1].getAttribute("aria-selected"), "true");
  assert.deepEqual(itens[1].scrollCalls.at(-1), { block: "nearest" });

  // Subtítulo e atalho presentes apenas nos itens que definiram
  assert.equal(itens[1].querySelector(".paleta-sub")?.textContent, "Interface noturna");
  assert.equal(itens[1].querySelector(".paleta-atalho")?.textContent, "T");
  assert.equal(itens[2].querySelector(".paleta-sub"), null);
  assert.equal(itens[2].querySelector(".paleta-atalho"), null);

  // Wrap-around para cima
  input.dispatchEvent({ type: "keydown", key: "ArrowUp" });
  assert.equal(itens[0].getAttribute("aria-selected"), "true");
  input.dispatchEvent({ type: "keydown", key: "ArrowUp" });
  assert.equal(itens[2].getAttribute("aria-selected"), "true");

  // Filtrar + Enter executa e fecha
  input.value = "tema";
  input.dispatchEvent({ type: "input" });
  const filtradosEl = lista.querySelectorAll(".paleta-item");
  assert.equal(filtradosEl.length, 1);
  assert.equal(filtradosEl[0].getAttribute("data-comando-id"), "tema");

  input.dispatchEvent({ type: "keydown", key: "Enter" });
  assert.deepEqual(executados, ["tema"]);
  assert.equal(paleta.estaAberta(), false);
  assert.equal(closeChamado, 1);
  assert.equal(fechouVezes, 1);

  // Alternar abre e Escape fecha
  paleta.alternar();
  assert.equal(paleta.estaAberta(), true);
  input.dispatchEvent({ type: "keydown", key: "Escape" });
  assert.equal(paleta.estaAberta(), false);
  assert.equal(fechouVezes, 2);

  // Clique no backdrop fecha
  paleta.abrir();
  dialogEl.dispatchEvent({ type: "click", target: dialogEl });
  assert.equal(paleta.estaAberta(), false);

  paleta.destruir();
});

test("criarPaletaDeComandos suporta fallback sem showModal (ambiente headless/mock)", () => {
  const doc = criarMockDocument();
  const dialogEl = doc.createElement("dialog");
  const paleta = criarPaletaDeComandos({
    dialogEl,
    obterComandos: () => [{ id: "a", titulo: "Ação" }],
  });

  paleta.abrir();
  assert.equal(paleta.estaAberta(), true);
  assert.equal(dialogEl.hasAttribute("open"), true);
  assert.equal(dialogEl.classList.contains("aberta"), true);

  paleta.fechar();
  assert.equal(paleta.estaAberta(), false);
  assert.equal(dialogEl.hasAttribute("open"), false);
  assert.equal(dialogEl.classList.contains("aberta"), false);
});

test("paleta-de-comandos.mjs e estudio-controles.mjs têm ZERO innerHTML no código-fonte", async () => {
  const paletaSrc = await readFile(join(APP, "src", "paleta-de-comandos.mjs"), "utf8");
  const estudioSrc = await readFile(join(APP, "src", "estudio-controles.mjs"), "utf8");

  assert.equal(/innerHTML/i.test(paletaSrc), false, "paleta-de-comandos.mjs não pode mencionar ou usar innerHTML");
  assert.equal(/innerHTML/i.test(estudioSrc), false, "estudio-controles.mjs não pode mencionar ou usar innerHTML");
  assert.equal(/\?v=/.test(paletaSrc), false, "paleta-de-comandos.mjs não pode usar ?v= em imports");
  assert.equal(/\?v=/.test(estudioSrc), false, "estudio-controles.mjs não pode usar ?v= em imports");
});

// ===========================================================================
// 3. Loop A–B e formatarTempoMarcador
// ===========================================================================
test("formatarTempoMarcador formata m:ss e trata valores inválidos", () => {
  assert.equal(formatarTempoMarcador(0), "0:00");
  assert.equal(formatarTempoMarcador(65), "1:05");
  assert.equal(formatarTempoMarcador(42.9), "0:42");
  assert.equal(formatarTempoMarcador(-1), "--:--");
  assert.equal(formatarTempoMarcador(Number.NaN), "--:--");
  assert.equal(formatarTempoMarcador(Infinity), "--:--");
  assert.equal(formatarTempoMarcador(null), "--:--");
});

test("criarLoopAB valida pontos A e B, rejeita B <= A e detecta retorno com margem de 0.08s", () => {
  const loop = criarLoopAB();
  assert.equal(loop.ativo(), false);
  assert.equal(loop.estado().rotulo, "Loop A–B inativo");

  // Definir B sem A define A = 0 automaticamente se tempo > 0.25
  const autoA = loop.definirB(12, 180);
  assert.equal(autoA.a, 0);
  assert.equal(autoA.b, 12);
  assert.equal(autoA.ativo, true);
  assert.equal(autoA.rotulo, "Loop 0:00 → 0:12");

  // Limpar
  const limpo = loop.limpar();
  assert.equal(limpo.ativo, false);
  assert.equal(limpo.a, null);
  assert.equal(limpo.b, null);

  // Definir A normal
  const soA = loop.definirA(42, 180);
  assert.equal(soA.a, 42);
  assert.equal(soA.b, null);
  assert.equal(soA.ativo, false);
  assert.equal(soA.rotulo, "Ponto A: 0:42");

  // Rejeita B <= A + 0.25
  loop.definirB(42, 180);
  assert.equal(loop.ativo(), false);
  loop.definirB(42.2, 180);
  assert.equal(loop.ativo(), false);

  // Aceita B válido
  const ambos = loop.definirB(78, 180);
  assert.equal(ambos.ativo, true);
  assert.equal(ambos.rotulo, "Loop 0:42 → 1:18");

  // deveVoltarParaA dispara em b - 0.08
  assert.equal(loop.deveVoltarParaA(77.9), false);
  assert.equal(loop.deveVoltarParaA(77.92), true);
  assert.equal(loop.deveVoltarParaA(78.1), true);

  // Redefinir A >= B - 0.25 limpa B
  const aNovo = loop.definirA(80, 180);
  assert.equal(aNovo.a, 80);
  assert.equal(aNovo.b, null);
  assert.equal(aNovo.ativo, false);
});

// ===========================================================================
// 4. Fade Acústico do Sleep Timer
// ===========================================================================
test("criarFadeDeSono reduz volume até 0, chama pausar(), restaura volume original e notifica onConcluir", () => {
  let tempoMs = 1000;
  let volumeAtual = 0.8;
  const historicoVolume = [];
  let pausouVezes = 0;
  let concluiuVezes = 0;
  let callbackAgendado = null;
  let cancelouTimer = false;

  const fade = criarFadeDeSono({
    obterVolume: () => volumeAtual,
    definirVolume: (v) => {
      volumeAtual = v;
      historicoVolume.push(v);
    },
    pausar: () => {
      assert.equal(volumeAtual, 0, "volume deve estar em 0 no momento de pausar");
      pausouVezes += 1;
    },
    agendar: (fn) => {
      callbackAgendado = fn;
      return 77;
    },
    cancelar: (id) => {
      if (id === 77) cancelouTimer = true;
      callbackAgendado = null;
    },
    agora: () => tempoMs,
  });

  fade.iniciar(4000, () => { concluiuVezes += 1; });
  assert.equal(fade.emAndamento(), true);
  assert.ok(callbackAgendado, "deve agendar timer");

  // Meio da rampa (2000ms) -> ~0.4
  tempoMs += 2000;
  callbackAgendado();
  assert.ok(volumeAtual > 0.35 && volumeAtual < 0.45, `volume no meio esperado ~0.4, obteve ${volumeAtual}`);
  assert.equal(pausouVezes, 0);

  // 75% (3000ms) -> continua decrescendo
  const volMeio = volumeAtual;
  tempoMs += 1000;
  callbackAgendado();
  assert.ok(volumeAtual < volMeio && volumeAtual > 0);

  // Fim (4000ms)
  tempoMs += 1000;
  callbackAgendado();
  assert.equal(fade.emAndamento(), false);
  assert.equal(cancelouTimer, true);
  assert.equal(pausouVezes, 1);
  assert.equal(concluiuVezes, 1);
  assert.equal(volumeAtual, 0.8, "volume original deve ser restaurado após pausar");
  assert.ok(historicoVolume.includes(0));
});

test("criarFadeDeSono cancelar() interrompe fade e restaura volume sem pausar", () => {
  let tempoMs = 0;
  let volumeAtual = 0.65;
  let pausouVezes = 0;
  let callbackAgendado = null;
  let cancelouId = null;

  const fade = criarFadeDeSono({
    obterVolume: () => volumeAtual,
    definirVolume: (v) => { volumeAtual = v; },
    pausar: () => { pausouVezes += 1; },
    agendar: (fn) => {
      callbackAgendado = fn;
      return 99;
    },
    cancelar: (id) => {
      cancelouId = id;
      callbackAgendado = null;
    },
    agora: () => tempoMs,
  });

  fade.iniciar(8000);
  tempoMs = 4000;
  callbackAgendado();
  assert.ok(volumeAtual < 0.65);

  fade.cancelar();
  assert.equal(fade.emAndamento(), false);
  assert.equal(cancelouId, 99);
  assert.equal(pausouVezes, 0);
  assert.equal(volumeAtual, 0.65);
});

// ===========================================================================
// 5. Skip de Silêncio Final e RMS PCM
// ===========================================================================
test("calcularRmsPcm calcula RMS [0..1] para Float32Array e Uint8Array", () => {
  assert.equal(calcularRmsPcm(new Float32Array([0, 0, 0, 0])), 0);
  assert.ok(Math.abs(calcularRmsPcm(new Float32Array([0.5, -0.5, 0.5, -0.5])) - 0.5) < 1e-6);

  // Uint8Array centrado em 128
  assert.equal(calcularRmsPcm(new Uint8Array([128, 128, 128, 128])), 0);
  const rmsCheio = calcularRmsPcm(new Uint8Array([0, 255, 0, 255]));
  assert.ok(rmsCheio > 0.99 && rmsCheio <= 1);
  assert.equal(calcularRmsPcm([]), 0);
});

test("devePularSilencioFinal só retorna true com silêncio real na janela final de faixa >= 30s", () => {
  // Silêncio real na janela final -> true
  assert.equal(
    devePularSilencioFinal({ habilitado: true, tempoAtual: 176, duracao: 180, rmsAtual: 0.005 }),
    true
  );
  // Som ativo -> false
  assert.equal(
    devePularSilencioFinal({ habilitado: true, tempoAtual: 176, duracao: 180, rmsAtual: 0.08 }),
    false
  );
  // Faixa curta (< 30s) -> false
  assert.equal(
    devePularSilencioFinal({ habilitado: true, tempoAtual: 22, duracao: 25, rmsAtual: 0.001 }),
    false
  );
  // Fora da janela final (falta mais que 6s) -> false
  assert.equal(
    devePularSilencioFinal({ habilitado: true, tempoAtual: 170, duracao: 180, rmsAtual: 0.001 }),
    false
  );
  // Perto demais do fim (< 0.35s) -> false
  assert.equal(
    devePularSilencioFinal({ habilitado: true, tempoAtual: 179.8, duracao: 180, rmsAtual: 0.001 }),
    false
  );
  // Desabilitado ou já pulou nesta faixa -> false
  assert.equal(
    devePularSilencioFinal({ habilitado: false, tempoAtual: 176, duracao: 180, rmsAtual: 0.001 }),
    false
  );
  assert.equal(
    devePularSilencioFinal({ habilitado: true, tempoAtual: 176, duracao: 180, rmsAtual: 0.001, jaPulouNestaFaixa: true }),
    false
  );
});

// ===========================================================================
// 6. Karaokê Enhanced LRC, progressoDaLinha e ehLinhaInstrumental
// ===========================================================================
test("parseWordSyncedLyrics faz parse de Enhanced LRC <mm:ss.xx>, LRC padrão e interlúdio instrumental", () => {
  const lrc = [
    "[00:05.00]♪",
    "[00:10.00]<00:10.00>Olá <00:10.50>mundo <00:11.250>cruel",
    "[00:14.00]Linha padrão sem carimbo por palavra",
    "[00:18.00]...",
  ].join("\n");

  const linhas = parseWordSyncedLyrics(lrc);
  assert.equal(linhas.length, 4);

  // Linha 0: instrumental
  assert.equal(linhas[0].time, 5);
  assert.equal(linhas[0].instrumental, true);
  assert.deepEqual(linhas[0].palavras, []);

  // Linha 1: Enhanced LRC com palavras
  assert.equal(linhas[1].time, 10);
  assert.equal(linhas[1].text, "Olá mundo cruel");
  assert.equal(linhas[1].instrumental, false);
  assert.deepEqual(linhas[1].palavras, [
    { time: 10, text: "Olá" },
    { time: 10.5, text: "mundo" },
    { time: 11.25, text: "cruel" },
  ]);

  // Linha 2: LRC padrão
  assert.equal(linhas[2].time, 14);
  assert.equal(linhas[2].text, "Linha padrão sem carimbo por palavra");
  assert.equal(linhas[2].instrumental, false);
  assert.deepEqual(linhas[2].palavras, []);

  // Linha 3: instrumental "..."
  assert.equal(linhas[3].instrumental, true);
});

test("progressoDaLinha calcula progresso [0..1] e indicePalavraAtiva para Enhanced LRC e LRC padrão", () => {
  const linhas = parseWordSyncedLyrics(
    "[00:10.00]<00:10.00>Um <00:11.00>Dois <00:12.00>Três\n[00:14.00]Verso simples"
  );

  // Antes da primeira palavra
  assert.deepEqual(progressoDaLinha(linhas, 0, 9.5), { progresso: 0, indicePalavraAtiva: -1 });
  // Primeira palavra
  assert.deepEqual(progressoDaLinha(linhas, 0, 10.0), { progresso: 0, indicePalavraAtiva: 0 });
  // Metade entre 10 e 14 -> 0.5, palavra "Três" ativa em 12.0
  assert.deepEqual(progressoDaLinha(linhas, 0, 12.0), { progresso: 0.5, indicePalavraAtiva: 2 });
  // Entre palavra 1 e 2 (11.5s -> 0.375, palavra índice 1)
  const meio = progressoDaLinha(linhas, 0, 11.5);
  assert.equal(meio.indicePalavraAtiva, 1);
  assert.ok(Math.abs(meio.progresso - 0.375) < 1e-6);

  // LRC padrão na última linha (interpola entre 14.0 e 18.5)
  const padraoMeio = progressoDaLinha(linhas, 1, 16.25);
  assert.equal(padraoMeio.indicePalavraAtiva, -1);
  assert.ok(Math.abs(padraoMeio.progresso - 0.5) < 1e-6);
  assert.deepEqual(progressoDaLinha(linhas, 1, 25), { progresso: 1, indicePalavraAtiva: -1 });
});

test("ehLinhaInstrumental reconhece linhas vazias, marcadas e apenas símbolos musicais", () => {
  assert.equal(ehLinhaInstrumental({ instrumental: true, text: "qualquer" }), true);
  assert.equal(ehLinhaInstrumental({ text: "" }), true);
  assert.equal(ehLinhaInstrumental({ text: "  ♪  " }), true);
  assert.equal(ehLinhaInstrumental({ text: "♫ • ..." }), true);
  assert.equal(ehLinhaInstrumental({ text: "—" }), true);
  assert.equal(ehLinhaInstrumental({ text: "Primeira palavra" }), false);
});

// ===========================================================================
// 7. Verificação estática do powerSaveBlocker em electron/main.mjs
// ===========================================================================
test("electron/main.mjs integra powerSaveBlocker sem relaxar segurança da janela", async () => {
  const mainSrc = await readFile(join(APP, "electron", "main.mjs"), "utf8");

  assert.match(mainSrc, /\bpowerSaveBlocker\b/, "deve importar e usar powerSaveBlocker");
  assert.match(mainSrc, /prevent-app-suspension/, "deve usar modo prevent-app-suspension");
  assert.match(mainSrc, /media-started-playing/, "deve ativar bloqueio em media-started-playing");
  assert.match(mainSrc, /media-paused/, "deve liberar bloqueio em media-paused");
  assert.match(mainSrc, /powerSaveBlocker\.stop\s*\(/, "deve chamar powerSaveBlocker.stop(...)");
  assert.match(mainSrc, /window\.on\(\s*["']closed["']/, "deve liberar bloqueio no evento closed da janela");
  assert.match(mainSrc, /before-quit/, "deve liberar bloqueio no evento before-quit");

  // Garantias de segurança preservadas intactas
  assert.match(mainSrc, /sandbox:\s*true/);
  assert.match(mainSrc, /contextIsolation:\s*true/);
  assert.match(mainSrc, /nodeIntegration:\s*false/);
  assert.match(mainSrc, /requestSingleInstanceLock\s*\(/);
});
