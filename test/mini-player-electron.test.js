import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { registerHooks } from "node:module";
import { soCodigo } from "../src/so-codigo.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const MAIN_PATH = join(APP, "electron", "main.mjs");

// ===========================================================================
// 1. Invariantes estáticas em electron/main.mjs
// ===========================================================================
test("electron/main.mjs declara constantes de dimensão do miniplayer e remove altura antiga 190/150", async () => {
  const fonteBruta = await readFile(MAIN_PATH, "utf8");
  const codigo = soCodigo(fonteBruta);

  assert.match(codigo, /\bconst\s+MINI_LARGURA\s*=\s*440\s*;/);
  assert.match(codigo, /\bconst\s+MINI_ALTURA\s*=\s*268\s*;/);
  assert.match(codigo, /\bconst\s+MINI_LARGURA_MIN\s*=\s*360\s*;/);
  assert.match(codigo, /\bconst\s+MINI_ALTURA_MIN\s*=\s*244\s*;/);
  assert.match(codigo, /\bconst\s+LARGURA_MINIMA\s*=\s*980\s*;/);
  assert.match(codigo, /\bconst\s+ALTURA_MINIMA\s*=\s*680\s*;/);

  // Cold-start (nasceEmMini) deve usar as constantes e nunca os valores quebrados 190/150.
  const trechoCreate = codigo.slice(codigo.indexOf("function createWindow("));
  const blocoBrowserWindow = trechoCreate.slice(0, trechoCreate.indexOf("backgroundColor"));
  assert.match(blocoBrowserWindow, /width:\s*MINI_LARGURA/);
  assert.match(blocoBrowserWindow, /height:\s*MINI_ALTURA/);
  assert.match(blocoBrowserWindow, /minWidth:\s*MINI_LARGURA_MIN/);
  assert.match(blocoBrowserWindow, /minHeight:\s*MINI_ALTURA_MIN/);
  assert.doesNotMatch(blocoBrowserWindow, /\bheight:\s*190\b/);
  assert.doesNotMatch(blocoBrowserWindow, /\bminHeight:\s*150\b/);
});

test("roquetify:set-mini-player captura isMaximized/isFullScreen antes de desmaximizar, usa animate:false e guarda DWM", async () => {
  const codigo = soCodigo(await readFile(MAIN_PATH, "utf8"));
  const inicio = codigo.indexOf('ipcMain.handle("roquetify:set-mini-player"');
  assert.ok(inicio >= 0, "handler roquetify:set-mini-player não encontrado");
  const fim = codigo.indexOf("async function createWindow(", inicio);
  const corpo = codigo.slice(inicio, fim);

  // Captura de estado maximizado/fullscreen ANTES de unmaximize/setFullScreen(false).
  const posIsMax = corpo.indexOf("window.isMaximized()");
  const posUnmax = corpo.indexOf("window.unmaximize()");
  const posIsFs = corpo.indexOf("window.isFullScreen()");
  const posExitFs = corpo.indexOf("window.setFullScreen(false)");
  assert.ok(posIsMax > 0 && posUnmax > posIsMax, "isMaximized() deve ser capturado antes de unmaximize()");
  assert.ok(posIsFs > 0 && posExitFs > posIsFs, "isFullScreen() deve ser capturado antes de setFullScreen(false)");

  // Sem animações nativas em setBounds/setSize (evita race com DWM em janela sem moldura).
  assert.doesNotMatch(corpo, /window\.setSize\s*\(/, "não deve usar setSize no miniplayer");
  assert.doesNotMatch(corpo, /window\.setBounds\s*\([^)]*,\s*true\s*\)/, "setBounds nunca deve usar animate: true");
  assert.match(corpo, /window\.setBounds\s*\(\s*alvoMini\s*,\s*false\s*\)/);
  assert.match(corpo, /window\.setBounds\s*\(\s*alvoNormal\s*,\s*false\s*\)/);

  // Flags obrigatórias de janela.
  assert.match(corpo, /window\.setResizable\s*\(\s*true\s*\)/);
  assert.match(corpo, /window\.setAlwaysOnTop\s*\(\s*true\s*,\s*"floating"\s*\)/);
  assert.match(corpo, /window\.setAlwaysOnTop\s*\(\s*false\s*\)/);
  assert.match(corpo, /window\.setMinimumSize\s*\(\s*MINI_LARGURA_MIN\s*,\s*MINI_ALTURA_MIN\s*\)/);
  assert.match(corpo, /window\.setMinimumSize\s*\(\s*LARGURA_MINIMA\s*,\s*ALTURA_MINIMA\s*\)/);

  // Guarda assíncrona contra DWM (60ms).
  assert.match(corpo, /setTimeout\s*\(/);
  assert.match(corpo, /MINI_LARGURA\s*\+\s*80/);
  assert.match(corpo, /MINI_ALTURA\s*\+\s*80/);
  assert.match(corpo, /,\s*60\s*\)/);

  // Guarda de origem preservada.
  assert.match(corpo, /veioDoApp\(event\)/);
});

