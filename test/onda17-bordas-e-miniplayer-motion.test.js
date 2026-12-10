import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CURVA_MOLA_VIEW_TRANSITION,
  LAYOUTS_MINI,
  normalizarLayoutMini,
  proximoLayoutMini,
  rotuloLayoutMini,
  setupMiniPlayerMotion,
  transicionarComMola,
} from '../src/mini-player-motion.mjs';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function criarMockElemento(tag, id = '') {
  const attrs = new Map();
  const listeners = new Map();
  const children = [];
  const classSet = new Set();
  const animacoes = [];
  const el = {
    tagName: String(tag).toUpperCase(),
    id,
    type: '',
    title: '',
    hidden: false,
    dataset: {},
    children,
    parentElement: null,
    get className() { return [...classSet].join(' '); },
    set className(v) {
      classSet.clear();
      for (const c of String(v ?? '').split(/\s+/).filter(Boolean)) classSet.add(c);
    },
    classList: {
      add: (...cs) => cs.forEach((c) => classSet.add(c)),
      remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
      contains: (c) => classSet.has(c),
      toggle: (c, f) => {
        const next = typeof f === 'boolean' ? f : !classSet.has(c);
        if (next) classSet.add(c); else classSet.delete(c);
        return next;
      },
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => attrs.get(k) ?? null,
    appendChild(child) {
      child.parentElement = el;
      children.push(child);
      return child;
    },
    prepend(child) {
      child.parentElement = el;
      children.unshift(child);
      return child;
    },
    before(sib) {
      if (!el.parentElement) return;
      const idx = el.parentElement.children.indexOf(el);
      sib.parentElement = el.parentElement;
      if (idx >= 0) el.parentElement.children.splice(idx, 0, sib);
    },
    after(sib) {
      if (!el.parentElement) return;
      const idx = el.parentElement.children.indexOf(el);
      sib.parentElement = el.parentElement;
      if (idx >= 0) el.parentElement.children.splice(idx + 1, 0, sib);
    },
    querySelector(sel) {
      const cls = sel.startsWith('.') ? sel.slice(1) : null;
      const walk = (node) => {
        for (const c of node.children ?? []) {
          if (cls && c.classList?.contains(cls)) return c;
          const found = walk(c);
          if (found) return found;
        }
        return null;
      };
      return walk(el);
    },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    dispatch(ev, payload = {}) {
      for (const fn of listeners.get(ev) ?? []) fn(payload);
    },
    animate(keyframes, opts) {
      const state = { keyframes, opts, playing: true };
      const anim = {
        state,
        play() { state.playing = true; },
        pause() { state.playing = false; },
      };
      animacoes.push(anim);
      return anim;
    },
    _animacoes: animacoes,
  };
  return el;
}

test('Onda 17: bin/roquetify-dwm.exe PE valido e electron/main.mjs com cantos DWM e mini-dimensao', async () => {
  const dwmExe = await readFile(join(APP_ROOT, 'bin', 'roquetify-dwm.exe'));
  assert.ok(dwmExe.length > 1024, 'roquetify-dwm.exe deve existir e ser nao-vazio');
  assert.equal(dwmExe[0], 0x4d, 'PE magic M');
  assert.equal(dwmExe[1], 0x5a, 'PE magic Z');

  const dwmCs = await readFile(join(APP_ROOT, 'electron', 'roquetify-dwm.cs'), 'utf8');
  assert.ok(dwmCs.includes('DwmSetWindowAttribute'));
  assert.ok(dwmCs.includes('DWMWA_WINDOW_CORNER_PREFERENCE = 33'));

  const mainMjs = await readFile(join(APP_ROOT, 'electron', 'main.mjs'), 'utf8');
  assert.ok(mainMjs.includes('roundedCorners: true'));
  assert.ok(mainMjs.includes('aplicarCantosDwm'));
  assert.ok(mainMjs.includes('acao === "mini-dimensao"'));
});

test('Onda 17: mini-player-motion.mjs cicla layouts, usa View Transitions, WAAPI e Escape', async () => {
  assert.deepEqual(LAYOUTS_MINI, ['card', 'pilula', 'vertical']);
  assert.equal(normalizarLayoutMini('invalido'), 'card');
  assert.equal(proximoLayoutMini('card'), 'pilula');
  assert.equal(proximoLayoutMini('pilula'), 'vertical');
  assert.equal(proximoLayoutMini('vertical'), 'card');
  assert.ok(rotuloLayoutMini('pilula').includes('Pílula'));
  assert.ok(CURVA_MOLA_VIEW_TRANSITION.startsWith('linear('));

  let vtChamado = 0;
  let mutou = false;
  await transicionarComMola(() => { mutou = true; }, {
    doc: {
      startViewTransition(fn) {
        vtChamado += 1;
        fn();
        return { finished: Promise.resolve() };
      },
    },
    win: { matchMedia: () => ({ matches: false }) },
  });
  assert.equal(vtChamado, 1);
  assert.equal(mutou, true);

  const ids = new Map();
  const body = criarMockElemento('body');
  body.classList.add('is-mini-player');
  const dock = criarMockElemento('section', 'player-dock');
  dock.className = 'player-dock';
  const nowPlaying = criarMockElemento('div');
  nowPlaying.className = 'now-playing';
  const art = criarMockElemento('img', 'player-art');
  const copy = criarMockElemento('div');
  copy.className = 'player-copy';
  const title = criarMockElemento('strong', 'player-title');
  const extraTools = criarMockElemento('div', 'mini-extra-tools');
  const audio = criarMockElemento('audio', 'audio-player');
  audio.paused = true;
  audio.ended = false;

  copy.appendChild(title);
  nowPlaying.appendChild(art);
  nowPlaying.appendChild(copy);
  dock.appendChild(nowPlaying);
  dock.appendChild(extraTools);
  for (const el of [dock, art, title, extraTools, audio]) ids.set(el.id, el);

  const docListeners = new Map();
  const docMock = {
    body,
    getElementById: (id) => ids.get(id) ?? null,
    querySelector: (sel) => dock.querySelector(sel),
    createElement: (tag) => {
      const el = criarMockElemento(tag);
      return new Proxy(el, {
        set(target, prop, value) {
          target[prop] = value;
          if (prop === 'id' && value) ids.set(value, target);
          return true;
        },
      });
    },
    createElementNS: (_ns, tag) => criarMockElemento(tag),
    startViewTransition(fn) {
      vtChamado += 1;
      fn();
      return { finished: Promise.resolve() };
    },
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
  };

  const acoesJanela = [];
  const winMock = {
    matchMedia: () => ({ matches: false }),
    roquetifyDesktop: {
      janelaAcao: async (acao, valor) => { acoesJanela.push([acao, valor]); return { ok: true }; },
    },
  };
  const store = new Map();
  const storageMock = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, String(v)),
  };

  const ctrl = setupMiniPlayerMotion({ doc: docMock, win: winMock, storage: storageMock });
  assert.ok(ctrl);
  assert.equal(ctrl.obterLayout(), 'card');
  assert.ok(dock.querySelector('.mini-vinyl-disc'), 'disco vinil criado');
  const eqWrap = dock.querySelector('.mini-eq-bars');
  assert.ok(eqWrap && eqWrap.children.length === 5, '5 barras EQ criadas');
  assert.ok(ids.get('mini-layout-cycle'), 'botao alternar formato criado');
  assert.ok(ids.get('mini-vertical-collapse'), 'botao chevron recolher criado');
  assert.ok(ids.get('mini-pill-expand'), 'botao expandir pilula criado');

  // Audio play ativa WAAPI; pause congela
  audio.paused = false;
  audio.dispatch('play');
  assert.equal(dock.dataset.miniAnimando, 'true');
  assert.equal(eqWrap.children[0]._animacoes[0].state.playing, true);
  audio.paused = true;
  audio.dispatch('pause');
  assert.equal(dock.dataset.miniAnimando, 'false');
  assert.equal(eqWrap.children[0]._animacoes[0].state.playing, false);

  // Clicar no ciclo muda card -> pilula -> vertical e avisa Electron
  ids.get('mini-layout-cycle').dispatch('click');
  assert.equal(ctrl.obterLayout(), 'pilula');
  assert.equal(body.dataset.miniLayout, 'pilula');
  ids.get('mini-layout-cycle').dispatch('click');
  assert.equal(ctrl.obterLayout(), 'vertical');
  assert.deepEqual(acoesJanela, [['mini-dimensao', 'pilula'], ['mini-dimensao', 'vertical']]);

  // Escape em vertical recolhe para pilula com stopImmediatePropagation
  let impediu = false;
  for (const fn of docListeners.get('keydown') ?? []) {
    fn({
      key: 'Escape',
      preventDefault() {},
      stopImmediatePropagation() { impediu = true; },
    });
  }
  assert.equal(impediu, true);
  assert.equal(ctrl.obterLayout(), 'pilula');
});

