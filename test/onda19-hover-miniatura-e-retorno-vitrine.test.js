import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function extrairBlocoFuncao(fonte, assinatura) {
  const inicio = fonte.indexOf(assinatura);
  assert.ok(inicio >= 0, `Assinatura não encontrada em src/app.js: ${assinatura}`);
  const abreParams = fonte.indexOf("(", inicio);
  assert.ok(abreParams >= 0, `Parêntese de abertura ausente para: ${assinatura}`);
  let nivelParen = 0;
  let fechaParams = -1;
  for (let i = abreParams; i < fonte.length; i += 1) {
    if (fonte[i] === "(") nivelParen += 1;
    else if (fonte[i] === ")") {
      nivelParen -= 1;
      if (nivelParen === 0) {
        fechaParams = i;
        break;
      }
    }
  }
  assert.ok(fechaParams > abreParams, `Parêntese de fechamento ausente para: ${assinatura}`);
  const abre = fonte.indexOf("{", fechaParams);
  assert.ok(abre >= 0, `Chave de abertura ausente para: ${assinatura}`);
  let nivel = 0;
  let emString = null;
  let escape = false;
  for (let i = abre; i < fonte.length; i += 1) {
    const ch = fonte[i];
    const prox = fonte[i + 1] ?? "";
    if (!emString) {
      if (ch === "/" && prox === "/") {
        const fimLinha = fonte.indexOf("\n", i + 2);
        if (fimLinha < 0) break;
        i = fimLinha;
        continue;
      }
      if (ch === "/" && prox === "*") {
        const fimBloco = fonte.indexOf("*/", i + 2);
        if (fimBloco < 0) break;
        i = fimBloco + 1;
        continue;
      }
    }
    if (emString) {
      if (escape) {
        escape = false;
      } else if (ch === "\\") {
        escape = true;
      } else if (ch === emString) {
        emString = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      emString = ch;
      continue;
    }
    if (ch === "{") nivel += 1;
    else if (ch === "}") {
      nivel -= 1;
      if (nivel === 0) return fonte.slice(inicio, i + 1);
    }
  }
  throw new Error(`Bloco não fechado para: ${assinatura}`);
}

function criarArmazemMemoria() {
  const dados = new Map();
  return {
    dados,
    getItem(k) { return dados.has(k) ? dados.get(k) : null; },
    setItem(k, v) { dados.set(String(k), String(v)); },
    removeItem(k) { dados.delete(String(k)); },
    clear() { dados.clear(); },
  };
}

function criarElementoMock(tag, docRef) {
  const attrs = new Map();
  const classes = new Set();
  const ouvintes = new Map();
  const filhos = [];
  const animacoes = [];

  const el = {
    tagName: String(tag).toUpperCase(),
    dataset: {},
    hidden: false,
    isConnected: true,
    parentElement: null,
    tabIndex: -1,
    textContent: "",
    children: filhos,
    _animacoes: animacoes,
    get className() {
      return [...classes].join(" ");
    },
    set className(valor) {
      classes.clear();
      for (const c of String(valor ?? "").split(/\s+/).filter(Boolean)) classes.add(c);
    },
    classList: {
      add(...cs) { for (const c of cs) if (c) classes.add(c); },
      remove(...cs) { for (const c of cs) classes.delete(c); },
      contains(c) { return classes.has(c); },
      toggle(c, forcar) {
        const ligar = typeof forcar === "boolean" ? forcar : !classes.has(c);
        if (ligar) classes.add(c);
        else classes.delete(c);
        return ligar;
      },
    },
    setAttribute(k, v) {
      const chave = String(k);
      const val = String(v);
      attrs.set(chave, val);
      if (chave === "class") el.className = val;
      if (chave === "tabindex") el.tabIndex = Number(val);
    },
    getAttribute(k) {
      return attrs.has(String(k)) ? attrs.get(String(k)) : null;
    },
    hasAttribute(k) {
      if (k === "tabindex" && attrs.has("tabindex")) return true;
      return attrs.has(String(k));
    },
    append(...nos) {
      for (const no of nos) {
        if (!no || typeof no !== "object") continue;
        no.parentElement = el;
        no.isConnected = el.isConnected;
        filhos.push(no);
      }
    },
    appendChild(no) {
      el.append(no);
      return no;
    },
    addEventListener(tipo, fn) {
      if (!ouvintes.has(tipo)) ouvintes.set(tipo, []);
      ouvintes.get(tipo).push(fn);
    },
    disparar(tipo, extra = {}) {
      let propagacaoParada = false;
      let padraoImpedido = false;
      const ev = {
        type: tipo,
        target: extra.target ?? el,
        key: extra.key ?? "",
        stopPropagation() { propagacaoParada = true; },
        preventDefault() { padraoImpedido = true; },
        get defaultPrevented() { return padraoImpedido; },
        get propagationStopped() { return propagacaoParada; },
      };
      for (const fn of ouvintes.get(tipo) ?? []) fn(ev);
      if (!propagacaoParada && el.parentElement && (tipo === "click" || tipo === "focusin")) {
        el.parentElement.disparar(tipo, { ...extra, target: ev.target });
      }
      return ev;
    },
    focus() {
      docRef.activeElement = el;
      el.disparar("focusin", { target: el });
    },
    animate(keyframes, options) {
      const registro = { keyframes, options, playing: true };
      const anim = {
        registro,
        play() { registro.playing = true; },
        pause() { registro.playing = false; },
      };
      animacoes.push(anim);
      return anim;
    },
    querySelector(seletor) {
      return el.querySelectorAll(seletor)[0] ?? null;
    },
    querySelectorAll(seletor) {
      const partes = String(seletor).split(",").map((s) => s.trim()).filter(Boolean);
      const casou = (no, sel) => {
        if (sel.startsWith(":scope > ")) {
          const classeFilho = sel.slice(":scope > .".length);
          return no.parentElement === el && no.classList.contains(classeFilho);
        }
        const classesPedidas = [...sel.matchAll(/\.([a-zA-Z0-9_-]+)/g)].map((m) => m[1]);
        if (!classesPedidas.length) return false;
        return classesPedidas.every((c) => no.classList.contains(c));
      };
      const achados = [];
      const percorrer = (raiz) => {
        for (const f of raiz.children ?? []) {
          if (partes.some((p) => casou(f, p))) achados.push(f);
          percorrer(f);
        }
      };
      percorrer(el);
      return achados;
    },
  };
  return el;
}

async function montarHarnessOnda19() {
  const appJs = await readFile(join(APP_ROOT, "src", "app.js"), "utf8");
  const sessionStore = criarArmazemMemoria();
  const localStore = criarArmazemMemoria();

  const doc = {
    hidden: false,
    activeElement: null,
    raizLista: null,
    createElement(tag) { return criarElementoMock(tag, doc); },
    createElementNS(_ns, tag) { return criarElementoMock(tag, doc); },
    querySelectorAll(seletor) {
      return doc.raizLista ? doc.raizLista.querySelectorAll(seletor) : [];
    },
  };
  doc.raizLista = criarElementoMock("div", doc);

  const vitrineEl = criarElementoMock("section", doc);
  vitrineEl.hidden = true;
  vitrineEl.dataset.vitrineCena = "padrao";
  vitrineEl.dataset.estudio = "fechado";

  const vtrEstudioCard = criarElementoMock("div", doc);
  vtrEstudioCard.hidden = true;

  const vtrEstudioToggle = criarElementoMock("button", doc);
  vtrEstudioToggle.setAttribute("aria-pressed", "false");
  vtrEstudioToggle.click = () => {
    const abrir = vtrEstudioCard.hidden;
    vtrEstudioCard.hidden = !abrir;
    vitrineEl.dataset.estudio = abrir ? "aberto" : "fechado";
    vtrEstudioToggle.setAttribute("aria-pressed", String(abrir));
  };

  let vitrineAberta = false;
  const vitrine = {
    estaAberta: () => vitrineAberta,
    abrir: () => { vitrineAberta = true; vitrineEl.hidden = false; },
    fechar: () => { vitrineAberta = false; vitrineEl.hidden = true; },
  };

  const chamadas = { playActive: 0, pauseActive: 0 };
  const contexto = vm.createContext({
    CHAVE_ORIGEM_MINI_VITRINE: "roquetify:mini-origem-vitrine:v1",
    ROTULOS_CENA_VITRINE: { padrao: "Cena: Padrão", cinema: "Cena: Cinema", vinil: "Cena: Vinil" },
    SVG_NS_MINIATURA: "http://www.w3.org/2000/svg",
    DURACOES_EQ_MINIATURA_MS: [760, 920, 680, 840],
    ATRASOS_EQ_MINIATURA_MS: [0, 220, 410, 130],
    globalThis: { sessionStorage: sessionStore, localStorage: localStore },
    document: doc,
    vitrine,
    vitrineEl,
    vtrEstudioCard,
    vtrEstudioToggle,
    cenaVitrineAtual: "padrao",
    miniPlayerOrigemVitrine: null,
    idFaixaSelecionada: "",
    linhaFaixaSelecionada: null,
    audioAguardandoStream: false,
    animacoesMiniaturaPorLinha: new WeakMap(),
    linhasComAnimacaoAtiva: new Set(),
    pendingTrack: null,
    currentTrack: null,
    audio: { dataset: {} },
    pausadoAtual: true,
    reduzidoAtual: false,
    chamadas,
    activePaused: () => contexto.pausadoAtual,
    movimentoReduzido: () => contexto.reduzidoAtual,
    playActive: () => { chamadas.playActive += 1; contexto.pausadoAtual = false; },
    pauseActive: () => { chamadas.pauseActive += 1; contexto.pausadoAtual = true; contexto.pendingTrack = null; },
    aplicarCenaVitrine: (cena) => {
      contexto.cenaVitrineAtual = cena;
      vitrineEl.dataset.vitrineCena = cena;
    },
    fecharEstudioDaVitrine: () => {
      vtrEstudioCard.hidden = true;
      vitrineEl.dataset.estudio = "fechado";
      vtrEstudioToggle.setAttribute("aria-pressed", "false");
    },
    alternarAVitrine: () => {
      if (vitrine.estaAberta()) {
        contexto.fecharEstudioDaVitrine();
        vitrine.fechar();
      } else {
        vitrine.abrir();
      }
    },
  });

  const assinaturas = [
    "function normalizarOrigemMiniVitrine(",
    "function lerOrigemMiniVitrine(",
    "function salvarOrigemMiniVitrine(",
    "function selecionarLinhaDeFaixa(",
    "function acionarToqueOuPausaDaLinha(",
    "function criarOverlayMiniaturaDeFaixa(",
    "function montarMiniaturaDeFaixa(",
    "function vincularSelecaoETecladoNaLinha(",
    "function obterEstadoAtualDaFaixa(",
    "function pausarAnimacoesMiniaturaDaLinha(",
    "function sincronizarWaapiMiniaturaDaLinha(",
    "function aplicarEstadoVisualNaLinha(",
    "function vitrineEstaAbertaAgora(",
    "function estudioVitrineEstaAbertoAgora(",
    "function restaurarEstudioVitrineSalvo(",
    "function sincronizarVitrineNaTrocaDoMini(",
  ];

  const scriptExtraido = assinaturas.map((s) => extrairBlocoFuncao(appJs, s)).join("\n\n");
  vm.runInContext(scriptExtraido, contexto);

  return { appJs, contexto, doc, sessionStore, localStore, vitrine, vitrineEl, vtrEstudioCard, vtrEstudioToggle, chamadas };
}

test("Onda 19 — miniatura .track-thumb-wrap/.track-thumb-overlay e toggle Play/Pause na faixa ativa sem reiniciar", async () => {
  const { contexto, doc, chamadas } = await montarHarnessOnda19();

  const row1 = doc.createElement("article");
  row1.className = "track-row";
  row1.dataset.itemId = "faixa-1";
  const img1 = doc.createElement("img");
  let tocouNova1 = 0;
  const item1 = { id: "faixa-1", name: "Musicante", streamUrl: "https://cdn.exemplo/1.mp3" };
  const wrap1 = contexto.montarMiniaturaDeFaixa(img1, item1, row1, {
    aoTocar: () => {
      tocouNova1 += 1;
      contexto.currentTrack = item1;
      contexto.pausadoAtual = false;
    },
    habilitado: true,
  });
  row1.append(wrap1);
  contexto.vincularSelecaoETecladoNaLinha(row1, item1, {
    aoTocar: () => { tocouNova1 += 1; },
    habilitado: true,
  });
  doc.raizLista.append(row1);

  assert.equal(wrap1.className, "track-thumb-wrap");
  assert.equal(wrap1.children[0], img1);
  const overlay = wrap1.querySelector(".track-thumb-overlay");
  assert.ok(overlay, "overlay da miniatura deve existir");
  assert.equal(overlay.getAttribute("aria-hidden"), "true");
  assert.ok(overlay.querySelector(".track-thumb-icon--play"), "ícone SVG ▶ Play presente");
  assert.ok(overlay.querySelector(".track-thumb-icon--pause"), "ícone SVG ❚❚ Pause presente");
  assert.ok(overlay.querySelector(".track-thumb-icon--spinner"), "ícone SVG Spinner presente");
  assert.equal(overlay.querySelectorAll(".track-thumb-eq-bar").length, 4, "4 barras EQ presentes na miniatura");

  // 1º clique na miniatura de faixa inativa: inicia reprodução e seleciona a linha
  wrap1.disparar("click");
  assert.equal(tocouNova1, 1);
  assert.equal(row1.classList.contains("is-selected"), true);
  assert.equal(row1.getAttribute("aria-selected"), "true");

  // 2º clique na miniatura da MESMA faixa ativa tocando: pausa sem reiniciar de 0:00
  wrap1.disparar("click");
  assert.equal(tocouNova1, 1, "não deve chamar aoTocar novamente ao pausar faixa ativa");
  assert.equal(chamadas.pauseActive, 1);
  assert.equal(contexto.pausadoAtual, true);

  // 3º clique na miniatura da faixa ativa pausada: retoma via playActive() sem reiniciar
  wrap1.disparar("click");
  assert.equal(tocouNova1, 1, "não deve reiniciar faixa ao retomar da pausa");
  assert.equal(chamadas.playActive, 1);
  assert.equal(contexto.pausadoAtual, false);

  // Clique enquanto pendingTrack carrega a mesma faixa: cancela via pauseActive()
  contexto.pendingTrack = item1;
  wrap1.disparar("click");
  assert.equal(chamadas.pauseActive, 2);
  assert.equal(contexto.pendingTrack, null);
});

test("Onda 19 — seleção única (.is-selected / aria-selected), navegação por setas e preservação pós-rerender", async () => {
  const { contexto, doc } = await montarHarnessOnda19();

  const r1 = doc.createElement("article");
  r1.className = "track-row";
  r1.dataset.itemId = "id-a";
  const r2 = doc.createElement("article");
  r2.className = "library-row";
  r2.dataset.itemId = "id-b";

  contexto.vincularSelecaoETecladoNaLinha(r1, { id: "id-a" }, { aoTocar: () => {}, habilitado: true });
  contexto.vincularSelecaoETecladoNaLinha(r2, { id: "id-b" }, { aoTocar: () => {}, habilitado: true });
  doc.raizLista.append(r1, r2);

  r1.disparar("click");
  assert.equal(r1.classList.contains("is-selected"), true);
  assert.equal(r1.getAttribute("aria-selected"), "true");
  assert.equal(r2.classList.contains("is-selected"), false);

  // ArrowDown move foco e seleção para r2, limpando r1
  r1.disparar("keydown", { target: r1, key: "ArrowDown" });
  assert.equal(r1.classList.contains("is-selected"), false);
  assert.equal(r1.getAttribute("aria-selected"), "false");
  assert.equal(r2.classList.contains("is-selected"), true);
  assert.equal(r2.getAttribute("aria-selected"), "true");

  // Simula re-render da lista (r2 antigo desconectado, novo elemento com mesmo data-item-id)
  r2.isConnected = false;
  const r2Novo = doc.createElement("article");
  r2Novo.className = "library-row";
  r2Novo.dataset.itemId = "id-b";
  r2Novo.append(contexto.montarMiniaturaDeFaixa(doc.createElement("img"), { id: "id-b" }, r2Novo));
  contexto.aplicarEstadoVisualNaLinha(r2Novo);
  assert.equal(r2Novo.classList.contains("is-selected"), true);
  assert.equal(r2Novo.getAttribute("aria-selected"), "true");
});

test("Onda 19 — máquina de estados (carregando -> tocando -> pausada) e ciclo WAAPI com reduced-motion / hidden", async () => {
  const { contexto, doc } = await montarHarnessOnda19();

  const row = doc.createElement("article");
  row.className = "track-row";
  row.dataset.itemId = "track-waapi";
  const wrap = contexto.montarMiniaturaDeFaixa(doc.createElement("img"), { id: "track-waapi" }, row);
  row.append(wrap);
  doc.raizLista.append(row);

  const spinner = row.querySelector(".track-thumb-icon--spinner");
  const barrasEq = row.querySelectorAll(".track-thumb-eq-bar");

  // 1. Estado carregando via pendingTrack -> WAAPI spinner 850ms linear Infinity
  contexto.pendingTrack = { id: "track-waapi" };
  contexto.aplicarEstadoVisualNaLinha(row);
  assert.equal(row.classList.contains("is-loading"), true);
  assert.equal(row.classList.contains("is-playing"), false);
  assert.equal(row.dataset.estadoFaixa, "carregando");
  assert.equal(spinner._animacoes.length, 1);
  assert.equal(spinner._animacoes[0].registro.options.duration, 850);
  assert.equal(spinner._animacoes[0].registro.options.iterations, Infinity);
  assert.equal(spinner._animacoes[0].registro.playing, true);

  // 2. Transição para tocando -> pausa spinner e inicia 4 barras EQ via WAAPI scaleY
  contexto.pendingTrack = null;
  contexto.currentTrack = { id: "track-waapi" };
  contexto.audioAguardandoStream = false;
  contexto.pausadoAtual = false;
  contexto.aplicarEstadoVisualNaLinha(row);
  assert.equal(row.classList.contains("is-loading"), false);
  assert.equal(row.classList.contains("is-playing"), true);
  assert.equal(row.classList.contains("is-paused"), false);
  assert.equal(row.dataset.estadoFaixa, "tocando");
  assert.equal(spinner._animacoes[0].registro.playing, false);
  assert.equal(barrasEq.length, 4);
  for (const b of barrasEq) {
    assert.equal(b._animacoes.length, 1);
    assert.equal(b._animacoes[0].registro.playing, true);
  }

  // 3. Stalled / waiting no meio do stream -> volta para carregando com spinner ativo e EQ pausado
  contexto.audioAguardandoStream = true;
  contexto.aplicarEstadoVisualNaLinha(row);
  assert.equal(row.classList.contains("is-loading"), true);
  assert.equal(row.dataset.estadoFaixa, "carregando");
  assert.equal(spinner._animacoes[0].registro.playing, true);
  for (const b of barrasEq) assert.equal(b._animacoes[0].registro.playing, false);

  // 4. Retoma playing, depois prefers-reduced-motion: reduce -> mantém estado tocando mas pausa WAAPI
  contexto.audioAguardandoStream = false;
  contexto.reduzidoAtual = true;
  contexto.aplicarEstadoVisualNaLinha(row);
  assert.equal(row.classList.contains("is-playing"), true);
  assert.equal(row.dataset.estadoFaixa, "tocando");
  for (const b of barrasEq) assert.equal(b._animacoes[0].registro.playing, false);

  // 5. Pausa da faixa ativa -> estado pausada, todas animações paradas
  contexto.reduzidoAtual = false;
  contexto.pausadoAtual = true;
  contexto.aplicarEstadoVisualNaLinha(row);
  assert.equal(row.classList.contains("is-playing"), false);
  assert.equal(row.classList.contains("is-paused"), true);
  assert.equal(row.dataset.estadoFaixa, "pausada");
  assert.equal(spinner._animacoes[0].registro.playing, false);
  for (const b of barrasEq) assert.equal(b._animacoes[0].registro.playing, false);

  // 6. Aba oculta (document.hidden = true) enquanto toca -> pausa WAAPI
  contexto.pausadoAtual = false;
  doc.hidden = true;
  contexto.aplicarEstadoVisualNaLinha(row);
  for (const b of barrasEq) assert.equal(b._animacoes[0].registro.playing, false);
});

test("Onda 19 — retorno stateful do Mini-Player: Vitrine (cena + estúdio) <-> Mini-Player vs Home/Rota <-> Mini-Player", async () => {
  const { contexto, sessionStore, localStore, vitrine, vitrineEl, vtrEstudioCard, vtrEstudioToggle } = await montarHarnessOnda19();
  const CHAVE = "roquetify:mini-origem-vitrine:v1";

  // Caso A: Vitrine aberta em Cinema + Estúdio aberto -> entra no Mini-Player -> sai do Mini-Player -> reabre Vitrine em Cinema + Estúdio
  vitrine.abrir();
  contexto.aplicarCenaVitrine("cinema");
  vtrEstudioToggle.click();
  assert.equal(vitrine.estaAberta(), true);
  assert.equal(vtrEstudioCard.hidden, false);

  contexto.sincronizarVitrineNaTrocaDoMini(false, true, {
    veioDaVitrine: true,
    cena: contexto.cenaVitrineAtual,
    estudio: !vtrEstudioCard.hidden,
  });
  assert.equal(vitrine.estaAberta(), false, "entrar no Mini-Player deve fechar a Vitrine");
  const salvoVitrine = JSON.parse(localStore.getItem(CHAVE));
  assert.deepEqual(salvoVitrine, { aberta: true, cena: "cinema", estudio: true });
  assert.deepEqual(JSON.parse(sessionStore.getItem(CHAVE)), salvoVitrine);

  // Chamada idempotente toggleMiniPlayer(true) já em mini NÃO pode sobrescrever origem aberta: true
  contexto.sincronizarVitrineNaTrocaDoMini(true, true, {});
  assert.deepEqual(JSON.parse(localStore.getItem(CHAVE)), { aberta: true, cena: "cinema", estudio: true });

  // Sair do Mini-Player restaura Vitrine aberta na cena Cinema e com Estúdio aberto
  contexto.aplicarCenaVitrine("padrao");
  contexto.sincronizarVitrineNaTrocaDoMini(true, false, {});
  assert.equal(vitrine.estaAberta(), true, "sair do Mini-Player deve reabrir a Vitrine");
  assert.equal(vitrineEl.hidden, false);
  assert.equal(contexto.cenaVitrineAtual, "cinema");
  assert.equal(vitrineEl.dataset.vitrineCena, "cinema");
  assert.equal(vtrEstudioCard.hidden, false, "Estúdio deve ser restaurado aberto");
  assert.equal(localStore.getItem(CHAVE), null, "origem consumida deve ser limpa ao sair do Mini-Player");

  // Caso B: Home / Busca / Biblioteca (Vitrine fechada) -> entra no Mini-Player -> sai do Mini-Player -> permanece na rota com Vitrine fechada
  contexto.alternarAVitrine();
  assert.equal(vitrine.estaAberta(), false);

  contexto.sincronizarVitrineNaTrocaDoMini(false, true, {});
  assert.deepEqual(JSON.parse(localStore.getItem(CHAVE)), { aberta: false, cena: "cinema", estudio: false });

  contexto.sincronizarVitrineNaTrocaDoMini(true, false, {});
  assert.equal(vitrine.estaAberta(), false, "sair do Mini-Player vindo do Home deve manter Vitrine fechada");
  assert.equal(vitrineEl.hidden, true);

  // Caso C (Edge case): clicar em #vitrine-toggle (ou tecla V) enquanto em Mini-Player sempre abre a Vitrine sem duplo toggle
  contexto.sincronizarVitrineNaTrocaDoMini(false, true, {}); // entrou vindo do Home (aberta: false)
  contexto.sincronizarVitrineNaTrocaDoMini(true, false, { abrirVitrineAoSair: true });
  assert.equal(vitrine.estaAberta(), true, "#vitrine-toggle a partir do Mini-Player vindo do Home abre a Vitrine");

  contexto.sincronizarVitrineNaTrocaDoMini(false, true, { veioDaVitrine: true, cena: "vinil", estudio: false });
  contexto.sincronizarVitrineNaTrocaDoMini(true, false, { abrirVitrineAoSair: true });
  assert.equal(vitrine.estaAberta(), true, "#vitrine-toggle a partir do Mini-Player vindo da Vitrine não faz duplo toggle");
  assert.equal(contexto.cenaVitrineAtual, "vinil");
  assert.equal(vtrEstudioCard.hidden, true);
});

test("Onda 19 — contratos estruturais em src/app.js e src/theme.css (zero infinite CSS, temas claros e 3 construtores de linha)", async () => {
  const [appJs, themeCss] = await Promise.all([
    readFile(join(APP_ROOT, "src", "app.js"), "utf8"),
    readFile(join(APP_ROOT, "src", "theme.css"), "utf8"),
  ]);

  // Verifica que #vtr-miniplayer-toggle delega a origem para toggleMiniPlayer(true, { veioDaVitrine: true, ... })
  const idxBtnVtrMini = appJs.indexOf('byId("vtr-miniplayer-toggle")');
  assert.ok(idxBtnVtrMini > 0);
  const trechoBtnVtrMini = appJs.slice(idxBtnVtrMini, idxBtnVtrMini + 900);
  assert.match(trechoBtnVtrMini, /toggleMiniPlayer\(true,\s*\{\s*veioDaVitrine:\s*true/);
  assert.doesNotMatch(trechoBtnVtrMini, /alternarAVitrine\(\)/, "#vtr-miniplayer-toggle não deve fechar a Vitrine antes de gravar a origem");

  // Verifica que makeTrackRow, listaDeFaixas e renderLibrary definem dataset.itemId e montam miniatura com overlay
  for (const fnNome of ["function makeTrackRow(", "function listaDeFaixas(", "function renderLibrary("]) {
    const bloco = extrairBlocoFuncao(appJs, fnNome);
    assert.match(bloco, /row\.dataset\.itemId\s*=/, `${fnNome} deve definir row.dataset.itemId`);
    assert.match(bloco, /montarMiniaturaDeFaixa\(/, `${fnNome} deve envolver a capa em .track-thumb-wrap`);
    assert.match(bloco, /aplicarEstadoVisualNaLinha\(row\)/, `${fnNome} deve sincronizar estado visual da linha`);
  }

  // Verifica Seção 30 (Onda 19) em src/theme.css
  const idxSec30 = themeCss.indexOf("30. ONDA 19");
  assert.ok(idxSec30 > 0, "Seção 30 (ONDA 19) deve existir em src/theme.css");
  const sec30 = themeCss.slice(idxSec30);
  for (const seletorEsperado of [
    ".track-thumb-wrap",
    ".track-thumb-overlay",
    ".library-list.is-grid .library-row .track-thumb-wrap",
    ".track-row.is-selected",
    ".track-row.is-loading",
    ".track-row.is-playing",
    ".track-row.is-paused",
    "@media (hover: hover)",
    "@media (prefers-reduced-motion: reduce)",
    'html[data-theme="paper"]',
    'html[data-theme="hazy"]',
    'html[data-theme="mint"]',
  ]) {
    assert.ok(sec30.includes(seletorEsperado), `Seção 30 deve conter ${seletorEsperado}`);
  }

  const sec30SemComentarios = sec30.replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(sec30SemComentarios, /animation\s*:[^;}]*\binfinite\b/);
  assert.doesNotMatch(sec30SemComentarios, /backdrop-filter\s*:\s*(?!none)/);
  assert.doesNotMatch(sec30SemComentarios, /will-change\s*:/);
  assert.doesNotMatch(sec30SemComentarios, /transition\s*:\s*all\b/);
});

test("Onda 19 Mobile Playback Ergonomics — makeAlbumCard 1-tap play, .artista-clicavel <=760px guard e WebAudio/dock feedback síncrono em playTrack", async () => {
  const appJs = await readFile(join(APP_ROOT, "src", "app.js"), "utf8");

  // 1. Testa ehViewportCelular (portrait <=760px + landscape <=500px coarse), faixaPodeTocarOuResolver e retomarContextoAudioNoGesto
  let retomouBarramento = 0;
  let retomouEq = 0;
  let ponteiroGrosso = true;
  const ctxVm = vm.createContext({
    globalThis: {
      innerWidth: 360,
      innerHeight: 800,
      matchMedia: (q) => ({ matches: q.includes("pointer: coarse") ? ponteiroGrosso : false }),
    },
    barramentoAudio: { retomar: () => { retomouBarramento += 1; } },
    eqCadeia: { contexto: { state: "suspended", resume: () => { retomouEq += 1; } } },
  });
  vm.runInContext(
    [
      extrairBlocoFuncao(appJs, "function ehViewportCelular("),
      extrairBlocoFuncao(appJs, "function faixaPodeTocarOuResolver("),
      extrairBlocoFuncao(appJs, "function retomarContextoAudioNoGesto("),
    ].join("\n\n"),
    ctxVm
  );

  assert.equal(ctxVm.ehViewportCelular(), true, "360x800 portrait deve ser celular");
  ctxVm.globalThis.innerWidth = 771;
  ctxVm.globalThis.innerHeight = 321;
  ponteiroGrosso = true;
  assert.equal(ctxVm.ehViewportCelular(), true, "771x321 S20 FE landscape coarse deve ser celular");
  ponteiroGrosso = false;
  assert.equal(ctxVm.ehViewportCelular(), false, "771x321 com mouse fino desktop não ativa guarda touch");
  ctxVm.globalThis.innerWidth = 1440;
  ctxVm.globalThis.innerHeight = 900;
  assert.equal(ctxVm.ehViewportCelular(), false, "1440x900 desktop mantém comportamento desktop");

  // Faixas importadas do Spotify sem streamUrl resolvem no 1º toque
  assert.equal(ctxVm.faixaPodeTocarOuResolver({ name: "Don't Stop Me Now", creator: "Queen", source: "Spotify", streamUrl: "" }), true);
  assert.equal(ctxVm.faixaPodeTocarOuResolver({ spotifyUri: "spotify:track:abc", source: "spotify-public", streamUrl: "" }), true);
  assert.equal(ctxVm.faixaPodeTocarOuResolver({ name: "", creator: "", streamUrl: "" }), false);

  ctxVm.retomarContextoAudioNoGesto();
  assert.equal(retomouBarramento, 1, "deve retomar barramentoAudio sincronamente no gesto");
  assert.equal(retomouEq, 1, "deve retomar eqCadeia.contexto suspenso sincronamente no gesto");

  // #player-artist no dock respeita ehViewportCelular() para não desviar toque do dock para busca
  assert.match(
    appJs,
    /playerArtist\.addEventListener\("click",\s*\(\)\s*=>\s*\{\s*if\s*\(\s*ehViewportCelular\(\)\s*\)\s*return;/,
    "#player-artist não deve sequestrar o toque do dock no celular"
  );

  // 2. makeAlbumCard tem clique no card inteiro + guarda ehViewportCelular() em .artista-clicavel
  const blocoAlbumCard = extrairBlocoFuncao(appJs, "function makeAlbumCard(");
  assert.match(blocoAlbumCard, /album-card--clicavel/, "makeAlbumCard deve marcar cartões clicáveis");
  assert.match(blocoAlbumCard, /card\.addEventListener\("click"/, "makeAlbumCard deve tocar/abrir ao tocar na capa ou título");
  assert.match(blocoAlbumCard, /tocarFaixaDeLista\(item,\s*visiblePlayableTracks\)/);
  assert.match(blocoAlbumCard, /if\s*\(\s*ehViewportCelular\(\)\s*\)\s*return;/, "makeAlbumCard não deve desviar para busca de artista no celular <= 760px");

  // 3. makeTrackRow, listaDeFaixas e renderLibrary não sequestram o toque da metade inferior da linha no celular
  for (const fnNome of ["function makeTrackRow(", "function listaDeFaixas("]) {
    const bloco = extrairBlocoFuncao(appJs, fnNome);
    assert.match(bloco, /if\s*\(\s*ehViewportCelular\(\)\s*\)\s*return;/, `${fnNome} deve guardar .artista-clicavel em <= 760px`);
  }
  for (const fnNome of ["function listaDeFaixas(", "function renderLibrary("]) {
    const bloco = extrairBlocoFuncao(appJs, fnNome);
    assert.doesNotMatch(
      bloco,
      /closest\("button, a, input, select, textarea, \.artista-clicavel"\)/,
      `${fnNome} não deve bloquear clique na linha sobre .artista-clicavel no celular`
    );
  }

  // 4. playTrack e playActive retomam WebAudio sincronamente antes do primeiro await e mostram feedback imediato no dock
  const blocoPlayActive = extrairBlocoFuncao(appJs, "function playActive(");
  assert.match(blocoPlayActive, /retomarContextoAudioNoGesto\(\)/);

  const blocoPlayTrack = extrairBlocoFuncao(appJs, "async function playTrack(")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .split(/\r?\n/)
    .map((l) => {
      const idxCom = l.indexOf("//");
      return idxCom >= 0 ? l.slice(0, idxCom) : l;
    })
    .join("\n");
  const posResume = blocoPlayTrack.indexOf("retomarContextoAudioNoGesto()");
  const posDockVisivel = blocoPlayTrack.indexOf("playerDock.hidden = false");
  const posCarregando = blocoPlayTrack.indexOf("Carregando…");
  const posPrimeiroAwait = blocoPlayTrack.indexOf("await ");
  assert.ok(posResume > 0 && posResume < posPrimeiroAwait, "playTrack deve retomar WebAudio antes do primeiro await");
  assert.ok(posDockVisivel > 0 && posDockVisivel < posPrimeiroAwait, "playTrack deve revelar playerDock sincronamente antes do primeiro await");
  assert.ok(posCarregando > 0 && posCarregando < posPrimeiroAwait, "playTrack deve exibir feedback 'Carregando…' imediato antes do primeiro await");
});

test("Onda 19 PC Playback Fallback — playTrack distingue AbortError, NotSupportedError (1-shot fallback público sem loop infinito) e NotAllowedError", async () => {
  const appJs = await readFile(join(APP_ROOT, "src", "app.js"), "utf8");

  let gateSeq = 0;
  let activeSeq = 0;
  const notificacoes = [];
  const historicoStatus = [];
  const sourceStatusMock = {
    _text: "Seleção pública da semana.",
    title: "",
    get textContent() { return this._text; },
    set textContent(v) {
      this._text = String(v ?? "");
      historicoStatus.push(this._text);
    },
  };
  const sourceAlternativeMock = { hidden: true };
  const playerDockMock = {
    hidden: true,
    dataset: {},
    attrs: {},
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
  };
  let playImpl = async () => {};
  let resolveCalls = 0;
  let resolveImpl = async () => ({
    id: "youtube:goodVideo02",
    videoId: "goodVideo02",
    streamUrl: "ytmusic:goodVideo02",
    playbackType: "audio",
    source: "youtube-direct",
    playbackSource: "youtube-music",
    playbackScope: "full",
    durationSeconds: 195,
  });
  let fetchCandidatesImpl = async () => ({
    ok: true,
    json: async () => ({ items: [] }),
  });

  const audioMock = {
    src: "",
    dataset: {},
    error: null,
    paused: true,
    currentTime: 0,
    duration: 195,
    defaultPlaybackRate: 1,
    playbackRate: 1,
    addEventListener() {},
    removeEventListener() {},
    removeAttribute() { this.src = ""; },
    load() {},
    play() { return playImpl(this.src); },
    pause() { this.paused = true; },
  };

  const ctx = vm.createContext({
    URL,
    URLSearchParams,
    Error,
    Number,
    String,
    Boolean,
    Math,
    Array,
    Promise,
    globalThis: {
      innerWidth: 1440,
      innerHeight: 900,
      matchMedia: () => ({ matches: false }),
    },
    window: {},
    navigator: { onLine: true },
    localStorage: {},
    fetch: (url) => {
      if (String(url).startsWith("/api/music-candidates")) return fetchCandidatesImpl(url);
      return Promise.resolve({ ok: true, json: async () => ({}) });
    },
    audio: audioMock,
    sourceStatus: sourceStatusMock,
    sourceAlternative: sourceAlternativeMock,
    alternativeTrack: null,
    pendingTrack: null,
    currentTrack: null,
    recordingTarget: null,
    audioRequest: null,
    audioAguardandoStream: false,
    restoredPlayback: null,
    restorePositionListener: null,
    playingBlobUrl: null,
    lyricsTrackId: null,
    lyricsOffset: 0,
    lyricsFollow: true,
    lyricsLines: [],
    jaPulouSilencioNaFaixa: false,
    modoDaLetra: "sob-demanda",
    prefNormalizarVolume: false,
    visiblePlayableTracks: [],
    queueTracks: [],
    audioScopes: {},
    playerDock: playerDockMock,
    playerTitle: { textContent: "" },
    playerArtist: { textContent: "" },
    playerArt: { alt: "" },
    playerSource: { href: "", textContent: "", title: "" },
    playerProgress: { disabled: false },
    playbackSpeed: { value: "1", disabled: false },
    playerVolume: { disabled: false },
    lyricsToggle: { disabled: false, setAttribute() {} },
    playerCurrent: { textContent: "" },
    playerDuration: { textContent: "" },
    lyricsOffsetDisplay: { textContent: "" },
    lyricsFollowButton: { textContent: "", setAttribute() {} },
    lyricsContent: { replaceChildren() {} },
    lyricsPanel: { hidden: true },
    lyricsStatus: { textContent: "" },
    youtubePlayer: { pauseVideo() {} },
    youtubeStage: { hidden: true },
    youtubeProgressTimer: null,
    spotifyController: { pause() {} },
    spotifyStage: { hidden: true },
    clearInterval() {},
    byId: () => null,
    notify: (msg, erro = false) => { notificacoes.push({ msg, erro }); },
    playbackGate: {
      begin() {
        gateSeq += 1;
        activeSeq = gateSeq;
        const meu = gateSeq;
        return {
          signal: { aborted: false },
          isCurrent: () => activeSeq === meu,
        };
      },
    },
    recordingUI: { cancel() {}, update() {} },
    recordingChoices: { get: () => null, save() {} },
    withRecordingChoice: (t) => t,
    queueContinuation: { cancel() {} },
    seekController: { cancel() {} },
    setQueue: (fila, t) => {
      ctx.queueTracks = Array.isArray(fila) && fila.length ? fila : [t];
      return t;
    },
    aplicarCapa() {},
    vitrine: { estaAberta: () => false, atualizar() {} },
    atualizarGleamDoDock() {},
    atualizarSpotlightTocando() {},
    occurrenceKey: (t) => String(t?.id ?? ""),
    sameOccurrence: (a, b) => Boolean(a && b && a.id === b.id),
    offlineAudio: { read: async () => null },
    remoteService: {
      headers: () => ({ accept: "application/json" }),
      resolve: async (t, sig) => {
        resolveCalls += 1;
        return resolveImpl(t, sig);
      },
    },
    isPreviewPlayback: () => false,
    isPartialPlayback: () => false,
    isPreviewOnly: () => false,
    previewSecondsFor: () => 30,
    isYouTubeTrack: (t) => t?.playbackType === "youtube",
    isSpotifyTrack: (t) => t?.playbackType === "spotify-embed",
    eqCadeia: { reaplicarTimescaleSeAtivo() {}, contexto: { state: "running" } },
    barramentoAudio: { retomar() {}, aplicarNormalizacaoDb() {} },
    motorDeCrossfade: { cancelarFade() {} },
    MOTIVOS_DE_CANCELAMENTO: { TROCA_DE_FAIXA: "troca" },
    nomeDaFonte: (t) => t?.sourceLabel || t?.source || "Catálogo",
    loopAB: { limpar() {} },
    atualizarUILoopAB() {},
    fadeDeSono: { cancelar() {} },
    atualizarAuraDaFaixa() {},
    atualizarWaveformDaFaixa() {},
    atualizarSeloDeAudio() {},
    licenseLabel: () => "",
    definirProgresso() {},
    formatTime: () => "3:15",
    updateMediaSession() {},
    updateFavoriteUI() {},
    updateDownloadUI() {},
    renderQueue() {},
    loadLyricsOffset: () => 0,
    loadLyrics() {},
    recordPlayback() {},
    compatController: { emit() {} },
    trackSnapshot: (t) => t,
    activePaused: () => false,
    savePlaybackSession() {},
    playSpotifyEmbed: async () => {},
    playYouTubeVideo: async () => {},
    seekActive() {},
    restaurarRotuloDockDaFaixaAtual() {},
  });

  vm.runInContext(
    [
      extrairBlocoFuncao(appJs, "function ehViewportCelular("),
      extrairBlocoFuncao(appJs, "function faixaPodeTocarOuResolver("),
      extrairBlocoFuncao(appJs, "function retomarContextoAudioNoGesto("),
      extrairBlocoFuncao(appJs, "async function buscarCandidatoAlternativoDiferente("),
      extrairBlocoFuncao(appJs, "async function playTrack("),
    ].join("\n\n"),
    ctx
  );

  // Caso 1: AbortError é ignorado sem escrever "A reprodução foi bloqueada..."
  historicoStatus.length = 0;
  notificacoes.length = 0;
  playImpl = async () => {
    const err = new Error("The play() request was interrupted");
    err.name = "AbortError";
    throw err;
  };
  await ctx.playTrack({ id: "t-abort", name: "Tobi Intro", creator: "Tobi", source: "audius", streamUrl: "https://dead.audius.test/1" });
  assert.ok(
    !historicoStatus.some((s) => s.includes("A reprodução foi bloqueada")),
    "AbortError nunca deve mostrar falso 'A reprodução foi bloqueada'"
  );

  // Caso 2: Stream quebrado (NotSupportedError em Audius/SoundCloud "tobi") faz 1-shot auto-fallback via remoteService.resolve e toca
  historicoStatus.length = 0;
  notificacoes.length = 0;
  resolveCalls = 0;
  playImpl = async (src) => {
    if (String(src).includes("dead.audius.test")) {
      const err = new Error("Failed to load because no supported source was found.");
      err.name = "NotSupportedError";
      throw err;
    }
  };
  await ctx.playTrack({
    id: "audius:tobi-1",
    name: "Louco Como Tobi",
    creator: "Tobi",
    source: "audius",
    playbackType: "audio",
    streamUrl: "https://dead.audius.test/stream",
    durationSeconds: 195,
  });
  assert.equal(resolveCalls, 1, "deve chamar remoteService.resolve exatamente 1 vez no fallback");
  assert.ok(
    historicoStatus.some((s) => s.includes("Buscando fonte alternativa para Louco Como Tobi")),
    "deve informar busca de fonte alternativa"
  );
  assert.equal(sourceStatusMock.textContent, "Reproduzindo Louco Como Tobi.");
  assert.match(audioMock.src, /\/api\/ytmusic-stream\?videoId=goodVideo02/);

  // Caso 3: Quando stream original ytmusic:deadVideo01 falha e resolve devolve o MESMO streamUrl, usa /api/music-candidates diferente
  historicoStatus.length = 0;
  notificacoes.length = 0;
  resolveCalls = 0;
  resolveImpl = async () => ({
    id: "youtube:deadVideo01",
    videoId: "deadVideo01",
    streamUrl: "ytmusic:deadVideo01",
    playbackType: "audio",
    source: "youtube-direct",
    playbackScope: "full",
    durationSeconds: 195,
  });
  fetchCandidatesImpl = async () => ({
    ok: true,
    json: async () => ({
      items: [
        { videoId: "deadVideo01", name: "Tobi Dead", creator: "Tobi", durationSeconds: 195 },
        { videoId: "altVideo777", name: "Tobi Oficial", creator: "Tobi", durationSeconds: 196 },
      ],
    }),
  });
  playImpl = async (src) => {
    if (String(src).includes("deadVideo01")) {
      const err = new Error("502 Bad Gateway");
      err.name = "NotSupportedError";
      throw err;
    }
  };
  await ctx.playTrack({
    id: "yt:dead1",
    name: "Tobi Oficial",
    creator: "Tobi",
    source: "youtube-music",
    playbackType: "audio",
    streamUrl: "ytmusic:deadVideo01",
    durationSeconds: 195,
  });
  assert.equal(resolveCalls, 1);
  assert.match(audioMock.src, /\/api\/ytmusic-stream\?videoId=altVideo777/);
  assert.equal(sourceStatusMock.textContent, "Reproduzindo Tobi Oficial.");

  // Caso 4: Dupla falha (primária + fallback falham com NotSupportedError) NÃO entra em loop infinito, mostra erro honesto e libera #source-alternative
  historicoStatus.length = 0;
  notificacoes.length = 0;
  resolveCalls = 0;
  sourceAlternativeMock.hidden = true;
  resolveImpl = async () => ({
    id: "youtube:stillDead99",
    videoId: "stillDead99",
    streamUrl: "ytmusic:stillDead99",
    playbackType: "audio",
    source: "youtube-direct",
    playbackScope: "full",
    durationSeconds: 195,
  });
  playImpl = async () => {
    const err = new Error("Format error / 502");
    err.name = "NotSupportedError";
    throw err;
  };
  await ctx.playTrack({
    id: "sc:tobi-dead",
    name: "Tobi Sem Fonte",
    creator: "Tobi",
    source: "soundcloud",
    playbackType: "audio",
    streamUrl: "soundcloud:999999",
    durationSeconds: 195,
  });
  assert.equal(resolveCalls, 1, "nunca deve entrar em loop infinito após 1 tentativa de fallback");
  assert.equal(sourceStatusMock.textContent, "A fonte de áudio desta faixa falhou. Tente outra gravação.");
  assert.equal(sourceAlternativeMock.hidden, false, "deve exibir botão #source-alternative quando a fonte falha");
  assert.ok(
    notificacoes.some((n) => n.erro === true && n.msg.includes("A fonte de áudio desta faixa falhou")),
    "deve notificar falha honesta da fonte de áudio"
  );

  // Caso 5: NotAllowedError preserva "A reprodução foi bloqueada. Pressione ouvir novamente." + notify no desktop
  historicoStatus.length = 0;
  notificacoes.length = 0;
  audioMock.error = null;
  playImpl = async () => {
    const err = new Error("play() failed because the user didn't interact with the document first.");
    err.name = "NotAllowedError";
    throw err;
  };
  await ctx.playTrack({
    id: "t-blocked",
    name: "Faixa Bloqueada",
    creator: "Tobi",
    source: "audius",
    playbackType: "audio",
    streamUrl: "https://ok.audius.test/stream",
    durationSeconds: 180,
  });
  assert.equal(sourceStatusMock.textContent, "A reprodução foi bloqueada. Pressione ouvir novamente.");
  assert.ok(
    notificacoes.some((n) => n.erro === true && n.msg === "A reprodução foi bloqueada pelo navegador. Clique em Ouvir novamente."),
    "NotAllowedError no desktop deve disparar toast completo além do sourceStatus"
  );

  // Caso 6: EncodingError e NetworkError (com audio.error === null) em faixa <audio> NUNCA caem em "A reprodução foi bloqueada..." — roteiam para falhaDeFonteAudio (1-shot fallback público)
  for (const nomeErroPipeline of ["EncodingError", "NetworkError", "PipelineDecodeError"]) {
    historicoStatus.length = 0;
    notificacoes.length = 0;
    resolveCalls = 0;
    audioMock.error = null;
    sourceAlternativeMock.hidden = true;
    resolveImpl = async () => ({
      id: "youtube:recovered88",
      videoId: "recovered88",
      streamUrl: "ytmusic:recovered88",
      playbackType: "audio",
      source: "youtube-direct",
      playbackSource: "youtube-music",
      playbackScope: "full",
      durationSeconds: 200,
    });
    playImpl = async (src) => {
      if (String(src).includes("broken.pipeline.test")) {
        const err = new Error(`Media pipeline failure (${nomeErroPipeline})`);
        err.name = nomeErroPipeline;
        throw err;
      }
    };
    await ctx.playTrack({
      id: `pipe:${nomeErroPipeline}`,
      name: `Faixa ${nomeErroPipeline}`,
      creator: "Linkin Park",
      source: "audius",
      playbackType: "audio",
      streamUrl: "https://broken.pipeline.test/audio",
      durationSeconds: 200,
    });
    assert.equal(resolveCalls, 1, `${nomeErroPipeline} deve acionar 1-shot fallback público`);
    assert.ok(
      !historicoStatus.some((s) => s.includes("A reprodução foi bloqueada")),
      `${nomeErroPipeline} nunca deve cair no falso aviso de autoplay bloqueado`
    );
    assert.equal(sourceStatusMock.textContent, `Reproduzindo Faixa ${nomeErroPipeline}.`);
    assert.match(audioMock.src, /\/api\/ytmusic-stream\?videoId=recovered88/);
  }

  // Caso 7: Faixa youtube-resolve cujo stream resolvido falha com NetworkError (audio.error === null) exibe falha honesta da fonte + botão #source-alternative, nunca "A reprodução foi bloqueada..."
  historicoStatus.length = 0;
  notificacoes.length = 0;
  resolveCalls = 0;
  audioMock.error = null;
  sourceAlternativeMock.hidden = true;
  resolveImpl = async () => ({
    id: "youtube:brokenStream1",
    videoId: "brokenStream1",
    streamUrl: "ytmusic:brokenStream1",
    playbackType: "audio",
    source: "youtube-direct",
    playbackSource: "youtube-music",
    playbackScope: "full",
    durationSeconds: 210,
  });
  playImpl = async () => {
    const err = new Error("Failed to fetch media stream");
    err.name = "NetworkError";
    throw err;
  };
  await ctx.playTrack({
    id: "deezer:9123",
    name: "In The End",
    creator: "Linkin Park",
    source: "deezer",
    playbackType: "youtube-resolve",
    streamUrl: "resolve:deezer:9123",
    durationSeconds: 210,
  });
  assert.equal(resolveCalls, 1);
  assert.equal(sourceStatusMock.textContent, "A fonte de áudio desta faixa falhou. Tente outra gravação.");
  assert.equal(sourceAlternativeMock.hidden, false);
  assert.ok(
    !historicoStatus.some((s) => s.includes("A reprodução foi bloqueada")),
    "NetworkError pós-resolve nunca deve exibir 'A reprodução foi bloqueada'"
  );

  // Caso 8 (v5.2.7 "Da Onde Eu Venho"): faixa salva no histórico com único videoId oficial (SYj3rhFex48) falha 1x no stream,
  // /api/music-candidates só devolve o mesmo videoId -> renova com &renovar=1 e toca sem exibir erro; se &renovar=1 também falhar, para após 1 tentativa.
  historicoStatus.length = 0;
  notificacoes.length = 0;
  resolveCalls = 0;
  audioMock.error = null;
  sourceAlternativeMock.hidden = true;
  resolveImpl = async () => ({
    id: "youtube:SYj3rhFex48",
    videoId: "SYj3rhFex48",
    streamUrl: "ytmusic:SYj3rhFex48",
    playbackType: "audio",
    source: "youtube-direct",
    playbackSource: "youtube-music",
    playbackScope: "full",
    durationSeconds: 137,
  });
  fetchCandidatesImpl = async () => ({
    ok: true,
    json: async () => ({
      items: [{ videoId: "SYj3rhFex48", name: "Da Onde Eu Venho", creator: "Filipe Ret", durationSeconds: 137 }],
    }),
  });
  const srcsTentados = [];
  playImpl = async (src) => {
    srcsTentados.push(String(src));
    if (!String(src).includes("renovar=1")) {
      const err = new Error("502 stale edge URL");
      err.name = "NotSupportedError";
      throw err;
    }
  };
  await ctx.playTrack({
    id: "spotify:5na9M4vuGBFxIAQdD3Hg9s",
    name: "Da Onde Eu Venho",
    creator: "Filipe Ret",
    source: "youtube-direct",
    playbackType: "audio",
    streamUrl: "ytmusic:SYj3rhFex48",
    videoId: "SYj3rhFex48",
    durationSeconds: 137,
  });
  assert.equal(resolveCalls, 1);
  assert.equal(srcsTentados.length, 2, "deve tentar stream original e renovar com &renovar=1 quando não há segundo videoId");
  assert.match(srcsTentados[1], /\/api\/ytmusic-stream\?videoId=SYj3rhFex48&renovar=1/);
  assert.equal(sourceStatusMock.textContent, "Reproduzindo Da Onde Eu Venho.");
  assert.equal(notificacoes.filter((n) => n.erro).length, 0, "recuperação via &renovar=1 não deve exibir toast de erro");

  // E se o próprio &renovar=1 também falhar, encerra sem loop infinito
  resolveCalls = 0;
  notificacoes.length = 0;
  sourceAlternativeMock.hidden = true;
  playImpl = async () => {
    const err = new Error("502 persistente");
    err.name = "NotSupportedError";
    throw err;
  };
  await ctx.playTrack({
    id: "spotify:5na9M4vuGBFxIAQdD3Hg9s",
    name: "Da Onde Eu Venho",
    creator: "Filipe Ret",
    source: "youtube-direct",
    playbackType: "audio",
    streamUrl: "ytmusic:SYj3rhFex48",
    videoId: "SYj3rhFex48",
    durationSeconds: 137,
  });
  assert.equal(resolveCalls, 1, "dupla falha com mesmo videoId encerra após 1 tentativa sem loop");
  assert.equal(sourceStatusMock.textContent, "A fonte de áudio desta faixa falhou. Tente outra gravação.");
  assert.equal(sourceAlternativeMock.hidden, false);
});

test("Onda 19 Topbar .source-status — largura desktop 280px/360px sem truncar 'A reprodução foi bloq' e MutationObserver sincronizando title", async () => {
  const [appJs, themeCss] = await Promise.all([
    readFile(join(APP_ROOT, "src", "app.js"), "utf8"),
    readFile(join(APP_ROOT, "src", "theme.css"), "utf8"),
  ]);

  // 1. CSS desktop widths em src/theme.css (@media (min-width: 1100px) -> 280px e @media (min-width: 1380px) -> 360px)
  assert.match(
    themeCss,
    /@media\s*\(\s*min-width:\s*1100px\s*\)\s*\{[\s\S]*?\.source-status[\s\S]*?flex:\s*0\s+1\s+280px[\s\S]*?max-width:\s*280px/,
    "src/theme.css deve ampliar .source-status para 280px em >= 1100px"
  );
  assert.match(
    themeCss,
    /@media\s*\(\s*min-width:\s*1380px\s*\)\s*\{[\s\S]*?\.source-status[\s\S]*?flex:\s*0\s+1\s+360px[\s\S]*?max-width:\s*360px/,
    "src/theme.css deve ampliar .source-status para 360px em >= 1380px"
  );

  // 2. MutationObserver sincroniza sourceStatus.title com sourceStatus.textContent.trim()
  assert.match(appJs, /new MutationObserver\(/, "src/app.js deve observar mutações em sourceStatus");
  assert.match(
    appJs,
    /observadorSourceStatus\.observe\(\s*sourceStatus\s*,\s*\{\s*childList:\s*true\s*,\s*characterData:\s*true\s*,\s*subtree:\s*true/,
    "MutationObserver deve observar childList, characterData e subtree em sourceStatus"
  );

  let callbackObserver = null;
  let opcoesObserve = null;
  const elStatus = {
    textContent: "  Seleção pública da semana.  ",
    title: "",
  };
  class FakeMutationObserver {
    constructor(cb) { callbackObserver = cb; }
    observe(_el, opts) { opcoesObserve = opts; }
  }
  const inicioBloco = appJs.indexOf('const sourceStatus = byId("source-status");');
  const fimBloco = appJs.indexOf('const installButton = byId("install-app");', inicioBloco);
  assert.ok(inicioBloco > 0 && fimBloco > inicioBloco);
  const codigoObserver = appJs.slice(inicioBloco, fimBloco);

  const ctxObs = vm.createContext({
    byId: () => elStatus,
    MutationObserver: FakeMutationObserver,
    String,
  });
  vm.runInContext(codigoObserver, ctxObs);

  assert.equal(elStatus.title, "Seleção pública da semana.", "deve sincronizar title inicial de sourceStatus");
  assert.deepEqual({ ...opcoesObserve }, { childList: true, characterData: true, subtree: true });

  elStatus.textContent = "  A reprodução foi bloqueada. Pressione ouvir novamente.  ";
  callbackObserver();
  assert.equal(
    elStatus.title,
    "A reprodução foi bloqueada. Pressione ouvir novamente.",
    "MutationObserver deve manter sourceStatus.title sempre sincronizado com textContent.trim()"
  );
});

test("Onda 19 Vitrine Lag Fix — waveform 30 FPS sem getComputedStyle por frame / 0 rAF em 0x0, barra sem shadowBlur, medidasDoDisco cacheado, halo e pintarOCampo otimizados", async () => {
  const [appJs, barraMjs, campoMjs, desenhoMjs] = await Promise.all([
    readFile(join(APP_ROOT, "src", "app.js"), "utf8"),
    import("../src/barra-ondulada.mjs"),
    import("../src/campo-fluido.mjs"),
    import("../src/visualizador-desenho.mjs"),
  ]);

  // 1. desenharBarraOndulada: zero shadowBlur gaussiano (shadowBlur === 0) e passo adaptativo (2 ou 3)
  const sombras = [];
  let verticesCurta = 0;
  let verticesLarga = 0;
  function mockCanvasBarra(w, contarVertices) {
    const ctx = {
      shadowBlur: -1,
      shadowColor: "",
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      lineWidth: 1,
      lineCap: "",
      lineJoin: "",
      strokeStyle: "",
      fillStyle: "",
      save() {},
      restore() {},
      setTransform() {},
      clearRect() {},
      beginPath() { this._emCaminho = []; },
      moveTo(x, y) { this._emCaminho?.push({ x, y }); },
      lineTo(x, y) { this._emCaminho?.push({ x, y }); },
      quadraticCurveTo() {},
      closePath() {},
      arc() {},
      fillRect() {},
      fill() { sombras.push(this.shadowBlur); },
      stroke() {
        if (this.strokeStyle === "#1ed760" && this._emCaminho) {
          contarVertices(this._emCaminho.length);
        }
      },
    };
    return { clientWidth: w, clientHeight: 28, width: w, height: 28, getContext: () => ctx };
  }

  barraMjs.desenharBarraOndulada(mockCanvasBarra(212, (n) => { verticesCurta = n; }), {
    progresso: 0.6,
    amplitude: 1,
    fase: 0.4,
    corMarca: "#1ed760",
    variante: "dock",
  });
  barraMjs.desenharBarraOndulada(mockCanvasBarra(620, (n) => { verticesLarga = n; }), {
    progresso: 0.9,
    amplitude: 1,
    fase: 0.4,
    corMarca: "#1ed760",
    variante: "vitrine",
  });
  assert.ok(sombras.length >= 2 && sombras.every((s) => s === 0), "desenharBarraOndulada não deve usar shadowBlur > 0");
  assert.ok(verticesCurta >= 60, `barra curta deve manter suavidade (>=60 vértices, obteve ${verticesCurta})`);
  assert.ok(verticesLarga <= 200, `barra larga >360px deve usar passo=3 reduzindo vértices (obteve ${verticesLarga})`);

  // 2. desenharOHalo: tabelas cosT/sinT cacheadas por passos (0 Math.cos no 2º quadro) e ondaBase calculada 1x por quadro (<= 1441 Math.sin em vez de 14410)
  function ctxHaloFalso() {
    return {
      lineWidth: 1,
      strokeStyle: "",
      lineCap: "",
      lineJoin: "",
      globalAlpha: 1,
      save() {},
      restore() {},
      beginPath() {},
      moveTo() {},
      lineTo() {},
      closePath() {},
      stroke() {},
    };
  }
  // Aquece a tabela de passos para largura=475
  desenhoMjs.desenharOHalo(ctxHaloFalso(), { largura: 475, altura: 475, fase: 0.1 });

  const origSin = Math.sin;
  const origCos = Math.cos;
  let chamadasSinHalo = 0;
  let chamadasCosHalo = 0;
  Math.sin = (v) => { chamadasSinHalo += 1; return origSin(v); };
  Math.cos = (v) => { chamadasCosHalo += 1; return origCos(v); };
  let pontosHalo = 0;
  try {
    pontosHalo = desenhoMjs.desenharOHalo(ctxHaloFalso(), { largura: 475, altura: 475, fase: 0.75 });
  } finally {
    Math.sin = origSin;
    Math.cos = origCos;
  }
  assert.ok(pontosHalo > 500);
  assert.equal(chamadasCosHalo, 0, "2º quadro do halo no mesmo raio deve fazer 0 chamadas Math.cos");
  assert.equal(chamadasSinHalo, pontosHalo, `halo deve fazer apenas ${pontosHalo} chamadas Math.sin (1x por passo, não 5x por anel), fez ${chamadasSinHalo}`);

  // 3. pintarOCampo: exatamente 16 chamadas trigonométricas por quadro 64x64 (em vez de 65.536) e paridade exata com oCampo + asCores + comVinheta
  const coresTeste = [
    [24, 52, 108],
    [48, 128, 196],
    [214, 72, 138],
    [92, 210, 164],
    [245, 186, 76],
  ];
  const energiaTeste = [0.62, 0.48, 0.35, 0.27];
  const leadTeste = 0.41;
  const ladoCampo = 64;
  const bufferCampo = new Uint8ClampedArray(ladoCampo * ladoCampo * 4);

  let trigCampo = 0;
  Math.sin = (v) => { trigCampo += 1; return origSin(v); };
  Math.cos = (v) => { trigCampo += 1; return origCos(v); };
  let pixelsEscritos = 0;
  try {
    pixelsEscritos = campoMjs.pintarOCampo(bufferCampo, ladoCampo, 3.25, coresTeste, energiaTeste, leadTeste);
  } finally {
    Math.sin = origSin;
    Math.cos = origCos;
  }
  assert.equal(pixelsEscritos, 4096);
  assert.equal(trigCampo, 16, `pintarOCampo 64x64 deve fazer apenas 16 chamadas trigonométricas por quadro, fez ${trigCampo}`);

  // Paridade numérica pixel a pixel contra a composição pura de referência em amostra 16x16
  const ladoParidade = 16;
  const bufRapido = new Uint8ClampedArray(ladoParidade * ladoParidade * 4);
  const bufRef = new Uint8ClampedArray(ladoParidade * ladoParidade * 4);
  campoMjs.pintarOCampo(bufRapido, ladoParidade, 2.1, coresTeste, energiaTeste, leadTeste);
  for (let j = 0; j < ladoParidade; j++) {
    for (let i = 0; i < ladoParidade; i++) {
      const u = (i + 0.5) / ladoParidade;
      const v = (j + 0.5) / ladoParidade;
      const c = campoMjs.oCampo(u - 0.5, v - 0.5, 2.1, energiaTeste, leadTeste);
      const rgb = campoMjs.comVinheta(campoMjs.asCores(c, coresTeste), u, v);
      const k = (j * ladoParidade + i) * 4;
      bufRef[k] = rgb.r;
      bufRef[k + 1] = rgb.g;
      bufRef[k + 2] = rgb.b;
      bufRef[k + 3] = 255;
    }
  }
  for (let k = 0; k < bufRapido.length; k++) {
    assert.ok(Math.abs(bufRapido[k] - bufRef[k]) <= 1, `divergência no byte ${k}: ${bufRapido[k]} vs ${bufRef[k]}`);
  }

  // 4. Waveform loop em src/app.js: --brand cacheado, pinta apenas canvas ativo, 0 rAF quando 0x0 (mobile), teto de 30 FPS (>= 32ms) e definirProgresso sem redesenho síncrono redundante
  let getComputedStyleCalls = 0;
  const desenhosPorCanvas = { dock: 0, vitrine: 0 };
  const filaRaf = [];
  let proxRafId = 1;
  let vitrineAbertaVm = false;
  let agoraVm = 1000;
  let seekPendingVm = false;

  const canvasDockVm = { id: "player-waveform", clientWidth: 420, clientHeight: 26, getContext: () => ({}) };
  const canvasVtrVm = { id: "vtr-waveform", clientWidth: 560, clientHeight: 30, getContext: () => ({}) };
  const progressVm = {
    value: "0",
    style: { setProperty() {} },
  };

  const inicioOnda = appJs.indexOf("const ONDA_INTERVALO_DESENHO_MS = 32;");
  const fimOnda = appJs.indexOf("function atualizarWaveformDaFaixa(", inicioOnda);
  assert.ok(inicioOnda > 0 && fimOnda > inicioOnda, "bloco da barra ondulada otimizada deve existir em src/app.js");

  const ctxOnda = vm.createContext({
    WeakMap,
    Number,
    String,
    Boolean,
    Math,
    globalThis: {},
    performance: { now: () => agoraVm },
    document: {
      hidden: false,
      documentElement: { dataset: { theme: "dark" } },
      body: {
        classList: {
          contains: (cls) => cls === "is-tocando",
        },
      },
    },
    getComputedStyle: () => {
      getComputedStyleCalls += 1;
      return { getPropertyValue: () => " #22d3ee " };
    },
    requestAnimationFrame: (cb) => {
      const id = proxRafId++;
      filaRaf.push({ id, cb });
      return id;
    },
    cancelAnimationFrame: (id) => {
      const idx = filaRaf.findIndex((x) => x.id === id);
      if (idx >= 0) filaRaf.splice(idx, 1);
    },
    playerWaveform: canvasDockVm,
    vtrWaveform: canvasVtrVm,
    playerProgress: progressVm,
    gerarWaveformDaFaixa: () => new Array(48).fill(0.5),
    vitrineEstaAbertaAgora: () => vitrineAbertaVm,
    byId: () => null,
    seekController: { get pending() { return seekPendingVm; } },
    movimentoReduzido: () => false,
    loopAB: { estado: () => ({ a: null, b: null }) },
    activeDuration: () => 200,
    waveformHoverFracao: null,
    desenharBarraOndulada: (canvas) => {
      if (canvas === canvasVtrVm) desenhosPorCanvas.vitrine += 1;
      else if (canvas === canvasDockVm) desenhosPorCanvas.dock += 1;
    },
  });

  vm.runInContext(
    [
      appJs.slice(inicioOnda, fimOnda),
      extrairBlocoFuncao(appJs, "function definirProgresso("),
    ].join("\n\n"),
    ctxOnda
  );

  // Com Vitrine aberta: pinta SOMENTE vtrWaveform (dock = 0), --brand lido 1 única vez via cache, e throttle 30 FPS ignora quadros < 32ms
  vitrineAbertaVm = true;
  ctxOnda.sincronizarAnimacaoDaBarraOndulada();
  assert.equal(filaRaf.length, 1, "deve agendar rAF quando canvas ativo tem área > 0");

  // Simula 6 quadros de 120 Hz (a cada 8.33ms = ~50ms totais -> deve desenhar apenas 2 vezes: t=1008 e t>=1040)
  for (let step = 1; step <= 6; step++) {
    agoraVm = 1000 + step * 8.5;
    const atual = filaRaf.shift();
    atual.cb(agoraVm);
  }
  assert.equal(desenhosPorCanvas.dock, 0, "com Vitrine aberta nunca deve pintar #player-waveform oculto atrás da Vitrine");
  assert.equal(desenhosPorCanvas.vitrine, 2, `em ~51ms a 120Hz deve desenhar apenas 2 quadros (~30 FPS), desenhou ${desenhosPorCanvas.vitrine}`);
  assert.equal(getComputedStyleCalls, 1, "getComputedStyle('--brand') deve ser cacheado (1 chamada, zero por frame)");

  // definirProgresso durante rAF ativo e sem seek pendente NÃO força redesenho síncrono extra
  const antesTimeupdate = desenhosPorCanvas.vitrine;
  ctxOnda.definirProgresso(42);
  assert.equal(desenhosPorCanvas.vitrine, antesTimeupdate, "definirProgresso não deve redesenhar sincronamente quando ondaRafId já está ativo");

  // Em mobile (ambos canvases 0x0 por display: none): para ondaRafId completamente (0 rAF pendentes)
  canvasDockVm.clientWidth = 0;
  canvasDockVm.clientHeight = 0;
  canvasVtrVm.clientWidth = 0;
  canvasVtrVm.clientHeight = 0;
  ctxOnda.invalidarDimensoesWaveform();
  ctxOnda.sincronizarAnimacaoDaBarraOndulada();
  assert.equal(filaRaf.length, 0, "com canvas 0x0 (mobile) deve cancelar ondaRafId completamente (0 rAF/s)");

  // 5. medidasDoDisco cacheia getBoundingClientRect() entre quadros e relogioDoTamanho sai cedo com Vitrine fechada
  let rectCanvasCalls = 0;
  let rectAroCalls = 0;
  let vitrineAbertaDisco = false;
  const aroMock = {
    isConnected: true,
    getBoundingClientRect: () => { rectAroCalls += 1; return { width: 389, height: 389 }; },
  };
  const canvasVisMock = {
    getBoundingClientRect: () => { rectCanvasCalls += 1; return { width: 475, height: 475 }; },
    closest: () => ({ querySelector: () => aroMock }),
  };
  const inicioMedidas = appJs.indexOf("var cacheMedidasDoDisco = null;");
  const fimMedidas = appJs.indexOf("let ultimoBitmapDoDisco = null;", inicioMedidas);
  assert.ok(inicioMedidas > 0 && fimMedidas > inicioMedidas);

  const ctxDisco = vm.createContext({
    Math,
    globalThis: { devicePixelRatio: 1 },
    visualizadorCanvas: canvasVisMock,
    vitrineEstaAbertaAgora: () => vitrineAbertaDisco,
  });
  vm.runInContext(appJs.slice(inicioMedidas, fimMedidas), ctxDisco);

  // Vitrine fechada -> retorna null sem chamar getBoundingClientRect
  assert.equal(ctxDisco.medidasDoDisco(), null);
  assert.equal(rectCanvasCalls, 0);

  // Vitrine aberta -> 1ª chamada mede, 30 chamadas seguintes a 30 Hz usam cache com 0 reflows
  vitrineAbertaDisco = true;
  const m1 = ctxDisco.medidasDoDisco();
  assert.equal(m1.logico, 475);
  assert.equal(m1.ladoDoAro, 389);
  assert.equal(rectCanvasCalls, 1);
  assert.equal(rectAroCalls, 1);

  for (let q = 0; q < 30; q++) {
    const mq = ctxDisco.medidasDoDisco();
    assert.equal(mq, m1);
  }
  assert.equal(rectCanvasCalls, 1, "30 quadros do visualizador não devem repetir getBoundingClientRect no canvas");
  assert.equal(rectAroCalls, 1, "30 quadros do visualizador não devem repetir getBoundingClientRect no aro");

  // Após invalidarMedidasDoDisco(), recalcula exatamente 1 vez
  ctxDisco.invalidarMedidasDoDisco();
  ctxDisco.medidasDoDisco();
  assert.equal(rectCanvasCalls, 2);
  assert.equal(rectAroCalls, 2);

  // relogioDoTamanho tem guarda !vitrineEstaAbertaAgora()
  const idxRelogio = appJs.indexOf("relogioDoTamanho = globalThis.setInterval?.(");
  assert.ok(idxRelogio > 0);
  assert.match(
    appJs.slice(idxRelogio, idxRelogio + 220),
    /if\s*\(\s*!vitrineEstaAbertaAgora\(\)\s*\)\s*return;/,
    "relogioDoTamanho deve sair imediatamente quando a Vitrine está fechada"
  );

  // 6. visualizador-runtime.mjs: 0 leituras getComputedStyle('--brand') por quadro (corDoTema cacheada) e teto de 30 Hz em rAF nativo
  const runtimeMjs = await import("../src/visualizador-runtime.mjs");
  assert.match(appJs, /corDoTema:\s*\(\)\s*=>\s*lerCorMarcaCacheada\(\)/, "app.js deve injetar corDoTema cacheada em criarVisualizador");

  const origRaf = globalThis.requestAnimationFrame;
  const origCaf = globalThis.cancelAnimationFrame;
  const origDateNow = Date.now;
  let relogioMs = 5000;
  let cbRaf = null;
  let pinturasRaf = 0;
  try {
    Date.now = () => relogioMs;
    globalThis.requestAnimationFrame = (fn) => { cbRaf = fn; return 11; };
    globalThis.cancelAnimationFrame = () => { cbRaf = null; };
    const lacoNativo = runtimeMjs.criarOLaco({
      deveRodar: () => true,
      medir: (dt) => dt,
      pintar: () => { pinturasRaf += 1; },
    });
    lacoNativo.comecar();
    // 1º quadro em t=5000 pinta imediatamente
    cbRaf();
    assert.equal(pinturasRaf, 1);
    // Quadros de 180 Hz em t=5006, t=5012, t=5020 (< 32ms) são descartados antes de pintar/FFT
    for (const delta of [6, 12, 20, 28]) {
      relogioMs = 5000 + delta;
      cbRaf();
    }
    assert.equal(pinturasRaf, 1, "rAF nativo a 180 Hz não deve pintar antes de ~32ms (30 Hz)");
    // Em t=5034 (>= 33ms) pinta o 2º quadro
    relogioMs = 5034;
    cbRaf();
    assert.equal(pinturasRaf, 2, "deve pintar o próximo quadro ao atingir INTERVALO_MS (30 Hz)");
    lacoNativo.parar();
  } finally {
    Date.now = origDateNow;
    if (origRaf === undefined) delete globalThis.requestAnimationFrame;
    else globalThis.requestAnimationFrame = origRaf;
    if (origCaf === undefined) delete globalThis.cancelAnimationFrame;
    else globalThis.cancelAnimationFrame = origCaf;
  }

  // 7. Orçamento mobile S20 FE (dpr=3 -> escala<=2 em medidasDoDisco + ~15 FPS INTERVALO_MS*2 em pintarOCampoFluido)
  const ctxDiscoDpr3 = vm.createContext({
    Math,
    Number,
    globalThis: {
      devicePixelRatio: 3,
      innerWidth: 360,
      innerHeight: 800,
      matchMedia: () => ({ matches: true }),
    },
    visualizadorCanvas: {
      getBoundingClientRect: () => ({ width: 268, height: 268 }),
      closest: () => ({ querySelector: () => ({ isConnected: true, getBoundingClientRect: () => ({ width: 220, height: 220 }) }) }),
    },
    vitrineEstaAbertaAgora: () => true,
  });
  vm.runInContext(
    [
      extrairBlocoFuncao(appJs, "function ehViewportCelular("),
      appJs.slice(inicioMedidas, fimMedidas),
    ].join("\n\n"),
    ctxDiscoDpr3
  );
  const medidaS20 = ctxDiscoDpr3.medidasDoDisco();
  assert.equal(medidaS20.escala, 2, "S20 FE dpr=3 deve limitar escala do canvas visualizador a 2");
  assert.equal(medidaS20.bitmap, 536, "268px logico * escala 2 = 536x536 (em vez de 804x804 em dpr=3)");

  let uploadsCampo = 0;
  const ctxCampoMobile = vm.createContext({
    Math,
    Number,
    String,
    Uint8ClampedArray,
    INTERVALO_MS: desenhoMjs.INTERVALO_MS,
    globalThis: {
      innerWidth: 360,
      innerHeight: 800,
      matchMedia: () => ({ matches: true }),
    },
    campoCanvas: { width: 64 },
    campoCtx: {
      createImageData: (l) => ({ width: l, data: new Uint8ClampedArray(l * l * 4) }),
      putImageData: () => { uploadsCampo += 1; },
    },
    campoImagem: null,
    campoCores: [[20, 40, 80], [40, 90, 160], [180, 60, 120], [80, 190, 140], [230, 170, 60]],
    campoCoresSemente: "Vitrine|Artist|p1",
    campoUltimoQuadro: 0,
    campoTempo: 0,
    campoPulsoSuave: 0,
    currentTrack: { id: "p1", name: "Vitrine", creator: "Artist" },
    audio: { paused: false },
    visualizadorNo: null,
    motivoDoVisualizador: "sem-grafo",
    visualizadorEstado: { ligado: false },
    lerAsCoresDaCapa: () => null,
    gerarPaletaCincoCoresDeterministica: () => [[20, 40, 80], [40, 90, 160], [180, 60, 120], [80, 190, 140], [230, 170, 60]],
    pendurarOVisualizadorNoGrafo: () => false,
    lerAsBandas: () => null,
    pintarOCampo: () => 4096,
  });
  vm.runInContext(
    [
      extrairBlocoFuncao(appJs, "function ehViewportCelular("),
      extrairBlocoFuncao(appJs, "function pintarOCampoFluido("),
    ].join("\n\n"),
    ctxCampoMobile
  );
  // No celular: t=100 pinta (1º quadro), t=140 (+40ms < ~66.6ms) é pulado (~15 FPS), t=170 (+70ms >= ~66.6ms) pinta
  assert.equal(ctxCampoMobile.pintarOCampoFluido(100), true);
  assert.equal(ctxCampoMobile.pintarOCampoFluido(140), false, "no celular deve pular upload intermediário de 30Hz para manter ~15Hz");
  assert.equal(ctxCampoMobile.pintarOCampoFluido(170), true, "no celular deve pintar ao atingir 2 * INTERVALO_MS (~15Hz)");
  assert.equal(uploadsCampo, 2);

  // No desktop (1440x900): t=210 (+40ms >= 33.3ms) pinta normalmente a 30Hz
  ctxCampoMobile.globalThis.innerWidth = 1440;
  ctxCampoMobile.globalThis.innerHeight = 900;
  assert.equal(ctxCampoMobile.pintarOCampoFluido(210), true, "no desktop deve manter 30Hz (INTERVALO_MS)");
  assert.equal(uploadsCampo, 3);
});

test("Onda 19 Boot Splash (#roquetify-boot-splash) — 5 barras WAAPI finitas, pointer-events: none, guardas webdriver/RoquetifyAndroid, movimentoReduzido() e remoção limpa do DOM", async () => {
  const [appJs, themeCss] = await Promise.all([
    readFile(join(APP_ROOT, "src", "app.js"), "utf8"),
    readFile(join(APP_ROOT, "src", "theme.css"), "utf8"),
  ]);

  // 1. CSS em src/theme.css (Seção 30.6): zero palavra 'infinite', pointer-events: none, emblema squircle 88x88 rx 24px e 5 barras
  const idx306 = themeCss.indexOf("/* 30.6 Splash Animado");
  assert.ok(idx306 > 0, "Seção 30.6 deve existir em src/theme.css");
  const sec306 = themeCss.slice(idx306);
  assert.doesNotMatch(sec306, /\binfinite\b/i, "Seção 30.6 em src/theme.css nunca deve conter a palavra 'infinite'");
  assert.match(sec306, /#roquetify-boot-splash[\s\S]*?pointer-events:\s*none/, "#roquetify-boot-splash deve ter pointer-events: none");
  assert.match(sec306, /\.roquetify-boot-emblema\s*\{[\s\S]*?width:\s*88px[\s\S]*?height:\s*88px[\s\S]*?border-radius:\s*24px/);
  assert.match(sec306, /\.roquetify-boot-barra:nth-child\(5\)/);

  // 2. Executa mostrarSplashAberturaRoquetify em VM verificando guardas, 5 barras WAAPI finitas (iterations: 3), movimentoReduzido() e .remove()
  const chamadasAnimate = [];
  let reduzidoAtual = false;
  const filhosBody = [];

  function criarNoMock(tag) {
    const no = {
      tagName: tag.toUpperCase(),
      id: "",
      className: "",
      textContent: "",
      style: {},
      attrs: {},
      children: [],
      parentNode: null,
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      append(...nos) {
        for (const f of nos) {
          f.parentNode = this;
          this.children.push(f);
        }
      },
      remove() {
        if (!this.parentNode) return;
        const idx = this.parentNode.children.indexOf(this);
        if (idx >= 0) this.parentNode.children.splice(idx, 1);
        this.parentNode = null;
      },
      animate(keyframes, opts) {
        const reg = {
          alvoClass: this.className,
          alvoId: this.id,
          keyframes,
          opts,
          cancelada: false,
          cancel() { this.cancelada = true; },
          finished: Promise.resolve(),
        };
        chamadasAnimate.push(reg);
        return reg;
      },
    };
    return no;
  }

  const bodyMock = {
    children: filhosBody,
    append(...nos) {
      for (const f of nos) {
        f.parentNode = this;
        this.children.push(f);
      }
    },
  };

  const storageMap = new Map();
  const navMock = { webdriver: true, userAgent: "Mozilla/5.0 Chrome/131.0" };
  const timers = [];

  const ctxSplash = vm.createContext({
    String,
    Number,
    Boolean,
    Math,
    Promise,
    navigator: navMock,
    localStorage: {
      getItem: (k) => storageMap.get(k) ?? null,
      setItem: (k, v) => { storageMap.set(k, String(v)); },
    },
    document: {
      body: bodyMock,
      createElement: (tag) => criarNoMock(tag),
      getElementById: (id) => filhosBody.find((n) => n.id === id) ?? null,
    },
    movimentoReduzido: () => reduzidoAtual,
    setTimeout: (fn, ms) => {
      const t = { fn, ms, cancelado: false };
      timers.push(t);
      return t;
    },
    clearTimeout: (t) => { if (t) t.cancelado = true; },
  });

  vm.runInContext(
    [
      'const BOOT_SPLASH_STORAGE_KEY = "roquetify:abertura-inicial:v1";',
      extrairBlocoFuncao(appJs, "function mostrarSplashAberturaRoquetify("),
    ].join("\n\n"),
    ctxSplash
  );

  // Guarda 1: navigator.webdriver === true não monta automaticamente sem { forcar: true }
  assert.equal(ctxSplash.mostrarSplashAberturaRoquetify(), null);
  assert.equal(filhosBody.length, 0);

  // Guarda 2: RoquetifyAndroid WebView usa TelaAberturaAnimada nativa e não duplica splash web
  navMock.webdriver = false;
  navMock.userAgent = "Mozilla/5.0 (Linux; Android 14) RoquetifyAndroid/5.2.5";
  assert.equal(ctxSplash.mostrarSplashAberturaRoquetify(), null);
  assert.equal(filhosBody.length, 0);

  // Abertura Desktop/Web real (1ª abertura -> "Preparando seu palco musical…", 5 barras WAAPI iterations: 3)
  navMock.userAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Electron/33.0";
  const ctrl1 = ctxSplash.mostrarSplashAberturaRoquetify({ duracaoMs: 520 });
  assert.ok(ctrl1, "deve montar splash no desktop na 1ª abertura");
  assert.equal(filhosBody.length, 1);
  assert.equal(ctrl1.elemento.id, "roquetify-boot-splash");
  assert.equal(ctrl1.elemento.style.pointerEvents, "none");
  assert.equal(ctrl1.barras.length, 5, "emblema deve conter as 5 barras sonoras do Roquetify");
  assert.equal(ctrl1.legenda, "Preparando seu palco musical…");

  const animsBarras = chamadasAnimate.filter((a) => a.alvoClass === "roquetify-boot-barra");
  assert.equal(animsBarras.length, 5, "cada uma das 5 barras deve animar via WAAPI");
  for (const ab of animsBarras) {
    assert.equal(ab.opts.iterations, 3, "animação WAAPI das barras deve ter iterações finitas (3)");
  }

  // Saída suave de 340ms (opacity [1,0], scale(1)->scale(1.04)) seguida de .remove() completo do DOM
  await ctrl1.encerrar();
  const animSaida = chamadasAnimate.find((a) => a.alvoId === "roquetify-boot-splash");
  assert.ok(animSaida, "deve executar WAAPI de saída no container #roquetify-boot-splash");
  assert.equal(animSaida.opts.duration, 340);
  assert.equal(filhosBody.length, 0, "#roquetify-boot-splash deve ser completamente removido do DOM após saída");

  // Com movimentoReduzido() === true: zero animações WAAPI contínuas e remoção limpa imediata
  chamadasAnimate.length = 0;
  reduzidoAtual = true;
  const ctrlReduzido = ctxSplash.mostrarSplashAberturaRoquetify({ forcar: true, duracaoMs: 300 });
  assert.ok(ctrlReduzido);
  assert.equal(ctrlReduzido.legenda, "Sintonizando seu palco musical…", "2ª abertura usa legenda de sintonização");
  assert.equal(chamadasAnimate.length, 0, "movimentoReduzido() deve pular todas as animações WAAPI");
  await ctrlReduzido.encerrar();
  assert.equal(filhosBody.length, 0, "deve remover do DOM também com movimento reduzido");
});

test("Onda 19 PC Desktop Hover Pre-Warm & Pre-Resolve — debounce 120ms/160ms, pointerleave cancel, guardas mouse/celular, caps 120/50 + TTL 10min e hit instantâneo em playTrack", async () => {
  const appJs = await readFile(join(APP_ROOT, "src", "app.js"), "utf8");

  // 1. Contratos estruturais: todos os construtores de linhas/cartões tocáveis ligam vincularPreAquecimentoDeHover e playTrack consome consumirPreResolucaoDeHover
  for (const fnAssinatura of [
    "function makeAlbumCard(",
    "function makeCard(",
    "function makeTrackRow(",
    "function renderAllResults(",
    "function montarOTopoDaHome(",
    "async function renderHome(",
    "function listaDeFaixas(",
    "function renderLibrary(",
    "function renderQueue(",
  ]) {
    const bloco = extrairBlocoFuncao(appJs, fnAssinatura);
    assert.match(
      bloco,
      /vincularPreAquecimentoDeHover\(/,
      `${fnAssinatura} deve vincular pré-aquecimento de hover no desktop`
    );
  }

  const blocoPlayTrack = extrairBlocoFuncao(appJs, "async function playTrack(");
  assert.match(
    blocoPlayTrack,
    /consumirPreResolucaoDeHover\(item,\s*request\.signal\)/,
    "playTrack deve consumir hoverResolveCache antes de chamar remoteService.resolve"
  );

  // 2. Execução comportamental real em node:vm com relógio determinístico
  let agoraMs = 1_700_000_000_000;
  let seqTimer = 0;
  const timersAtivos = new Map();
  const prewarmUrls = [];
  let resolveCalls = 0;
  let resolveImpl = async (item) => ({
    id: "youtube:kXYiU_JCYtU",
    videoId: "kXYiU_JCYtU",
    streamUrl: "ytmusic:kXYiU_JCYtU",
    playbackType: "audio",
    source: "youtube-direct",
    playbackSource: "youtube-music",
    playbackScope: "full",
    durationSeconds: item.durationSeconds || 187,
  });

  function criarAlvoHoverMock() {
    const ouvintes = new Map();
    return {
      addEventListener(tipo, fn) {
        if (!ouvintes.has(tipo)) ouvintes.set(tipo, []);
        ouvintes.get(tipo).push(fn);
      },
      disparar(tipo, evento = {}) {
        for (const fn of ouvintes.get(tipo) ?? []) fn(evento);
      },
    };
  }

  function avancarRelogio(deltaMs) {
    const alvo = agoraMs + deltaMs;
    while (true) {
      let proximo = null;
      for (const t of timersAtivos.values()) {
        if (t.quando <= alvo && (!proximo || t.quando < proximo.quando)) {
          proximo = t;
        }
      }
      if (!proximo) break;
      timersAtivos.delete(proximo.id);
      agoraMs = proximo.quando;
      proximo.fn();
    }
    agoraMs = alvo;
  }

  let gateSeq = 0;
  let activeSeq = 0;
  const sourceStatusMock = { textContent: "", title: "" };
  const sourceAlternativeMock = { hidden: true };
  const audioMock = {
    src: "",
    dataset: {},
    error: null,
    paused: true,
    currentTime: 0,
    duration: 187,
    defaultPlaybackRate: 1,
    playbackRate: 1,
    addEventListener() {},
    removeEventListener() {},
    removeAttribute() { this.src = ""; },
    load() {},
    async play() { this.paused = false; },
    pause() { this.paused = true; },
  };

  const ctx = vm.createContext({
    URL,
    URLSearchParams,
    Error,
    Number,
    String,
    Boolean,
    Math,
    Array,
    Set,
    Map,
    WeakMap,
    Promise,
    encodeURIComponent,
    Date: { now: () => agoraMs },
    setTimeout: (fn, ms) => {
      const id = ++seqTimer;
      timersAtivos.set(id, { id, fn, ms: Number(ms) || 0, quando: agoraMs + (Number(ms) || 0) });
      return id;
    },
    clearTimeout: (id) => {
      timersAtivos.delete(id);
    },
    globalThis: {
      innerWidth: 1440,
      innerHeight: 900,
      matchMedia: () => ({ matches: false }),
    },
    window: {},
    navigator: { onLine: true },
    localStorage: {},
    fetch: (url) => {
      const str = String(url);
      if (str.startsWith("/api/ytmusic-prewarm?")) {
        prewarmUrls.push(str);
      }
      return Promise.resolve({ ok: true, json: async () => ({ ok: true }) });
    },
    audio: audioMock,
    sourceStatus: sourceStatusMock,
    sourceAlternative: sourceAlternativeMock,
    alternativeTrack: null,
    pendingTrack: null,
    currentTrack: null,
    recordingTarget: null,
    audioRequest: null,
    audioAguardandoStream: false,
    restoredPlayback: null,
    restorePositionListener: null,
    playingBlobUrl: null,
    lyricsTrackId: null,
    lyricsOffset: 0,
    lyricsFollow: true,
    lyricsLines: [],
    jaPulouSilencioNaFaixa: false,
    modoDaLetra: "sob-demanda",
    prefNormalizarVolume: false,
    visiblePlayableTracks: [],
    queueTracks: [],
    audioScopes: {},
    playerDock: { hidden: true, dataset: {}, setAttribute() {} },
    playerTitle: { textContent: "" },
    playerArtist: { textContent: "" },
    playerArt: { alt: "" },
    playerSource: { href: "", textContent: "", title: "" },
    playerProgress: { disabled: false },
    playbackSpeed: { value: "1", disabled: false },
    playerVolume: { disabled: false },
    lyricsToggle: { disabled: false, setAttribute() {} },
    playerCurrent: { textContent: "" },
    playerDuration: { textContent: "" },
    lyricsOffsetDisplay: { textContent: "" },
    lyricsFollowButton: { textContent: "", setAttribute() {} },
    lyricsContent: { replaceChildren() {} },
    lyricsPanel: { hidden: true },
    lyricsStatus: { textContent: "" },
    youtubePlayer: { pauseVideo() {} },
    youtubeStage: { hidden: true },
    youtubeProgressTimer: null,
    spotifyController: { pause() {} },
    spotifyStage: { hidden: true },
    clearInterval() {},
    byId: () => null,
    notify() {},
    playbackGate: {
      begin() {
        gateSeq += 1;
        activeSeq = gateSeq;
        const meu = gateSeq;
        return {
          signal: { aborted: false },
          isCurrent: () => activeSeq === meu,
        };
      },
    },
    recordingUI: { cancel() {}, update() {} },
    recordingChoices: { get: () => null, save() {} },
    withRecordingChoice: (t) => t,
    queueContinuation: { cancel() {} },
    seekController: { cancel() {} },
    setQueue: (fila, t) => {
      // Simula selectQueueOccurrence anexando entryId em playTrack (valida que chavePreResolucaoDeHover não quebra com entryId novo!)
      const comOcc = { ...t, entryId: "occ:0" };
      ctx.queueTracks = Array.isArray(fila) && fila.length ? [comOcc] : [comOcc];
      return comOcc;
    },
    aplicarCapa() {},
    vitrine: { estaAberta: () => false, atualizar() {} },
    atualizarGleamDoDock() {},
    atualizarSpotlightTocando() {},
    occurrenceKey: (t) => JSON.stringify([t?.id ?? "", t?.entryId ?? ""]),
    sameOccurrence: (a, b) => Boolean(a && b && a.id === b.id),
    offlineAudio: { read: async () => null },
    remoteService: {
      headers: () => ({ accept: "application/json" }),
      resolve: async (t, sig) => {
        resolveCalls += 1;
        return resolveImpl(t, sig);
      },
    },
    isPreviewPlayback: () => false,
    isPartialPlayback: () => false,
    isPreviewOnly: () => false,
    previewSecondsFor: () => 30,
    isYouTubeTrack: (t) => t?.playbackType === "youtube",
    isSpotifyTrack: (t) => t?.playbackType === "spotify-embed",
    eqCadeia: { reaplicarTimescaleSeAtivo() {}, contexto: { state: "running" } },
    barramentoAudio: { retomar() {}, aplicarNormalizacaoDb() {} },
    motorDeCrossfade: { cancelarFade() {} },
    MOTIVOS_DE_CANCELAMENTO: { TROCA_DE_FAIXA: "troca" },
    nomeDaFonte: (t) => t?.sourceLabel || t?.source || "Catálogo",
    loopAB: { limpar() {} },
    atualizarUILoopAB() {},
    fadeDeSono: { cancelar() {} },
    atualizarAuraDaFaixa() {},
    atualizarWaveformDaFaixa() {},
    atualizarSeloDeAudio() {},
    licenseLabel: () => "",
    definirProgresso() {},
    formatTime: () => "3:07",
    updateMediaSession() {},
    updateFavoriteUI() {},
    updateDownloadUI() {},
    renderQueue() {},
    loadLyricsOffset: () => 0,
    loadLyrics() {},
    recordPlayback() {},
    compatController: { emit() {} },
    trackSnapshot: (t) => t,
    activePaused: () => false,
    savePlaybackSession() {},
    playSpotifyEmbed: async () => {},
    playYouTubeVideo: async () => {},
    seekActive() {},
    restaurarRotuloDockDaFaixaAtual() {},
  });

  vm.runInContext(
    [
      "const PREWARM_VIDEO_IDS_MAX = 120;",
      "const HOVER_PREWARM_DELAY_MS = 120;",
      "const HOVER_RESOLVE_DELAY_MS = 160;",
      "const HOVER_RESOLVE_CACHE_MAX = 50;",
      "const HOVER_RESOLVE_TTL_MS = 10 * 60 * 1000;",
      "const prewarmVideoIdsSent = new Set();",
      "const hoverResolveCache = new Map();",
      "const alvoHoverPreAquecimento = new WeakMap();",
      extrairBlocoFuncao(appJs, "function ehViewportCelular("),
      extrairBlocoFuncao(appJs, "function faixaPodeTocarOuResolver("),
      extrairBlocoFuncao(appJs, "function extrairVideoIdYtMusic("),
      extrairBlocoFuncao(appJs, "function aquecerVideoYtMusic("),
      extrairBlocoFuncao(appJs, "function chavePreResolucaoDeHover("),
      extrairBlocoFuncao(appJs, "function normalizarItemParaPreResolucao("),
      extrairBlocoFuncao(appJs, "function iniciarPreResolucaoDeHover("),
      extrairBlocoFuncao(appJs, "function invalidarPreResolucaoDeHover("),
      extrairBlocoFuncao(appJs, "async function consumirPreResolucaoDeHover("),
      extrairBlocoFuncao(appJs, "function vincularPreAquecimentoDeHover("),
      extrairBlocoFuncao(appJs, "function retomarContextoAudioNoGesto("),
      extrairBlocoFuncao(appJs, "async function buscarCandidatoAlternativoDiferente("),
      extrairBlocoFuncao(appJs, "async function playTrack("),
      "globalThis.__inspecionarHover = () => ({ prewarmSize: prewarmVideoIdsSent.size, hasPrewarm: (id) => prewarmVideoIdsSent.has(id), cacheSize: hoverResolveCache.size });",
    ].join("\n\n"),
    ctx
  );

  // Sub-caso A: Faixa direta ytmusic: — sweep rápido (<120ms) cancela no pointerleave (0 chamadas); hover >=120ms dispara /api/ytmusic-prewarm 1x por videoId
  const linhaYt = criarAlvoHoverMock();
  ctx.vincularPreAquecimentoDeHover(linhaYt, {
    id: "yt:dQw4w9WgXcQ",
    name: "Never Gonna Give You Up",
    creator: "Rick Astley",
    streamUrl: "ytmusic:dQw4w9WgXcQ",
    playbackType: "audio",
    durationSeconds: 213,
  });

  linhaYt.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(80);
  linhaYt.disparar("pointerleave", { pointerType: "mouse" });
  avancarRelogio(100);
  assert.equal(prewarmUrls.length, 0, "pointerleave antes de 120ms deve cancelar o debounce sem chamar rede");

  linhaYt.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(119);
  assert.equal(prewarmUrls.length, 0, "aos 119ms ainda não disparou");
  avancarRelogio(1);
  assert.deepEqual(prewarmUrls, ["/api/ytmusic-prewarm?videoId=dQw4w9WgXcQ"]);

  // Hover repetido no mesmo videoId não duplica requisição
  linhaYt.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(200);
  assert.equal(prewarmUrls.length, 1, "mesmo videoId só deve pré-aquecer uma única vez");

  // Sub-caso B: Guardas estritas — touch/pen no desktop OU viewport celular (<=760px) fazem ZERO chamadas
  const linhaTouch = criarAlvoHoverMock();
  ctx.vincularPreAquecimentoDeHover(linhaTouch, {
    id: "yt:abcdefghijk",
    name: "Touch Track",
    creator: "Artist",
    streamUrl: "ytmusic:abcdefghijk",
    playbackType: "audio",
  });
  linhaTouch.disparar("pointerenter", { pointerType: "touch" });
  linhaTouch.disparar("pointerenter", { pointerType: "pen" });
  avancarRelogio(300);
  assert.equal(prewarmUrls.length, 1, "pointerType !== 'mouse' nunca deve disparar prewarm");

  ctx.globalThis.innerWidth = 360;
  ctx.globalThis.innerHeight = 800;
  linhaTouch.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(300);
  assert.equal(prewarmUrls.length, 1, "ehViewportCelular() === true nunca deve disparar prewarm");
  ctx.globalThis.innerWidth = 1440;
  ctx.globalThis.innerHeight = 900;

  // Sub-caso C: Catálogo youtube-resolve (160ms debounce) -> popula hoverResolveCache + encadeia /api/ytmusic-prewarm -> playTrack consome cache com 0 chamadas extras a remoteService.resolve!
  const faixaDeezer = {
    id: "deezer:3135556",
    remoteId: "3135556",
    name: "Numb",
    creator: "Linkin Park",
    source: "deezer",
    streamUrl: "resolve:deezer:3135556",
    playbackType: "youtube-resolve",
    durationSeconds: 187,
  };
  const cardDeezer = criarAlvoHoverMock();
  ctx.vincularPreAquecimentoDeHover(cardDeezer, faixaDeezer);

  cardDeezer.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(120);
  cardDeezer.disparar("pointerleave", { pointerType: "mouse" });
  avancarRelogio(100);
  assert.equal(resolveCalls, 0, "pointerleave aos 120ms (<160ms) deve cancelar pré-resolução");

  cardDeezer.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(159);
  assert.equal(resolveCalls, 0, "aos 159ms ainda aguarda debounce de 160ms");
  avancarRelogio(1);
  assert.equal(resolveCalls, 1, "aos 160ms deve iniciar pré-resolução especulativa");
  // Deixa toda a fila de microtasks cross-realm da promessa de resolve encadear aquecerVideoYtMusic
  await new Promise((r) => setImmediate(r));
  assert.ok(
    prewarmUrls.includes("/api/ytmusic-prewarm?videoId=kXYiU_JCYtU"),
    "pré-resolução para ytmusic: deve pré-aquecer imediatamente /api/ytmusic-prewarm"
  );

  // Clique do usuário logo após o hover: playTrack reutiliza hoverResolveCache sem nova ida a /api/music-resolve!
  await ctx.playTrack(faixaDeezer, [faixaDeezer]);
  assert.equal(resolveCalls, 1, "playTrack deve reutilizar hoverResolveCache com ZERO chamadas extras a remoteService.resolve");
  assert.equal(audioMock.src, "/api/ytmusic-stream?videoId=kXYiU_JCYtU");
  assert.equal(sourceStatusMock.textContent, "Reproduzindo Numb.");

  // Sub-caso D: Falha na pré-resolução especulativa de hover é descartada e NUNCA impede playTrack de resolver ao clicar
  let falharNoHover = true;
  resolveImpl = async () => {
    if (falharNoHover) throw new Error("Falha transitória de rede no hover");
    return {
      id: "youtube:eVTXPUF4Oz4",
      videoId: "eVTXPUF4Oz4",
      streamUrl: "ytmusic:eVTXPUF4Oz4",
      playbackType: "audio",
      source: "youtube-direct",
      playbackSource: "youtube-music",
      playbackScope: "full",
      durationSeconds: 216,
    };
  };
  const faixaSpotifyImportada = {
    remoteId: "sp_in_the_end",
    name: "In The End",
    creator: "Linkin Park",
    source: "spotify",
    streamUrl: "",
    durationSeconds: 216,
  };
  const linhaImportada = criarAlvoHoverMock();
  ctx.vincularPreAquecimentoDeHover(linhaImportada, faixaSpotifyImportada);

  resolveCalls = 0;
  linhaImportada.disparar("pointerenter", { pointerType: "mouse" });
  avancarRelogio(160);
  await new Promise((r) => setImmediate(r));
  assert.equal(resolveCalls, 1, "tentou pré-resolver no hover");

  // Rede volta e usuário clica na faixa importada: playTrack cai de forma transparente em remoteService.resolve e toca!
  falharNoHover = false;
  await ctx.playTrack(faixaSpotifyImportada, [faixaSpotifyImportada]);
  assert.equal(resolveCalls, 2, "entrada falha do hover foi descartada e playTrack resolveu normalmente no clique");
  assert.equal(audioMock.src, "/api/ytmusic-stream?videoId=eVTXPUF4Oz4");
  assert.equal(sourceStatusMock.textContent, "Reproduzindo In The End.");

  // Sub-caso E: Expiração por TTL (10 min) + limites máximos de memória (120 prewarmVideoIdsSent / 50 hoverResolveCache)
  avancarRelogio(10 * 60 * 1000 + 5);
  const expirado = await ctx.consumirPreResolucaoDeHover(faixaDeezer);
  assert.equal(expirado, null, "entrada com >= 10 min de idade deve expirar e retornar null");

  for (let i = 0; i < 130; i += 1) {
    const vid = `V${String(i).padStart(10, "0")}`;
    ctx.aquecerVideoYtMusic(vid);
  }
  const estadoAposPrewarm = ctx.globalThis.__inspecionarHover();
  assert.equal(estadoAposPrewarm.prewarmSize, 120, "prewarmVideoIdsSent deve respeitar teto máximo de 120 IDs");
  assert.equal(estadoAposPrewarm.hasPrewarm("V0000000000"), false, "IDs mais antigos devem ser despejados quando o Set atinge 120");
  assert.equal(estadoAposPrewarm.hasPrewarm("V0000000129"), true, "IDs mais recentes permanecem no Set");

  for (let i = 0; i < 56; i += 1) {
    ctx.iniciarPreResolucaoDeHover({
      id: `cat:${i}`,
      name: `Track ${i}`,
      creator: "Artist",
      streamUrl: `resolve:cat:${i}`,
      playbackType: "youtube-resolve",
      durationSeconds: 180,
    });
  }
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.globalThis.__inspecionarHover().cacheSize, 50, "hoverResolveCache deve respeitar teto máximo de 50 entradas");
});