// ===========================================================================
// 2. Testes comportamentais carregando electron/main.mjs com mock de Electron
// ===========================================================================
const ORIGIN = "http://127.0.0.1:41730";

function criarMockWindow(opcoes = {}) {
  let bounds = {
    x: Number.isFinite(opcoes.x) ? opcoes.x : 100,
    y: Number.isFinite(opcoes.y) ? opcoes.y : 80,
    width: Number.isFinite(opcoes.width) ? opcoes.width : 1280,
    height: Number.isFinite(opcoes.height) ? opcoes.height : 800,
  };
  let minSize = [opcoes.minWidth ?? 980, opcoes.minHeight ?? 680];
  let maximized = Boolean(opcoes.maximized);
  let fullScreen = Boolean(opcoes.fullScreen);
  let alwaysOnTop = Boolean(opcoes.alwaysOnTop);
  let alwaysOnTopLevel = null;
  let resizable = true;
  let destroyed = false;
  let ignoreFirstSetBoundsAfterUnmaximize = Boolean(opcoes.simularDwmLento);
  let unmaximizeChamado = false;
  const chamadas = [];
  const listeners = new Map();

  const win = {
    opcoesCriacao: opcoes,
    chamadas,
    webContents: {
      isDestroyed: () => destroyed,
      setWindowOpenHandler: () => {},
      on: () => {},
      send: () => {},
    },
    isDestroyed: () => destroyed,
    destroy: () => {
      destroyed = true;
      for (const fn of listeners.get("closed") ?? []) fn();
    },
    isMaximized: () => {
      chamadas.push(["isMaximized", maximized]);
      return maximized;
    },
    maximize: () => {
      chamadas.push(["maximize"]);
      maximized = true;
    },
    unmaximize: () => {
      chamadas.push(["unmaximize"]);
      maximized = false;
      unmaximizeChamado = true;
    },
    isFullScreen: () => {
      chamadas.push(["isFullScreen", fullScreen]);
      return fullScreen;
    },
    setFullScreen: (flag) => {
      chamadas.push(["setFullScreen", flag]);
      fullScreen = Boolean(flag);
    },
    setResizable: (flag) => {
      chamadas.push(["setResizable", flag]);
      resizable = Boolean(flag);
    },
    isResizable: () => resizable,
    setMinimumSize: (w, h) => {
      chamadas.push(["setMinimumSize", w, h]);
      minSize = [w, h];
    },
    getMinimumSize: () => [...minSize],
    setAlwaysOnTop: (flag, level = null) => {
      chamadas.push(["setAlwaysOnTop", flag, level]);
      alwaysOnTop = Boolean(flag);
      alwaysOnTopLevel = level;
    },
    isAlwaysOnTop: () => alwaysOnTop,
    getAlwaysOnTopLevel: () => alwaysOnTopLevel,
    getBounds: () => ({ ...bounds }),
    setBounds: (novo, animate) => {
      chamadas.push(["setBounds", { ...novo }, animate]);
      if (ignoreFirstSetBoundsAfterUnmaximize && unmaximizeChamado) {
        // Simula o DWM do Windows revertendo o primeiro setBounds síncrono logo após unmaximize().
        ignoreFirstSetBoundsAfterUnmaximize = false;
        return;
      }
      bounds = {
        x: Math.round(novo.x),
        y: Math.round(novo.y),
        width: Math.round(novo.width),
        height: Math.round(novo.height),
      };
    },
    setMenuBarVisibility: () => {},
    isMenuBarVisible: () => false,
    show: () => {},
    loadURL: () => {},
    once: () => {},
    on: (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
  };
  return win;
}

const estadoMock = {
  userDataDir: "",
  displays: [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }],
  handlers: new Map(),
  appListeners: new Map(),
  janelasCriadas: [],
  janelasAtivas: [],
  janelaParaWebContents: new WeakMap(),
  whenReadyResolve: null,
};