test('Onda 17: theme.css respeita motion-performance, define cantos arredondados e View Transitions', async () => {
  const themeCss = await readFile(join(APP_ROOT, 'src', 'theme.css'), 'utf8');
  const idxSec28 = themeCss.indexOf('28. ONDA 17');
  assert.ok(idxSec28 > 0, 'Secao 28 Onda 17 presente em theme.css');
  const sec28 = themeCss.slice(idxSec28);

  assert.ok(sec28.includes('::view-transition-group(rq-mini-shell)'));
  assert.ok(sec28.includes('::view-transition-group(rq-mini-art)'));
  assert.ok(sec28.includes('::view-transition-group(rq-mini-title)'));
  assert.ok(sec28.includes('::view-transition-group(rq-mini-artist)'));
  assert.ok(sec28.includes('data-janela-maximizada="true"'));
  assert.ok(sec28.includes('data-mini-layout="pilula"'));
  assert.ok(sec28.includes('data-mini-layout="vertical"'));
  assert.ok(sec28.includes('.mini-vinyl-disc'));
  assert.ok(sec28.includes('.mini-eq-bars'));
  assert.ok(sec28.includes('#vitrine .vitrine-corpo'));
  assert.ok(sec28.includes('calc(100dvh - 476px)'));
  assert.ok(sec28.includes('#vitrine .vitrine-topo'));
  assert.doesNotMatch(sec28, /backdrop-filter/);
  assert.doesNotMatch(sec28, /transition\s*:\s*all\b/);
  assert.doesNotMatch(sec28, /animation\s*:[^;}]*\binfinite\b/);
});