let hookDeregister = null;
let rootTempDir = "";

before(async () => {
  rootTempDir = await mkdtemp(join(tmpdir(), "roquetify-mini-test-"));
  estadoMock.userDataDir = join(rootTempDir, "boot");

  globalThis.__ROQUETIFY_TEST_MOCK__ = estadoMock;

  hookDeregister = registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier === "electron") {
        return { url: "mock:electron", shortCircuit: true };
      }
      if (specifier === "../server.mjs" && context.parentURL?.endsWith("/electron/main.mjs")) {
        return { url: "mock:roquetify-server", shortCircuit: true };
      }
      return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
      if (url === "mock:electron") {
        return {
          format: "module",
          shortCircuit: true,
          source: `
            const st = globalThis.__ROQUETIFY_TEST_MOCK__;
            const whenReadyPromise = new Promise((resolve) => { st.whenReadyResolve = resolve; });
            export const app = {
              commandLine: { appendSwitch() {} },
              getPath: (nome) => (nome === "userData" ? st.userDataDir : st.userDataDir),
              requestSingleInstanceLock: () => true,
              quit: () => {},
              on: (ev, fn) => {
                if (!st.appListeners.has(ev)) st.appListeners.set(ev, []);
                st.appListeners.get(ev).push(fn);
              },
              whenReady: () => whenReadyPromise,
            };
            export class BrowserWindow {
              constructor(opts) {
                const win = st.criarMockWindow(opts);
                st.janelasCriadas.push(win);
                st.janelasAtivas.push(win);
                st.janelaParaWebContents.set(win.webContents, win);
                return win;
              }
              static fromWebContents(wc) {
                return st.janelaParaWebContents.get(wc) ?? null;
              }
              static getAllWindows() {
                return st.janelasAtivas.filter((w) => !w.isDestroyed());
              }
            }
            export const Menu = {
              setApplicationMenu() {},
              getApplicationMenu: () => null,
            };
            export const ipcMain = {
              handle: (canal, fn) => { st.handlers.set(canal, fn); },
            };
            export const powerSaveBlocker = {
              start: () => 1,
              isStarted: () => false,
              stop: () => {},
            };
            export const screen = {
              getAllDisplays: () => st.displays,
              getPrimaryDisplay: () => st.displays[0],
              getDisplayMatching: (rect) => {
                const cx = rect.x + rect.width / 2;
                const cy = rect.y + rect.height / 2;
                const hit = st.displays.find((d) => {
                  const wa = d.workArea;
                  return cx >= wa.x && cx <= wa.x + wa.width && cy >= wa.y && cy <= wa.y + wa.height;
                });
                return hit ?? st.displays[0];
              },
            };
            export const shell = {
              openPath: async () => "",
              openExternal: () => {},
            };
          `,
        };
      }
      if (url === "mock:roquetify-server") {
        return {
          format: "module",
          shortCircuit: true,
          source: `
            export async function startRoquetifyServer() {
              return { origin: "${ORIGIN}", server: { close() {} } };
            }
          `,
        };
      }
      return nextLoad(url, context);
    },
  });

  estadoMock.criarMockWindow = criarMockWindow;
  await import(pathToFileURL(MAIN_PATH).href);
  estadoMock.whenReadyResolve();
  // Aguarda o boot inicial (whenReady -> createWindow).
  for (let i = 0; i < 40 && estadoMock.janelasCriadas.length === 0; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(estadoMock.handlers.has("roquetify:set-mini-player"), "handler set-mini-player registrado");
});

after(async () => {
  for (const w of estadoMock.janelasAtivas) {
    if (!w.isDestroyed()) w.destroy();
  }
  hookDeregister?.deregister();
  delete globalThis.__ROQUETIFY_TEST_MOCK__;
  if (rootTempDir) await rm(rootTempDir, { recursive: true, force: true });
});

async function novoUserData() {
  const dir = await mkdtemp(join(rootTempDir, "case-"));
  estadoMock.userDataDir = dir;
  return dir;
}

function eventoApp(win) {
  estadoMock.janelaParaWebContents.set(win.webContents, win);
  return {
    sender: win.webContents,
    senderFrame: { url: `${ORIGIN}/#/home` },
  };
}

async function dispararCreateWindow() {
  for (const w of estadoMock.janelasAtivas) {
    if (!w.isDestroyed()) w.destroy();
  }
  estadoMock.janelasAtivas.length = 0;
  const antes = estadoMock.janelasCriadas.length;
  for (const fn of estadoMock.appListeners.get("activate") ?? []) fn();
  for (let i = 0; i < 40 && estadoMock.janelasCriadas.length === antes; i += 1) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(estadoMock.janelasCriadas.length > antes, "createWindow deve criar uma BrowserWindow");
  return estadoMock.janelasCriadas.at(-1);
}

test("cold-start em miniplayer abre com 440x268 e mínimo 360x244 na posição salva visível", async () => {
  const dir = await novoUserData();
  estadoMock.displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
  await writeFile(
    join(dir, "janela.json"),
    JSON.stringify({
      emMiniPlayer: true,
      estavaEmMini: true,
      estavaMaximizada: true,
      normalBounds: { x: 200, y: 120, width: 1200, height: 780 },
      miniBounds: { x: 1320, y: 690, width: 440, height: 268 },
    }),
    "utf8"
  );

  const win = await dispararCreateWindow();
  assert.equal(win.opcoesCriacao.width, 440);
  assert.equal(win.opcoesCriacao.height, 268);
  assert.equal(win.opcoesCriacao.minWidth, 360);
  assert.equal(win.opcoesCriacao.minHeight, 244);
  assert.equal(win.opcoesCriacao.alwaysOnTop, true);
  assert.equal(win.opcoesCriacao.x, 1320);
  assert.equal(win.opcoesCriacao.y, 690);

  // Reentrada do app.js (requestAnimationFrame -> setMiniPlayer(true)) não deve apagar estavaMaximizada nem normalBounds.
  const handler = estadoMock.handlers.get("roquetify:set-mini-player");
  const resp = await handler(eventoApp(win), true);
  assert.equal(resp.ok, true);
  assert.equal(resp.emMiniPlayer, true);

  const salvo = JSON.parse(await readFile(join(dir, "janela.json"), "utf8"));
  assert.equal(salvo.estavaMaximizada, true);
  assert.deepEqual(salvo.normalBounds, { x: 200, y: 120, width: 1200, height: 780 });
  win.destroy();
});

test("cold-start em miniplayer com miniBounds fora da tela cai para o canto inferior direito da workArea", async () => {
  const dir = await novoUserData();
  estadoMock.displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
  await writeFile(
    join(dir, "janela.json"),
    JSON.stringify({
      emMiniPlayer: true,
      estavaEmMini: true,
      miniBounds: { x: 3400, y: 500, width: 440, height: 268 },
    }),
    "utf8"
  );

  const win = await dispararCreateWindow();
  assert.equal(win.opcoesCriacao.width, 440);
  assert.equal(win.opcoesCriacao.height, 268);
  assert.equal(win.opcoesCriacao.x, 1920 - 440 - 24);
  assert.equal(win.opcoesCriacao.y, 1040 - 268 - 24);
  win.destroy();
});