test('Onda 17: icones squircle arredondados (SVG+PNG), tela cheia stateful e guarda de mock DOM', async () => {
  const svg = await readFile(join(APP_ROOT, 'icons', 'roquetify.svg'), 'utf8');
  assert.ok(svg.includes('rx="112"'), 'icone SVG deve usar squircle arredondado rx=112');
  assert.ok((svg.match(/<rect\b/g) || []).length >= 6, 'icone SVG mantem fundo + 5 barras');

  // PNG RGBA: verifica cabecalho PNG + IHDR colorType=6 (RGBA) nos 3 tamanhos
  for (const nome of ['roquetify-512.png', 'roquetify-192.png', 'roquetify-180.png']) {
    const png = await readFile(join(APP_ROOT, 'icons', nome));
    assert.equal(png[0], 0x89);
    assert.equal(png[1], 0x50);
    assert.equal(png[2], 0x4e);
    assert.equal(png[3], 0x47);
    assert.equal(png[25], 6, `${nome} deve ter canal alfa RGBA (colorType=6) para cantos transparentes`);
  }

  const mainMjs = await readFile(join(APP_ROOT, 'electron', 'main.mjs'), 'utf8');
  assert.ok(mainMjs.includes('estadoAntesDaTelaCheia'));
  assert.ok(mainMjs.includes('estaEmTelaCheia'));
  assert.ok(mainMjs.includes('restaurarEstadoPrevio'));
  assert.ok(mainMjs.includes('obterDisplayBoundsDaJanela'));
  assert.ok(mainMjs.includes('modo === "seletor"'), 'preset seletor para expandir miniplayer ao abrir picker de playlists');
  assert.ok(mainMjs.includes('aplicarBoundsMonitor'), 're-aplica bounds do monitor apos unmaximize no fallback de tela cheia');

  const indexHtml = await readFile(join(APP_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="vtr-miniplayer-toggle"'), 'Vitrine expoe atalho direto para o Mini-Player');

  const appJs = await readFile(join(APP_ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appJs.includes('byId("vtr-miniplayer-toggle")'), 'handler de clique do botao Mini-Player na Vitrine');
  assert.ok(appJs.includes('restaurarMiniAposSeletor'), 'miniplayer restaura dimensao ao fechar seletor de playlists');

  const themeCss = await readFile(join(APP_ROOT, 'src', 'theme.css'), 'utf8');
  assert.ok(themeCss.includes('body.is-mini-player #seletor-de-playlists[open]'), 'CSS responsivo do seletor de playlists no Mini-Player');
  assert.ok(themeCss.includes('#vitrine .vitrine-topo {\r\n  -webkit-app-region: drag;') || themeCss.includes('#vitrine .vitrine-topo {\n  -webkit-app-region: drag;'), 'topo da Vitrine arrastavel quando janela flutuante');
  assert.ok(themeCss.includes('body.tem-barra-da-janela:not([data-tela-cheia="true"]) #janela-barra'), 'barra da janela acima da Vitrine');

  const preloadCjs = await readFile(join(APP_ROOT, 'electron', 'preload.cjs'), 'utf8');
  assert.ok(preloadCjs.includes('typeof valor === "string" && valor.length <= 32'));

  // Mock minimal sem .dataset nao pode lançar erro (regressao playlist-completeness-ui)
  const dockSemDataset = {
    querySelector: () => null,
    prepend: () => {},
    appendChild: () => {},
  };
  const docMin = {
    body: {},
    getElementById: (id) => (id === 'player-dock' ? dockSemDataset : null),
    createElement: () => ({ setAttribute: () => {} }),
    addEventListener: () => {},
  };
  assert.doesNotThrow(() => setupMiniPlayerMotion({ doc: docMin, win: {}, storage: {} }));
});