test("entrar no miniplayer a partir de janela maximizada salva estavaMaximizada, usa fallback limpo e sobrevive à corrida DWM", async () => {
  const dir = await novoUserData();
  estadoMock.displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];

  const win = criarMockWindow({
    x: -8,
    y: -8,
    width: 1936,
    height: 1056,
    maximized: true,
    simularDwmLento: true,
  });

  const handler = estadoMock.handlers.get("roquetify:set-mini-player");
  const respEntrar = await handler(eventoApp(win), true);

  assert.equal(respEntrar.ok, true);
  assert.equal(respEntrar.emMiniPlayer, true);
  assert.deepEqual(respEntrar.bounds, {
    x: 1920 - 440 - 24,
    y: 1040 - 268 - 24,
    width: 440,
    height: 268,
  });

  // Verifica ordem crítica: isMaximized antes de unmaximize, resizable + minSize + alwaysOnTop floating + setBounds(..., false).
  const idxIsMax = win.chamadas.findIndex((c) => c[0] === "isMaximized");
  const idxUnmax = win.chamadas.findIndex((c) => c[0] === "unmaximize");
  const idxResizable = win.chamadas.findIndex((c) => c[0] === "setResizable" && c[1] === true);
  const idxMinMini = win.chamadas.findIndex((c) => c[0] === "setMinimumSize" && c[1] === 360 && c[2] === 244);
  const idxTop = win.chamadas.findIndex((c) => c[0] === "setAlwaysOnTop" && c[1] === true && c[2] === "floating");
  const idxBounds = win.chamadas.findIndex((c) => c[0] === "setBounds" && c[2] === false);
  assert.ok(idxIsMax >= 0 && idxUnmax > idxIsMax);
  assert.ok(idxResizable > idxUnmax);
  assert.ok(idxMinMini > idxUnmax);
  assert.ok(idxTop >= 0);
  assert.ok(idxBounds > idxMinMini);

  // Como simulamos o DWM ignorando o primeiro setBounds, ainda está 1936x1056 imediatamente...
  assert.equal(win.getBounds().width, 1936);

  // ...mas após a guarda de 60ms, o miniplayer deve pousar exatamente em 440x268!
  await new Promise((r) => setTimeout(r, 95));
  assert.deepEqual(win.getBounds(), {
    x: 1920 - 440 - 24,
    y: 1040 - 268 - 24,
    width: 440,
    height: 268,
  });

  // Verifica persistência em janela.json: nunca grava 1936x1056 como normalBounds!
  const salvoEntrar = JSON.parse(await readFile(join(dir, "janela.json"), "utf8"));
  assert.equal(salvoEntrar.emMiniPlayer, true);
  assert.equal(salvoEntrar.estavaEmMini, true);
  assert.equal(salvoEntrar.estavaMaximizada, true);
  assert.deepEqual(salvoEntrar.normalBounds, { x: 320, y: 110, width: 1280, height: 820 });

  // Move o miniplayer e sai do modo miniplayer -> deve restaurar normalBounds e chamar maximize().
  win.setBounds({ x: 1100, y: 500, width: 440, height: 268 }, false);
  const respSair = await handler(eventoApp(win), false);
  assert.equal(respSair.ok, true);
  assert.equal(respSair.emMiniPlayer, false);
  assert.equal(win.isAlwaysOnTop(), false);
  assert.deepEqual(win.getMinimumSize(), [980, 680]);
  assert.deepEqual(win.getBounds(), { x: 320, y: 110, width: 1280, height: 820 });
  assert.equal(win.isMaximized(), true);

  const salvoSair = JSON.parse(await readFile(join(dir, "janela.json"), "utf8"));
  assert.equal(salvoSair.emMiniPlayer, false);
  assert.equal(salvoSair.estavaEmMini, false);
  assert.equal(salvoSair.estavaMaximizada, false);
  assert.deepEqual(salvoSair.miniBounds, { x: 1100, y: 500, width: 440, height: 268 });
  assert.deepEqual(salvoSair.normalBounds, { x: 320, y: 110, width: 1280, height: 820 });
  win.destroy();
});

test("entrar a partir de fullscreen preserva anterior.normalBounds válido e sair não maximiza", async () => {
  const dir = await novoUserData();
  estadoMock.displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
  await writeFile(
    join(dir, "janela.json"),
    JSON.stringify({
      emMiniPlayer: false,
      estavaEmMini: false,
      estavaMaximizada: false,
      normalBounds: { x: 160, y: 90, width: 1180, height: 740 },
    }),
    "utf8"
  );

  const win = criarMockWindow({
    x: 0,
    y: 0,
    width: 1920,
    height: 1080,
    maximized: false,
    fullScreen: true,
  });

  const handler = estadoMock.handlers.get("roquetify:set-mini-player");
  await handler(eventoApp(win), true);

  assert.equal(win.isFullScreen(), false);
  assert.ok(win.chamadas.some((c) => c[0] === "setFullScreen" && c[1] === false));
  const salvo = JSON.parse(await readFile(join(dir, "janela.json"), "utf8"));
  assert.equal(salvo.estavaMaximizada, false);
  assert.deepEqual(salvo.normalBounds, { x: 160, y: 90, width: 1180, height: 740 });

  await handler(eventoApp(win), false);
  assert.equal(win.isMaximized(), false);
  assert.deepEqual(win.getBounds(), { x: 160, y: 90, width: 1180, height: 740 });
  win.destroy();
});

test("sair rapidamente antes de 60ms cancela o timer DWM e não encolhe a janela restaurada", async () => {
  await novoUserData();
  estadoMock.displays = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];

  const win = criarMockWindow({
    x: 150,
    y: 80,
    width: 1120,
    height: 740,
    maximized: false,
    simularDwmLento: true,
  });

  const handler = estadoMock.handlers.get("roquetify:set-mini-player");
  await handler(eventoApp(win), true);
  await new Promise((r) => setTimeout(r, 10));
  await handler(eventoApp(win), false);

  // Aguarda além dos 60ms do timer DWM: a janela tem que continuar em 1120x740.
  await new Promise((r) => setTimeout(r, 90));
  assert.deepEqual(win.getBounds(), { x: 150, y: 80, width: 1120, height: 740 });
  win.destroy();
});

test("descarta normalBounds legado >= 96% da workArea ao entrar maximizado e respeita monitor secundário visível", async () => {
  const dir = await novoUserData();
  estadoMock.displays = [
    { workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
    { workArea: { x: 1920, y: 0, width: 1920, height: 1040 } },
  ];
  await writeFile(
    join(dir, "janela.json"),
    JSON.stringify({
      x: -8,
      y: -8,
      width: 1936,
      height: 1056,
      estavaEmMini: false,
      miniBounds: { x: 3200, y: 620, width: 440, height: 268 },
    }),
    "utf8"
  );

  const win = criarMockWindow({
    x: -8,
    y: -8,
    width: 1936,
    height: 1056,
    maximized: true,
  });

  const handler = estadoMock.handlers.get("roquetify:set-mini-player");
  const resp = await handler(eventoApp(win), true);
  assert.equal(resp.ok, true);
  // Monitor secundário está conectado -> mantém posição salva no monitor 2.
  assert.deepEqual(resp.bounds, { x: 3200, y: 620, width: 440, height: 268 });

  const salvo = JSON.parse(await readFile(join(dir, "janela.json"), "utf8"));
  // Rejeitou 1936x1056 (>= 96% da workArea) e usou fallback centralizado 1280x820.
  assert.deepEqual(salvo.normalBounds, { x: 320, y: 110, width: 1280, height: 820 });
  assert.equal(salvo.estavaMaximizada, true);
  win.destroy();
});
