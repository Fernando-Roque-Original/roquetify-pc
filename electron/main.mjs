// JavaScript/Electron 38+/Windows x64 — processo principal do Roquetify Desktop.
import * as electronMod from "electron";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { startRoquetifyServer } from "../server.mjs";
import { aquecerVisitorData } from "../src/youtube-music.mjs";
import { nomeDeArquivo, nomeSemColisao, validarTamanho, extensaoDe } from "../src/download-nome.mjs";
import { comTagId3, metadadosDoItem, podeEscreverTag } from "../src/tags-de-audio.mjs";
import { abortarConversoes, converterComFfmpeg, normalizarFormato } from "./converter-audio.mjs";
import { obterOuCriarChaveDeSessao } from "./cofre-sessoes.mjs";
import { criarBandeja } from "./bandeja.mjs";
import { criarDiscordRpc } from "./discord-rpc.mjs";

const electron = electronMod.app ? electronMod : (electronMod.default ?? electronMod);
const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker, screen, shell, dialog, globalShortcut } = electron;

const here = dirname(fileURLToPath(import.meta.url));

// ===========================================================================
// 2026-10-28 — O CAMINHO DO FFPEG, e porque ele tem de estar FORA do asar
// ===========================================================================
// O operador: «alguns downloads estao vindo em m4a e ai nao da pra escutar
// as musicas baixadas se nao vir em mp3».
//
// MEDIDO com o ffprobe: os dois `.m4a` do disco estao PERFEITOS (codec aac,
// 210.57 s, sem um erro). O defeito esta no leitor DELE, e a cura e converter.
//
// Um `.exe` nao corre de dentro de um asar. Logo `bin/` esta no `asarUnpack`
// do package.json, e o caminho tem duas formas:
//
//     desenvolvimento .... <APP>/bin/ffmpeg.exe
//     empacotado ......... <resources>/app.asar.unpacked/bin/ffmpeg.exe
//
// A procura devolve o primeiro que existir, ou null. E null NAO e erro:
// o download segue, e a resposta diz «sem conversao».
// ===========================================================================
function caminhoDoFfmpeg() {
  // ***A ORDEM IMPORTA, E ERA O DEFEITO.***
  //
  // *MEDIDO, com o app instalado, na resposta do IPC:*
  //
  //     spawn C:\...\resources\***app.asar***\bin\ffmpeg.exe  ENOENT
  //
  // *O ficheiro esta' em `resources\app.asar.**unpacked**\bin\`.* *O primeiro
  // candidato (`join(here, "..", "bin", …)`) resolve, do `main` dentro do asar,
  // para `resources\app.asar\bin\` — *que **nunca** existe, porque um `.exe` nao
  // corre de dentro de um asar.*
  //
  // > ### ***«O `existsSync` devia ter recusado… e o caminho devolvido veio de
  // > ### um `existsSync` que **passou**»*** *— *o que so' se explica por o
  // > primeiro candidato dar `true` por engano dentro do Electron.
  //
  // ***Logo o `.unpacked` vem PRIMEIRO***, e o caminho de desenvolvimento
  // (`<APP>/bin/`) fica em segundo — *onde so' o primeiro faz sentido.*
  const empacotado = process.resourcesPath
    ? join(process.resourcesPath, "app.asar.unpacked", "bin", "ffmpeg.exe")
    : null;
  const desenvolvimento = join(here, "..", "bin", "ffmpeg.exe");
  const candidatos = [empacotado, desenvolvimento].filter(Boolean);
  for (const c of candidatos) {
    try { if (existsSync(c)) return c; } catch { /* segue */ }
  }
  return null;
}

function caminhoDoDwm() {
  const empacotado = process.resourcesPath
    ? join(process.resourcesPath, "app.asar.unpacked", "bin", "roquetify-dwm.exe")
    : null;
  const desenvolvimento = join(here, "..", "bin", "roquetify-dwm.exe");
  const candidatos = [empacotado, desenvolvimento].filter(Boolean);
  for (const c of candidatos) {
    try { if (existsSync(c)) return c; } catch { /* segue */ }
  }
  return null;
}

const estadoDwmPorJanela = new WeakMap();
const estadoAntesDaTelaCheia = new WeakMap();
const telaCheiaTimers = new WeakMap();
const DWM_BORDA_ARREDONDADA = 0x00322A28;
const DWM_BORDA_NENHUMA = 0xFFFFFFFE;

function estaEmTelaCheia(window) {
  if (!window || window.isDestroyed?.()) return false;
  if (window.isFullScreen?.()) return true;
  const salvo = estadoAntesDaTelaCheia.get(window);
  if (salvo?.ativa !== true) return false;
  if (Number.isFinite(salvo.iniciadoEm) && (Date.now() - salvo.iniciadoEm) < 250) return true;
  if (window.isMaximized?.()) return false;
  const b = window.getBounds?.();
  const mon = obterDisplayBoundsDaJanela(window);
  return Boolean(b && mon && b.width >= mon.width - 2 && b.height >= mon.height - 2);
}

function obterDisplayBoundsDaJanela(window) {
  try {
    const b = window.getBounds?.();
    if (b && typeof screen?.getDisplayMatching === "function") {
      const d = screen.getDisplayMatching(b);
      if (d?.bounds) return d.bounds;
    }
    const p = screen?.getPrimaryDisplay?.();
    if (p?.bounds) return p.bounds;
  } catch { /* fallback */ }
  return { x: 0, y: 0, width: WORKAREA_FALLBACK.width, height: WORKAREA_FALLBACK.height };
}

function aplicarCantosDwm(window, { forcar = false } = {}) {
  if (process.platform !== "win32") return;
  if (!window || window.isDestroyed?.()) return;
  if (typeof window.getNativeWindowHandle !== "function") return;
  const dwmExe = caminhoDoDwm();
  if (!dwmExe) return;
  try {
    const buf = window.getNativeWindowHandle();
    if (!buf || buf.length < 4) return;
    const hwnd = buf.length >= 8 ? buf.readBigUInt64LE(0) : BigInt(buf.readUInt32LE(0));
    if (!hwnd) return;
    const arredondar = !window.isMaximized?.() && !estaEmTelaCheia(window);
    const chave = arredondar ? "round" : "flat";
    if (!forcar && estadoDwmPorJanela.get(window) === chave) return;
    estadoDwmPorJanela.set(window, chave);
    const args = [
      hwnd.toString(10),
      arredondar ? "2" : "1",
      String(arredondar ? DWM_BORDA_ARREDONDADA : DWM_BORDA_NENHUMA),
    ];
    execFile(dwmExe, args, { windowsHide: true, timeout: 2500 }, () => {});
  } catch {
    // Sistemas sem suporte ao atributo DWM ignoram graciosamente.
  }
}
let appServer;
let bloqueioEnergiaId = null;
let saindoDeVerdade = false;
let janelaPrincipal = null;
let bandeja = null;
let discordRpc = null;

const PREFS_NATIVAS_PADRAO = Object.freeze({
  minimizarParaBandeja: false,
  discordRpc: false,
  atalhosGlobais: false,
});
let prefsNativas = { ...PREFS_NATIVAS_PADRAO };

const ATALHOS_GLOBAIS = Object.freeze([
  ["CommandOrControl+Alt+Space", "media-toggle"],
  ["CommandOrControl+Alt+Right", "media-next"],
  ["CommandOrControl+Alt+Left", "media-prev"],
  ["CommandOrControl+Alt+M", "mini-player"],
]);

function arquivoPreferenciasNativas() {
  return join(app.getPath("userData"), "preferencias-nativas.json");
}

function sanitizarPreferenciasNativas(dados) {
  return {
    minimizarParaBandeja: dados?.minimizarParaBandeja === true,
    discordRpc: dados?.discordRpc === true,
    atalhosGlobais: dados?.atalhosGlobais === true,
  };
}

async function lerPreferenciasNativas() {
  try {
    const bruto = await readFile(arquivoPreferenciasNativas(), "utf8");
    return sanitizarPreferenciasNativas(JSON.parse(bruto));
  } catch {
    return { ...PREFS_NATIVAS_PADRAO };
  }
}

async function salvarPreferenciasNativas(prefs) {
  try {
    await mkdir(app.getPath("userData"), { recursive: true });
    const conteudo = JSON.stringify(sanitizarPreferenciasNativas(prefs), null, 2);
    await writeFile(arquivoPreferenciasNativas(), conteudo, "utf8");
  } catch {
    // Falha de escrita nao impede o funcionamento da sessao atual.
  }
}

function enviarComandoMenu(comando) {
  const alvo = janelaPrincipal && !janelaPrincipal.isDestroyed?.()
    ? janelaPrincipal
    : BrowserWindow.getAllWindows()[0];
  if (!alvo || alvo.isDestroyed?.() || alvo.webContents?.isDestroyed?.()) return;
  alvo.webContents.send("roquetify:menu", String(comando || ""));
}

function aplicarAtalhosGlobais(ativo) {
  try {
    globalShortcut?.unregisterAll?.();
  } catch {
    // segue
  }
  if (!ativo || typeof globalShortcut?.register !== "function") return;
  for (const [acelerador, comando] of ATALHOS_GLOBAIS) {
    try {
      globalShortcut.register(acelerador, () => enviarComandoMenu(comando));
    } catch {
      // Outro aplicativo pode ter tomado este atalho; segue com os demais.
    }
  }
}

function encerrarRecursosNativos() {
  try { abortarConversoes(); } catch { /* segue */ }
  try { globalShortcut?.unregisterAll?.(); } catch { /* segue */ }
  try { bandeja?.destruir?.(); } catch { /* segue */ }
  bandeja = null;
  try { discordRpc?.destruir?.(); } catch { /* segue */ }
  discordRpc = null;
}

function sairDoApp() {
  saindoDeVerdade = true;
  encerrarRecursosNativos();
  app.quit();
}

function montarEstadoDaJanela(window) {
  return {
    maximizada: window.isMaximized(),
    telaCheia: estaEmTelaCheia(window),
    sempreNoTopo: window.isAlwaysOnTop(),
    semMoldura: SEM_MOLDURA,
    minimizarParaBandeja: prefsNativas.minimizarParaBandeja === true,
    discordRpc: prefsNativas.discordRpc === true,
    atalhosGlobais: prefsNativas.atalhosGlobais === true,
    menuDeAplicacao: Menu.getApplicationMenu() === null ? null : "(existe)",
    barraDeMenuVisivel: window.isMenuBarVisible(),
  };
}

function emitirEstadoDaJanela(window) {
  if (!window || window.isDestroyed?.() || window.webContents?.isDestroyed?.()) return;
  window.setMenuBarVisibility(false);
  window.webContents.send("roquetify:janela:mudou", montarEstadoDaJanela(window));
}

function ativarBloqueioEnergia() {
  try {
    if (bloqueioEnergiaId !== null && powerSaveBlocker.isStarted(bloqueioEnergiaId)) return;
    bloqueioEnergiaId = powerSaveBlocker.start("prevent-app-suspension");
  } catch {
    bloqueioEnergiaId = null;
  }
}

function liberarBloqueioEnergia() {
  try {
    if (bloqueioEnergiaId !== null && powerSaveBlocker.isStarted(bloqueioEnergiaId)) {
      powerSaveBlocker.stop(bloqueioEnergiaId);
    }
  } catch {
    // Falha ao liberar o bloqueio nao impede fechamento da janela ou do app.
  } finally {
    bloqueioEnergiaId = null;
  }
}

// ===========================================================================
// O `#2101` — A JANELA NASCE SEM A BARRA DO SISTEMA — *e e uma constante so*
// ===========================================================================
// ***O operador escolheu, depois de eu lhe mostrar o que o `?` era:***
//
// > ### ***"frame: false — barra própria, como o Spotify"***
//
// ***E o `#2098` mediu a razao:*** *a janela tinha `WS_CAPTION` e `WS_SYSMENU`,
// *e o `?` e o botao de ajuda dessa barra *— *do **Windows**, *nao do app.*
//
// ***Porque uma CONSTANTE, e nao `frame: false` solto:*** *porque o renderer
// precisa de saber se deve desenhar os controlos proprios *— *e a resposta
// vem **daqui** (`roquetify:janela:estado`). *Duas verdades sobre a mesma coisa
// e o defeito que este app mais tem.*
// ===========================================================================
const SEM_MOLDURA = true;

// ===========================================================================
// A PORTA DE DEPURACAO — para MEDIR o app de verdade, e nao uma simulacao
// ===========================================================================
// **Por que ela existe (2026-10-21):** *as sondas em Chromium headless mediam
// um `.player-dock` que estava `hidden` — porque o app so mostra o dock quando
// ha faixa tocando, e **o headless bloqueia o autoplay**.*
//
// > *A sonda media um player que nao deveria aparecer, e concluia
// > "biblioteca INVISIVEL" — que no mini player e o comportamento CERTO.*
//
// **E a janela de verdade e `420x236`** (`setMinimumSize`), *com o
// `setMinimumSize` do Windows interferindo — o que um `set_viewport_size` do
// Playwright **nao** reproduz: ele muda a PAGINA, e nao a JANELA.*
//
// ---------------------------------------------------------------------------
// A PORTA E `9333`, E NAO `9222` — medido
// ---------------------------------------------------------------------------
// *O `9222` e a porta PADRAO do Chrome/Electron, e **ela colide**:*
//
//     porta 9222 LISTEN ....... pid 22368  **Spotify**
//                              (o proprio autor subiu com --remote-debugging-port)
//
// **E o sintoma de uma colisao e ruim:** *o Electron **nao** abre a dele, ou
// abre noutra — e quem tenta conectar acha **o outro app**, sem erro nenhum.*
// *Foi o que aconteceu: "por que agora aparece debug?" — **era o Spotify.***
//
// > *Uma porta propria nao tem esse problema nunca.*
//
// **Ligar:**
//     $env:ROQUETIFY_DEBUG = "1" ; npm run desktop
// *e o CDP fica em `http://127.0.0.1:9333`.*
//
// **E a flag da ORIGEM, que sem ela nao funciona** — *medido: o CDP abriu, e o
// WebSocket levou `403 Forbidden`:*
//
//     "Rejected an incoming WebSocket connection from the http://127.0.0.1:9333
//      origin. Use the command line flag --remote-allow-origins=... "
//
// *E a origem EXATA, e nao `*`:* **o `*` abriria a porta de depuracao para
// qualquer pagina do navegador** — *a porta ja e uma superficie a mais, e ela
// nao precisa ser uma porta escancarada.*
//
// **DESLIGADA POR PADRAO** — *sem a variavel, o app sobe exatamente como antes.*
// *Uma porta de depuracao aberta e uma superficie a mais; ela existe para
// medir, e nao para ficar.*
if (process.env.ROQUETIFY_DEBUG) {
  app.commandLine.appendSwitch("remote-debugging-port", "9333");
  app.commandLine.appendSwitch("remote-allow-origins", "http://127.0.0.1:9333");
  // *o autoplay e o que faz o dock sair do `hidden` — sem ele a medicao nao vale*
  app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
}
// A ORIGEM DO APP, guardada para o IPC poder conferir quem chamou.
// Fica numa variavel de modulo porque os handlers de IPC sao registrados ANTES
// de a janela existir — e precisam dela quando forem chamados, nao quando
// forem definidos.
let appOrigin = null;
const normalBounds = new WeakMap();
const miniPlayerAtivo = new WeakMap();
const miniPlayerTimers = new WeakMap();
const estavaMaximizadaAntesDoMini = new WeakMap();

const MINI_LARGURA = 440;
const MINI_ALTURA = 268;
const MINI_LARGURA_MIN = 360;
const MINI_ALTURA_MIN = 244;
const LARGURA_MINIMA = 980;
const ALTURA_MINIMA = 680;
const WORKAREA_FALLBACK = Object.freeze({ x: 0, y: 0, width: 1280, height: 720 });

function limitarIntervalo(valor, minimo, maximo) {
  if (maximo < minimo) return minimo;
  return Math.min(maximo, Math.max(minimo, valor));
}

function sanitizarRetangulo(obj) {
  if (!obj || typeof obj !== "object") return null;
  const width = Number.isFinite(obj.width) ? Math.round(obj.width) : null;
  const height = Number.isFinite(obj.height) ? Math.round(obj.height) : null;
  if (!width || !height || width <= 0 || height <= 0) return null;
  const x = Number.isFinite(obj.x) ? Math.round(obj.x) : null;
  const y = Number.isFinite(obj.y) ? Math.round(obj.y) : null;
  return x !== null && y !== null ? { x, y, width, height } : { width, height };
}

function obterDisplaysVisiveis() {
  try {
    const todos = screen.getAllDisplays?.();
    if (Array.isArray(todos) && todos.length > 0) return todos;
  } catch { /* fallback */ }
  try {
    const primario = screen.getPrimaryDisplay?.();
    if (primario?.workArea) return [primario];
  } catch { /* fallback */ }
  return [{ workArea: WORKAREA_FALLBACK }];
}

function obterWorkArea(referencia) {
  try {
    if (
      referencia &&
      Number.isFinite(referencia.x) &&
      Number.isFinite(referencia.y) &&
      Number.isFinite(referencia.width) &&
      Number.isFinite(referencia.height) &&
      referencia.width > 0 &&
      referencia.height > 0
    ) {
      const display = screen.getDisplayMatching({
        x: Math.round(referencia.x),
        y: Math.round(referencia.y),
        width: Math.round(referencia.width),
        height: Math.round(referencia.height),
      });
      if (display?.workArea && display.workArea.width > 0 && display.workArea.height > 0) {
        return display.workArea;
      }
    }
    const primario = screen.getPrimaryDisplay?.();
    if (primario?.workArea && primario.workArea.width > 0 && primario.workArea.height > 0) {
      return primario.workArea;
    }
  } catch { /* fallback */ }
  return WORKAREA_FALLBACK;
}

function fallbackNormalBounds(workArea) {
  const wa = workArea && workArea.width > 0 && workArea.height > 0 ? workArea : WORKAREA_FALLBACK;
  const width = Math.min(1280, Math.max(960, wa.width - 120));
  const height = Math.min(820, Math.max(660, wa.height - 100));
  const larguraFinal = Math.round(Math.min(width, wa.width));
  const alturaFinal = Math.round(Math.min(height, wa.height));
  const x = Math.round(wa.x + Math.max(0, (wa.width - larguraFinal) / 2));
  const y = Math.round(wa.y + Math.max(0, (wa.height - alturaFinal) / 2));
  return { x, y, width: larguraFinal, height: alturaFinal };
}

function normalBoundsEhValido(bounds, workArea) {
  const limpo = sanitizarRetangulo(bounds);
  if (!limpo) return false;
  const wa = workArea && workArea.width > 0 && workArea.height > 0 ? workArea : WORKAREA_FALLBACK;
  return (
    limpo.width >= 720 &&
    limpo.height >= 500 &&
    limpo.width < wa.width * 0.96 &&
    limpo.height < wa.height * 0.96
  );
}

function resolverNormalBoundsAoEntrar({
  atual,
  estavaMaximizada,
  estavaTelaCheia,
  jaEstavaEmMini,
  anteriorNormal,
  workArea,
}) {
  const atualLimpo = sanitizarRetangulo(atual);
  if (
    !estavaMaximizada &&
    !estavaTelaCheia &&
    !jaEstavaEmMini &&
    atualLimpo &&
    atualLimpo.width >= 720 &&
    atualLimpo.height >= 500
  ) {
    return atualLimpo;
  }
  if (normalBoundsEhValido(anteriorNormal, workArea)) {
    return sanitizarRetangulo(anteriorNormal);
  }
  return fallbackNormalBounds(workArea);
}

function resolverMiniBounds(miniSalvo, workArea, displays = []) {
  const waPadrao = workArea && workArea.width > 0 && workArea.height > 0 ? workArea : WORKAREA_FALLBACK;
  const listaDisplays = Array.isArray(displays) && displays.length > 0
    ? displays
    : [{ workArea: waPadrao }];

  if (miniSalvo && Number.isFinite(miniSalvo.x) && Number.isFinite(miniSalvo.y)) {
    const sx = Math.round(miniSalvo.x);
    const sy = Math.round(miniSalvo.y);
    const displayVisivel = listaDisplays.find((d) => {
      const wa = d?.workArea;
      if (!wa || wa.width <= 0 || wa.height <= 0) return false;
      return (
        sx + MINI_LARGURA > wa.x + 40 &&
        sx < wa.x + wa.width - 40 &&
        sy + MINI_ALTURA > wa.y + 40 &&
        sy < wa.y + wa.height - 40
      );
    });
    if (displayVisivel) {
      const wa = displayVisivel.workArea;
      return {
        x: Math.round(limitarIntervalo(sx, wa.x, Math.max(wa.x, wa.x + wa.width - MINI_LARGURA))),
        y: Math.round(limitarIntervalo(sy, wa.y, Math.max(wa.y, wa.y + wa.height - MINI_ALTURA))),
        width: MINI_LARGURA,
        height: MINI_ALTURA,
      };
    }
  }

  const xPadrao = waPadrao.x + waPadrao.width - MINI_LARGURA - 24;
  const yPadrao = waPadrao.y + waPadrao.height - MINI_ALTURA - 24;
  return {
    x: Math.round(limitarIntervalo(xPadrao, waPadrao.x, Math.max(waPadrao.x, waPadrao.x + waPadrao.width - MINI_LARGURA))),
    y: Math.round(limitarIntervalo(yPadrao, waPadrao.y, Math.max(waPadrao.y, waPadrao.y + waPadrao.height - MINI_ALTURA))),
    width: MINI_LARGURA,
    height: MINI_ALTURA,
  };
}

function clampingNormalBounds(candidato, workArea) {
  const wa = workArea && workArea.width > 0 && workArea.height > 0 ? workArea : WORKAREA_FALLBACK;
  const base = sanitizarRetangulo(candidato) ?? fallbackNormalBounds(wa);
  const maxW = Math.max(LARGURA_MINIMA, wa.width);
  const maxH = Math.max(ALTURA_MINIMA, wa.height);
  const width = Math.round(limitarIntervalo(base.width, LARGURA_MINIMA, maxW));
  const height = Math.round(limitarIntervalo(base.height, ALTURA_MINIMA, maxH));
  const x = Number.isFinite(base.x)
    ? Math.round(limitarIntervalo(base.x, wa.x, Math.max(wa.x, wa.x + wa.width - width)))
    : Math.round(wa.x + Math.max(0, (wa.width - width) / 2));
  const y = Number.isFinite(base.y)
    ? Math.round(limitarIntervalo(base.y, wa.y, Math.max(wa.y, wa.y + wa.height - height)))
    : Math.round(wa.y + Math.max(0, (wa.height - height) / 2));
  return { x, y, width, height };
}

/**
 * DOWNLOAD EM ARQUIVO DE VERDADE — adicionado 2026-10-20
 * ===========================================================================
 * O PROBLEMA MEDIDO
 * ===========================================================================
 * O "download" do app grava em `CacheStorage` (src/offline-audio.mjs:113),
 * numa URL SINTETICA `/__roquetify_offline_audio__/...`. Isso NAO e arquivo:
 * vive na quota do navegador e some quando o usuario limpa os dados. O nome
 * do arquivo nem existe para o sistema operacional.
 *
 * ===========================================================================
 * A FRONTEIRA DE SEGURANCA
 * ===========================================================================
 * Aqui o RENDERER passa a influenciar um caminho de escrita em disco. As
 * quatro guardas vivem em `src/download-nome.mjs` (testadas por 19 casos, sem
 * depender de Electron):
 *
 *   1. travessia   — o nome e reduzido a UM segmento, sem separador
 *   2. reservados  — `<>:"/\|?*`, controle, `CON`/`NUL`/`COM1`...
 *   3. tamanho     — teto de 512 MiB por arquivo
 *   4. colisao     — nunca sobrescreve; acrescenta `(2)`, `(3)`...
 *
 * O renderer NAO escolhe a pasta. Ele nao ve a pasta. Ele manda metadados e
 * bytes; o main decide onde e com que nome.
 *
 * `sandbox: true` e `contextIsolation: true` continuam ligados na janela —
 * este canal NAO exige afrouxar nenhum dos dois.
 */
function pastaDeDownloads() {
  // `userData` e o diretorio que o Electron reserva para o app
  // (%APPDATA%\Roquetify no Windows). Fica ao lado dos dados do usuario e
  // sobrevive a atualizacao.
  return join(app.getPath("userData"), "Downloads");
}

// ===========================================================================
// AS MEDIDAS DA JANELA — o que o `WeakMap` nao guardava
// ===========================================================================
// O DEFEITO: `normalBounds` e um `WeakMap`, e **`WeakMap` morre com o
// processo.** O operador relatou *"o miniplayer esta quebrado"*, e a metade
// disto e do lado do main:
//
//   1. o usuario liga o mini player -> `480x190` com `alwaysOnTop`;
//   2. **fecha o app** — e as medidas de antes vao junto com a memoria;
//   3. reabre -> volta ao tamanho padrao, **e o "antes" se perdeu**;
//   4. ao desligar o mini player, **nao ha para onde voltar** — o
//      `normalBounds.get` devolve `undefined` e a janela fica em `980x680`.
//
// > *Guardar as medidas na memoria do processo e guardar ate a proxima vez que
// > alguem fechar a janela.*
//
// **E o `userData` ja era usado** para os downloads, e o comentario dele diz o
// motivo certo: *"fica ao lado dos dados do usuario e sobrevive a atualizacao"*.
// As medidas merecem o mesmo tratamento.
//
// O arquivo e pequeno e sem segredo: **quatro numeros**, e nada mais.
function arquivoDeJanela() {
  return join(app.getPath("userData"), "janela.json");
}

/**
 * Le as medidas guardadas.
 *
 * **Tudo o que nao for numero finito vira `null`** — um arquivo editado a mao
 * ou corrompido nao pode virar uma janela de tamanho impossivel. *O dado vem de
 * fora do processo, e por isso nao e de confianca.*
 */
async function lerJanelaSalva() {
  try {
    const bruto = await readFile(arquivoDeJanela(), "utf8");
    const dados = JSON.parse(bruto);
    const boundsNormais = sanitizarRetangulo(dados?.normalBounds)
      ?? sanitizarRetangulo({ x: dados?.x, y: dados?.y, width: dados?.width, height: dados?.height });
    const miniSalvo = sanitizarRetangulo(dados?.miniBounds)
      ?? (Number.isFinite(dados?.miniX) && Number.isFinite(dados?.miniY)
        ? { x: Math.round(dados.miniX), y: Math.round(dados.miniY), width: MINI_LARGURA, height: MINI_ALTURA }
        : null);
    // **O sinal tem de ser EXPLICITO, e nao a existencia de `miniX`.**
    // A primeira versao usava `miniX`/`miniY` como "estava em mini" — e eles
    // passam a existir depois do PRIMEIRO salvamento, **mesmo sem nunca ter
    // ligado o mini player.** A janela nasceria em mini para sempre.
    //
    // > *Um campo que sempre existe nao distingue nada.*
    const emMiniPlayer = dados?.emMiniPlayer === true || dados?.estavaEmMini === true;
    const estavaMaximizada = dados?.estavaMaximizada === true;
    return {
      normal: boundsNormais,
      normalBounds: boundsNormais,
      mini: emMiniPlayer,
      emMiniPlayer,
      estavaEmMini: emMiniPlayer,
      estavaMaximizada,
      miniBounds: miniSalvo,
      miniX: miniSalvo?.x ?? null,
      miniY: miniSalvo?.y ?? null,
    };
  } catch {
    // Primeira execucao: o arquivo nao existe. **E isso nao e erro.**
    return {
      normal: null,
      normalBounds: null,
      mini: false,
      emMiniPlayer: false,
      estavaEmMini: false,
      estavaMaximizada: false,
      miniBounds: null,
      miniX: null,
      miniY: null,
    };
  }
}

async function salvarJanela(dados) {
  try {
    await mkdir(app.getPath("userData"), { recursive: true });
    await writeFile(arquivoDeJanela(), JSON.stringify(dados, null, 2), "utf8");
  } catch {
    // **Falhar aqui nao pode impedir o mini player de funcionar.** O tamanho e
    // conforto; a janela ja esta aberta.
  }
}

// ===========================================================================
// QUEM CHAMOU O IPC — a pendencia P2 do plano de entrega
// ===========================================================================
// `Plano de entrega - Android e PC`, secao P2:
//   "validar origin, frame e sender no IPC"
//
// MEDIDO: tres handlers, nenhum validando o chamador.
//
// **`contextIsolation` e `sandbox` protegem o RENDERER contra o conteudo da
// pagina. Elas nao dizem QUEM chamou.**
//
// O `will-navigate` impede a JANELA de navegar para fora — mas **um iframe
// dentro da pagina continua tendo `senderFrame`**, e sem esta guarda ele
// alcancaria `salvar-download`, que ESCREVE ARQUIVO no disco do usuario.
//
// NEGA POR PADRAO: sem origem conhecida, ou com URL invalida, a resposta e
// `false`. E o lado seguro — um app que recusa demais e um app que nao grava
// o arquivo de ninguem.
function veioDoApp(event) {
  if (!appOrigin) return false;
  try {
    const deOnde = new URL(event?.senderFrame?.url ?? "").origin;
    return deOnde === appOrigin;
  } catch {
    return false; // URL malformada nao e a origem do app
  }
}

/** A recusa padrao dos handlers — com canal, para o log dizer qual foi. */
function recusarPorOrigem(canal) {
  console.warn(`[Roquetify] IPC recusado: "${canal}" veio de um frame que nao e o app.`);
  return { ok: false, erro: "Origem nao autorizada." };
}

ipcMain.handle("roquetify:salvar-download", async (event, pedido) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:salvar-download");
  // 1. O pedido precisa ter a forma esperada. Nada de inferir campo ausente.
  if (!pedido || typeof pedido !== "object" || Array.isArray(pedido)) {
    return { ok: false, erro: "Pedido de download inválido." };
  }
  const { artista, titulo, id, mimeType, bytes } = pedido;

  // 2. Tamanho ANTES de materializar qualquer coisa. `bytes` chega como
  //    Uint8Array pelo structured clone do IPC.
  const tamanho = bytes?.byteLength ?? bytes?.length ?? 0;
  const vereditoTamanho = validarTamanho(tamanho);
  if (!vereditoTamanho.ok) return { ok: false, erro: vereditoTamanho.motivo };

  // 3. Nome seguro a partir dos METADADOS — nunca do que o renderer chamou de
  //    "nome de arquivo". `nomeDeArquivo` devolve null quando nao ha titulo
  //    aproveitavel; gravar `sem-titulo.m4a` esconderia qual faixa e.
  //
  // =======================================================================
  // 2026-10-28 — A EXTENSAO E' DO FORMATO FINAL, E NAO DO QUE A FONTE ENTREGOU
  // =======================================================================
  // MEDIDO no app instalado, depois da conversao ja' funcionar:
  //
  //     «conversao»: { «fez»: true, «formato»: «mp3» }
  //     «nome»: «SONDA - SONDA-DIAG [...].***mp3***»      <- a resposta dizia mp3
  //     «caminho»: «…\SONDA - SONDA-DIAG [...].***m4a***»  <- e o FICHEIRO era .m4a
  //
  // ***Um MP3 chamado `.m4a` e' o defeito do operador com outro nome.***
  //
  // A causa era a ORDEM: o nome (e a colisao, e o destino) eram calculados com o
  // `mimeType` da FONTE (`audio/mp4`), e a conversao vinha depois. Corrigir so'
  // o nome na resposta nao servia — o `writeFile` usa o `destino`.
  //
  // A cura: o `mimeType` que vai ao nome e' o do formato FINAL. `extensaoDe` ja'
  // sabe que `audio/mpeg` e' `.mp3` (download-nome.mjs:210), logo o nome, a
  // colisao e o destino nascem certos — *e a conversao pode ficar onde estava.*
  // =======================================================================
  const formatoDoArquivo = normalizarFormato(pedido.formato);
  const mimeDoNome = formatoDoArquivo === "mp3" ? "audio/mpeg" : mimeType;
  const base = nomeDeArquivo({ artista, titulo, id, mimeType: mimeDoNome });
  if (!base) return { ok: false, erro: "A faixa não tem título utilizável para nomear o arquivo." };

  try {
    const pasta = pastaDeDownloads();
    await mkdir(pasta, { recursive: true });

    // 4. Colisao: le o que ja existe e escolhe um nome livre. A leitura e do
    //    MAIN, nao do renderer — o renderer nao pode afirmar o que existe.
    const existentes = new Set(await readdir(pasta).catch(() => []));
    const nome = nomeSemColisao(base, existentes);

    const destino = join(pasta, nome);
    // Guarda final: o caminho resolvido precisa continuar DENTRO da pasta.
    // Redundante com o modulo de nome, e barato — e a ultima linha de defesa
    // antes da escrita.
    if (!join(destino).startsWith(join(pasta))) {
      return { ok: false, erro: "Destino de download fora da pasta permitida." };
    }

    // =======================================================================
    // A TAG — o arquivo sai com metadado, nao so com nome
    // =======================================================================
    // Sem isto, o arquivo baixado abre num player de terceiro mostrando
    // "faixa sem artista". O nome do arquivo diz uma coisa; o conteudo, nada.
    //
    // A DECISAO E DO MODULO, NAO DAQUI. `comTagId3` olha a assinatura REAL do
    // arquivo — se for Ogg, FLAC ou MP4, ele RECUSA com motivo, porque esses
    // formatos guardam o metadado dentro do container e escrever ID3 neles
    // produziria um arquivo que nao toca.
    //
    // A recusa NAO impede o download. Um arquivo sem tag e util; um arquivo
    // corrompido nao e. Por isso o veredito vai na resposta e a gravacao segue.
    const original = Buffer.from(bytes);

    // =======================================================================
    // 2026-10-28 — A CONVERSAO, antes da tag — e a ordem e deliberada
    // =======================================================================
    // O operador: «alguns downloads estao vindo em m4a e ai nao da pra escutar
    // as musicas baixadas se nao vir em mp3».
    //
    // MEDIDO com o ffprobe: os `.m4a` gravados estao PERFEITOS (aac, duracao
    // certa). O que falha e o leitor dele. Logo: converter, e o formato passa a
    // ser escolha dele nas Preferencias (omissao MP3).
    //
    // ORDEM: converter PRIMEIRO, marcar DEPOIS. O `comTagId3` olha a assinatura
    // real do arquivo — e ele RECUSA MP4 (o metadado vive no container). Marcar
    // o `.m4a` cru deixaria o arquivo com nome certo e sem metadado; marcar o
    // MP3 convertido e que da um arquivo com ID3 de verdade.
    //
    // Se o ffmpeg faltar ou falhar: `bytes` volta com os ORIGINAIS e o motivo e
    // viaja na resposta. Um download sem conversao e util; um download perdido
    // nao e.
    // =======================================================================
    const ffmpeg = caminhoDoFfmpeg();
    const conversao = ffmpeg
      ? await converterComFfmpeg({ ffmpeg, bytes: original, formato: formatoDoArquivo })
      : { ok: false, motivo: "ffmpeg não encontrado.", bytes: original, extensao: formatoDoArquivo };

    // O nome JA' tem a extensao certa (foi decidida acima, antes da colisao).
    // Se a conversao falhou, o ficheiro sai no formato da fonte — e a extensao do
    // nome tem de voltar a' dele, *senao um `.m4a` fica chamado `.mp3`.*
    const nomeFinal = conversao.ok
      ? nome
      : nome.replace(/\.[a-z0-9]{2,4}$/i, extensaoDe(mimeType));
    const destinoFinal = join(pasta, nomeFinal);
    // *a guarda continua a valer para o caminho FINAL*
    if (!join(destinoFinal).startsWith(join(pasta))) {
      return { ok: false, erro: "Destino de download fora da pasta permitida." };
    }

    const tag = comTagId3(conversao.bytes, metadadosDoItem({
      name: titulo,
      creator: artista,
      // O pedido carrega o que o renderer sabe; o que faltar fica ausente em
      // vez de virar string vazia no tag.
      ...pedido,
    }));

    await writeFile(destinoFinal, tag.bytes);
    return {
      ok: true, caminho: destinoFinal, nome: nomeFinal, pasta, bytes: tag.bytes.length,
      // O app pode dizer ao usuario se o arquivo saiu com metadado — e, quando
      // nao saiu, POR QUE. Silencio aqui viraria "o app nao marca as musicas".
      tag: { escreveu: tag.escreveu, motivo: tag.motivo, veredito: podeEscreverTag(conversao.bytes).familia },
      // A CONVERSAO tambem: se o ffmpeg faltou, o app diz «ficou em m4a» em vez
      // de o utilizador descobrir sozinho que o ficheiro nao abre.
      conversao: { fez: conversao.ok, formato: conversao.extensao, motivo: conversao.motivo ?? null },
    };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível gravar o arquivo: ${erro?.message ?? erro}` };
  }
});

/** Abre a pasta de downloads no explorador. So o MAIN conhece o caminho. */
ipcMain.handle("roquetify:abrir-pasta-downloads", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:abrir-pasta-downloads");
  try {
    const pasta = pastaDeDownloads();
    await mkdir(pasta, { recursive: true });
    await shell.openPath(pasta);
    return { ok: true, pasta };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível abrir a pasta: ${erro?.message ?? erro}` };
  }
});

// ===========================================================================
// E O `#921` — *LISTAR OS DOWNLOADS: *a peca que FALTAVA*
// ===========================================================================
// ***MEDIDO na ronda 346:***
//
//     ✅ EXISTE o canal de ESCRITA .... `roquetify:salvar-download`
//     ✅ EXISTE o canal de ABRIR ...... `roquetify:abrir-pasta-downloads`
//     ✅ EXISTE o AVISO ............... `app.js` L908 `notify(… arquivo em Downloads: …)`
//     ❌ ** NAO EXISTIA o canal de LEITURA ** — *e logo o filtro «Baixadas local»
//        *nao tinha **como saber** o que la esta*
//
// > ### ***"E o `#921`: *o filtro que ele escolheu exige **um canal novo**:
// > ### `roquetify:listar-downloads` — *que le a pasta e devolve os nomes."***
//
// > ### ***"E o `#922`: *e a peca e **pequena**: *o `L236` **ja faz `readdir`**
// > ### *— para a colisao de nomes."***
//
// > ### ***"E a RESPOSTA do renderer NAO é uma promessa so: *é a **lista de nomes**
// > ### *— e o `salvarDownload` **ja devolve** `{ caminho, nome, pasta, bytes }` *— *e
// ### logo o renderer pode cruzar o **nome** com o que esta na pasta."***
//
// ***E o que ela devolve, *e o que NAO devolve:***
//
//     { ok: true, pasta, nomes: ["Artista - Titulo.mp3", …], total: N }
//
// *So **regular files** (`withFileTypes`), *e so o **nome** — *nada do conteudo.
// *E se a pasta nao existir, *devolve `nomes: []` *com `ok: true`: *«nao ha pasta»
// *e «nao ha ficheiros» dao o **mesmo** ao utilizador, *e a distincao fica no `pasta`.
// ===========================================================================
ipcMain.handle("roquetify:listar-downloads", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:listar-downloads");
  try {
    const pasta = pastaDeDownloads();
    const entradas = await readdir(pasta, { withFileTypes: true }).catch(() => []);
    const nomes = entradas
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();
    return { ok: true, pasta, nomes, total: nomes.length };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível listar a pasta: ${erro?.message ?? erro}` };
  }
});

// ===========================================================================
// A VERSAO DO APP, POR IPC — porque o preload NAO pode ler o `package.json`
// ===========================================================================
// **MEDIDO, 2026-10-21:** *o `preload.cjs` fazia*
//
//     const { version } = require("../package.json");
//
// *e **o preload inteiro nao carregava** — `window.roquetifyDesktop` vinha
// `undefined` no renderer.*
//
//     A) como estava ......... `undefined | true | sem objeto`
//     B) sem esse require .... `object | false | platform,version,setMiniPlayer,...`
//     C) restaurado .......... `undefined | true | sem objeto`
//
// *Com `sandbox: true`, `require` de **modulo embutido** funciona; `require` de
// **arquivo do projeto**, nao.*
//
// > ***A ponte inteira estava morta por causa de UMA linha de leitura de
// > versao.*** *E o `setMiniPlayer` — o mini player — estava entre as vitimas.*
//
// **Aqui o `require` de arquivo funciona normalmente.** *Entao a versao continua
// tendo UMA fonte (o `package.json`), e o que muda e o canal.*
ipcMain.handle("roquetify:versao", async (event) => {
  if (!veioDoApp(event)) return "";
  try {
    const pacote = JSON.parse(await readFile(join(here, "..", "package.json"), "utf8"));
    return typeof pacote.version === "string" ? pacote.version : "";
  } catch {
    return "";
  }
});

// ===========================================================================
// O `#2101` — OS CONTROLES DA JANELA — *e o `?` sai com a barra do sistema*
// ===========================================================================
// ***O operador escolheu:*** *«frame: false — barra própria, como o Spotify»*.
//
// ***E o `#2098` mediu porque era preciso:*** *a janela tinha `WS_CAPTION` e
// `WS_SYSMENU` *— *e o `?` **vem de lá** *— *é o botao de ajuda da barra de
// titulo do Windows, *e **nenhuma** opcao de `BrowserWindow` o tira sem tirar
// a barra.*
//
// ***Logo: a barra sai (`frame: false`)*** *e o app passa a desenhar os seus
// proprios controlos *— *minimizar, *maximizar, *fechar *— *e a **arrastar**
// a janela pela faixa de cima.
//
// ***E os dois canais que isto precisa*** *— *e as guardas de sempre:
// `veioDoApp(event)` (a origem tem de ser a do app) *e `isDestroyed()` antes
// de mexer na janela.*
//
//     `roquetify:janela:acao` ..... "minimizar" | "maximizar" | "fechar"
//     `roquetify:janela:estado` ... `{ maximizada, sempreNoTopo }`
//
// *E a resposta diz o que **aconteceu**, *nao o que se pediu: *quem decide se
// uma janela maximiza e o sistema, *e um `true` inventado seria uma mentira.*
// ===========================================================================
ipcMain.handle("roquetify:janela:acao", async (event, acaoOuObjeto, valorOpcional) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:janela:acao");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return { ok: false, erro: "Sem janela." };

  let acao = acaoOuObjeto;
  let valor = valorOpcional;
  if (acaoOuObjeto && typeof acaoOuObjeto === "object" && !Array.isArray(acaoOuObjeto)) {
    acao = acaoOuObjeto.acao;
    if ("valor" in acaoOuObjeto) valor = acaoOuObjeto.valor;
  }
  acao = typeof acao === "string" ? acao : "";

  if (acao === "minimizar") { window.minimize(); return { ok: true }; }
  if (acao === "maximizar") {
    // *O `unmaximize` existe porque um so botao faz os dois — e o rotulo na
    // tela diz qual deles vai acontecer.*
    if (window.isMaximized()) window.unmaximize(); else window.maximize();
    return { ok: true, maximizada: window.isMaximized() };
  }
  if (acao === "fechar") { window.close(); return { ok: true }; }
  if (acao === "tela-cheia") {
    const timerAnteriorFs = telaCheiaTimers.get(window);
    if (timerAnteriorFs) {
      clearTimeout(timerAnteriorFs);
      telaCheiaTimers.delete(window);
    }
    const atual = estaEmTelaCheia(window);
    const proximo = typeof valor === "boolean" ? valor : !atual;
    if (proximo) {
      if (!estadoAntesDaTelaCheia.get(window)?.ativa) {
        const estavaMaximizada = window.isMaximized();
        const eraMini = miniPlayerAtivo.get(window) === true;
        const boundsAntes = estavaMaximizada
          ? (normalBounds.get(window) ?? window.getNormalBounds?.() ?? window.getBounds())
          : window.getBounds();
        estadoAntesDaTelaCheia.set(window, {
          ativa: true,
          iniciadoEm: Date.now(),
          estavaMaximizada,
          eraMini,
          bounds: sanitizarRetangulo(boundsAntes),
        });
      }
      window.setFullScreen(true);
      if (!window.isFullScreen()) {
        const aplicarBoundsMonitor = () => {
          if (window.isDestroyed?.() || estadoAntesDaTelaCheia.get(window)?.ativa !== true) return;
          const monitorBounds = obterDisplayBoundsDaJanela(window);
          window.setResizable(true);
          if (window.isMaximized?.()) window.unmaximize();
          window.setBounds(monitorBounds, false);
          aplicarCantosDwm(window, { forcar: true });
          emitirEstadoDaJanela(window);
        };
        aplicarBoundsMonitor();
        const timerEntrada = setTimeout(() => {
          telaCheiaTimers.delete(window);
          aplicarBoundsMonitor();
          setTimeout(() => {
            if (!window.isDestroyed?.()) emitirEstadoDaJanela(window);
          }, 220);
        }, 60);
        telaCheiaTimers.set(window, timerEntrada);
      } else {
        aplicarCantosDwm(window, { forcar: true });
        emitirEstadoDaJanela(window);
      }
      return { ok: true, telaCheia: estaEmTelaCheia(window), maximizada: window.isMaximized() };
    }

    const salvo = estadoAntesDaTelaCheia.get(window);
    estadoAntesDaTelaCheia.delete(window);
    if (window.isFullScreen()) window.setFullScreen(false);
    const restaurarEstadoPrevio = () => {
      if (window.isDestroyed?.() || estaEmTelaCheia(window)) return;
      if (salvo?.eraMini) {
        window.setMinimumSize(MINI_LARGURA_MIN, MINI_ALTURA_MIN);
      } else {
        window.setMinimumSize(LARGURA_MINIMA, ALTURA_MINIMA);
      }
      if (salvo?.estavaMaximizada) {
        if (salvo.bounds) {
          normalBounds.set(window, salvo.bounds);
          window.setBounds(salvo.bounds, false);
        }
        if (!window.isMaximized()) window.maximize();
      } else if (salvo?.bounds) {
        if (window.isMaximized()) window.unmaximize();
        window.setBounds(salvo.bounds, false);
      } else if (!window.isMaximized()) {
        const b = window.getBounds?.();
        const mon = obterDisplayBoundsDaJanela(window);
        if (b && mon && b.width >= mon.width - 2 && b.height >= mon.height - 2) {
          const destino = clampingNormalBounds(normalBounds.get(window), obterWorkArea(b));
          window.setBounds(destino, false);
        }
      }
      aplicarCantosDwm(window, { forcar: true });
      emitirEstadoDaJanela(window);
    };
    restaurarEstadoPrevio();
    const timerFs = setTimeout(() => {
      telaCheiaTimers.delete(window);
      restaurarEstadoPrevio();
      setTimeout(() => {
        if (!window.isDestroyed?.() && !estaEmTelaCheia(window)) {
          aplicarCantosDwm(window, { forcar: true });
          emitirEstadoDaJanela(window);
        }
      }, 120);
    }, 60);
    telaCheiaTimers.set(window, timerFs);
    return { ok: true, telaCheia: false, maximizada: window.isMaximized() };
  }
  if (acao === "minimizar-bandeja") {
    const proximo = typeof valor === "boolean" ? valor : !prefsNativas.minimizarParaBandeja;
    prefsNativas = { ...prefsNativas, minimizarParaBandeja: proximo };
    await salvarPreferenciasNativas(prefsNativas);
    emitirEstadoDaJanela(window);
    return { ok: true, minimizarParaBandeja: prefsNativas.minimizarParaBandeja };
  }
  if (acao === "discord-rpc") {
    const proximo = typeof valor === "boolean" ? valor : !prefsNativas.discordRpc;
    prefsNativas = { ...prefsNativas, discordRpc: proximo };
    discordRpc?.definirAtivo(proximo);
    await salvarPreferenciasNativas(prefsNativas);
    emitirEstadoDaJanela(window);
    return { ok: true, discordRpc: prefsNativas.discordRpc };
  }
  if (acao === "atalhos-globais") {
    const proximo = typeof valor === "boolean" ? valor : !prefsNativas.atalhosGlobais;
    prefsNativas = { ...prefsNativas, atalhosGlobais: proximo };
    aplicarAtalhosGlobais(proximo);
    await salvarPreferenciasNativas(prefsNativas);
    emitirEstadoDaJanela(window);
    return { ok: true, atalhosGlobais: prefsNativas.atalhosGlobais };
  }
  if (acao === "executar-atualizacao") {
    try {
      const updatesDir = join(pastaDeDownloads(), "Updates");
      const metaRaw = await readFile(join(updatesDir, "latest-downloaded.json"), "utf8");
      const meta = JSON.parse(metaRaw);
      const alvo = typeof meta?.savedPath === "string" ? meta.savedPath : "";
      if (!alvo || !alvo.startsWith(updatesDir) || !existsSync(alvo)) {
        return { ok: false, erro: "Nenhum pacote de atualização baixado foi encontrado." };
      }
      if (!/\.(?:exe|zip)$/i.test(alvo)) {
        return { ok: false, erro: "Formato de pacote de atualização inválido." };
      }
      const errMsg = await shell.openPath(alvo);
      if (errMsg) return { ok: false, erro: `Não foi possível abrir o instalador: ${errMsg}` };
      return { ok: true, caminho: alvo };
    } catch (erro) {
      return { ok: false, erro: `Falha ao abrir atualização baixada: ${erro?.message ?? erro}` };
    }
  }
  if (acao === "mini-dimensao") {
    if (miniPlayerAtivo.get(window) !== true) {
      return { ok: false, erro: "Miniplayer não está ativo." };
    }
    const modo = typeof valor === "string" ? valor.trim().toLowerCase() : "card";
    const preset = modo === "pilula"
      ? { width: 420, height: 132, minWidth: 340, minHeight: 120 }
      : modo === "vertical"
        ? { width: 368, height: 492, minWidth: 340, minHeight: 440 }
        : modo === "seletor"
          ? { width: 440, height: 468, minWidth: 360, minHeight: 420 }
          : { width: MINI_LARGURA, height: MINI_ALTURA, minWidth: MINI_LARGURA_MIN, minHeight: MINI_ALTURA_MIN };
    const atual = window.getBounds();
    const area = obterWorkArea(atual);
    const w = limitarIntervalo(preset.width, preset.minWidth, area.width);
    const h = limitarIntervalo(preset.height, preset.minHeight, area.height);
    const cx = atual.x + Math.round((atual.width - w) / 2);
    const cy = atual.y + (atual.height - h);
    const novoRect = {
      x: limitarIntervalo(cx, area.x, area.x + area.width - w),
      y: limitarIntervalo(cy, area.y, area.y + area.height - h),
      width: w,
      height: h,
    };
    window.setMinimumSize(preset.minWidth, preset.minHeight);
    window.setBounds(novoRect, false);
    aplicarCantosDwm(window, { forcar: true });
    return { ok: true, modo, bounds: novoRect };
  }
  return { ok: false, erro: "Acao desconhecida." };
});

ipcMain.handle("roquetify:janela:estado", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:janela:estado");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return { ok: false, erro: "Sem janela." };
  return {
    ok: true,
    ...montarEstadoDaJanela(window),
  };
});

ipcMain.handle("roquetify:abrir-url-externa", async (event, url) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:abrir-url-externa");
  if (typeof url !== "string" || !url.trim() || url.length > 4096) {
    return { ok: false, erro: "URL externa inválida." };
  }
  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch {
    return { ok: false, erro: "URL externa inválida." };
  }
  if (parsed.protocol !== "https:") {
    return { ok: false, erro: "Apenas links HTTPS podem ser abertos no navegador externo." };
  }
  try {
    await shell.openExternal(parsed.href);
    return { ok: true };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível abrir o navegador externo: ${erro?.message ?? erro}` };
  }
});

ipcMain.handle("roquetify:focar-janela", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:focar-janela");
  const janela = BrowserWindow.fromWebContents(event.sender);
  if (!janela || janela.isDestroyed()) return { ok: false, erro: "Sem janela." };
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
  return { ok: true };
});

ipcMain.handle("roquetify:estado-player", async (event, snapshot) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:estado-player");
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
    return { ok: false, erro: "Estado do player inválido." };
  }
  const estado = {
    tocando: snapshot.tocando === true,
    titulo: typeof snapshot.titulo === "string" ? snapshot.titulo.slice(0, 256) : "",
    artista: typeof snapshot.artista === "string" ? snapshot.artista.slice(0, 256) : "",
    album: typeof snapshot.album === "string" ? snapshot.album.slice(0, 256) : "",
    posicaoSeg: Number.isFinite(snapshot.posicaoSeg) && snapshot.posicaoSeg >= 0 ? snapshot.posicaoSeg : null,
    duracaoSeg: Number.isFinite(snapshot.duracaoSeg) && snapshot.duracaoSeg >= 0 ? snapshot.duracaoSeg : null,
    progressoDownload: Number.isFinite(snapshot.progressoDownload) ? snapshot.progressoDownload : null,
  };
  bandeja?.atualizarEstado(estado);
  discordRpc?.atualizar(estado);
  return { ok: true };
});

ipcMain.handle("roquetify:escolher-pasta-musicas", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:escolher-pasta-musicas");
  const janela = BrowserWindow.fromWebContents(event.sender);
  if (!janela || janela.isDestroyed()) return { ok: false, pastas: [], erro: "Sem janela." };
  if (typeof dialog?.showOpenDialog !== "function") {
    return { ok: false, pastas: [], erro: "Seletor de pastas indisponível." };
  }
  try {
    const res = await dialog.showOpenDialog(janela, {
      title: "Escolher pasta de músicas",
      properties: ["openDirectory", "multiSelections"],
    });
    const pastas = res?.canceled || !Array.isArray(res?.filePaths) ? [] : res.filePaths;
    return { ok: !res?.canceled, pastas };
  } catch (erro) {
    return { ok: false, pastas: [], erro: `Não foi possível abrir o seletor de pastas: ${erro?.message ?? erro}` };
  }
});

ipcMain.handle("roquetify:set-always-on-top", async (event, ativo) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:set-always-on-top");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return { ok: false, sempreNoTopo: false, erro: "Sem janela." };
  window.setAlwaysOnTop(ativo === true, ativo === true ? "floating" : "normal");
  emitirEstadoDaJanela(window);
  return { ok: true, sempreNoTopo: window.isAlwaysOnTop() };
});

ipcMain.handle("roquetify:set-mini-player", async (event, enabled) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:set-mini-player");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return { ok: false, emMiniPlayer: false, bounds: null };

  const ligar = enabled === true;
  const timerAnterior = miniPlayerTimers.get(window);
  if (timerAnterior) {
    clearTimeout(timerAnterior);
    miniPlayerTimers.delete(window);
  }

  // O que ja estava guardado em DISCO. **Lido a cada chamada, e nao em cache:**
  // o arquivo e a unica fonte da verdade sobre "onde a janela estava antes", e
  // um cache em memoria reintroduziria o defeito que isto conserta.
  const anterior = await lerJanelaSalva();
  if (window.isDestroyed()) return { ok: false, emMiniPlayer: false, bounds: null };

  const displays = obterDisplaysVisiveis();
  const boundsAtuais = window.getBounds();
  const workArea = obterWorkArea(boundsAtuais);

  if (ligar) {
    const estavaMaximizada = window.isMaximized();
    const estavaTelaCheia = window.isFullScreen();
    const jaEstavaEmMini = miniPlayerAtivo.get(window) === true && !estavaMaximizada && !estavaTelaCheia;
    const estavaMaximizadaSalva = jaEstavaEmMini
      ? (estavaMaximizadaAntesDoMini.get(window) ?? anterior.estavaMaximizada) === true
      : estavaMaximizada;

    const normalCandidato = normalBounds.get(window) ?? anterior.normalBounds;
    const boundsNormais = resolverNormalBoundsAoEntrar({
      atual: boundsAtuais,
      estavaMaximizada,
      estavaTelaCheia,
      jaEstavaEmMini,
      anteriorNormal: normalCandidato,
      workArea,
    });
    normalBounds.set(window, boundsNormais);
    estavaMaximizadaAntesDoMini.set(window, estavaMaximizadaSalva);

    const alvoMini = resolverMiniBounds(
      jaEstavaEmMini ? boundsAtuais : anterior.miniBounds,
      workArea,
      displays
    );

    await salvarJanela({
      ...boundsNormais,
      emMiniPlayer: true,
      estavaEmMini: true,
      estavaMaximizada: estavaMaximizadaSalva,
      normalBounds: boundsNormais,
      miniBounds: alvoMini,
      miniX: alvoMini.x,
      miniY: alvoMini.y,
    });
    if (window.isDestroyed()) return { ok: false, emMiniPlayer: false, bounds: null };

    if (estavaTelaCheia) window.setFullScreen(false);
    if (estavaMaximizada) window.unmaximize();
    window.setResizable(true);
    window.setMinimumSize(MINI_LARGURA_MIN, MINI_ALTURA_MIN);
    window.setAlwaysOnTop(true, "floating");
    window.setBounds(alvoMini, false);
    miniPlayerAtivo.set(window, true);

    const timerDwm = setTimeout(() => {
      miniPlayerTimers.delete(window);
      const estadoMiniAtual = miniPlayerAtivo.get(window) === true;
      if (!window.isDestroyed() && estadoMiniAtual) {
        const b = window.getBounds();
        if (b.width > MINI_LARGURA + 80 || b.height > MINI_ALTURA + 80) {
          if (window.isMaximized()) window.unmaximize();
          window.setMinimumSize(MINI_LARGURA_MIN, MINI_ALTURA_MIN);
          window.setBounds(alvoMini, false);
        }
      }
    }, 60);
    miniPlayerTimers.set(window, timerDwm);
    aplicarCantosDwm(window, { forcar: true });

    return { ok: true, emMiniPlayer: true, bounds: alvoMini };
  }

  const miniBounds = sanitizarRetangulo(boundsAtuais)
    ?? anterior.miniBounds
    ?? resolverMiniBounds(null, workArea, displays);
  miniPlayerAtivo.set(window, false);

  window.setAlwaysOnTop(false);
  window.setMinimumSize(LARGURA_MINIMA, ALTURA_MINIMA);

  const candidatoNormal = normalBounds.get(window) ?? anterior.normalBounds;
  const workAreaNormal = obterWorkArea(candidatoNormal ?? boundsAtuais);
  const alvoNormal = clampingNormalBounds(candidatoNormal, workAreaNormal);
  window.setBounds(alvoNormal, false);

  const deveMaximizar = (estavaMaximizadaAntesDoMini.get(window) ?? anterior.estavaMaximizada) === true;
  estavaMaximizadaAntesDoMini.set(window, false);
  if (deveMaximizar) window.maximize();

  normalBounds.set(window, alvoNormal);
  await salvarJanela({
    ...alvoNormal,
    emMiniPlayer: false,
    estavaEmMini: false,
    estavaMaximizada: false,
    miniBounds,
    miniX: miniBounds.x,
    miniY: miniBounds.y,
    normalBounds: alvoNormal,
  });
  aplicarCantosDwm(window, { forcar: true });

  return { ok: true, emMiniPlayer: false, bounds: alvoNormal };
});

/**
 * Abre a janela — **e ela nasce onde o usuario a deixou.**
 *
 * Antes disto, toda abertura era `1440x900` no centro: **as medidas do usuario
 * morriam com o processo.** E, pior, se ele fechasse o app no mini player, a
 * janela reabria GRANDE e o CSS aplicava o mini — *o caso invertido do mesmo
 * defeito.*
 *
 * **`async` por causa da leitura do disco**, e quem chama nao espera pelo
 * resultado: a janela aparece assim que estiver pronta, e as medidas entram na
 * CRIACAO — *aplicar depois faria a janela pular na frente do usuario.*
 */
async function createWindow(origemCrua) {
  // A origem entra NORMALIZADA. O servidor devolve `http://127.0.0.1:41730`,
  // mas normalizar aqui garante que a comparacao do `will-navigate` seja entre
  // duas origens no mesmo formato — e nao entre uma string qualquer e um
  // objeto `URL`.
  let origin = origemCrua;
  try {
    origin = new URL(origemCrua).origin;
  } catch {
    // Se nem a origem do proprio servidor e valida, algo esta muito errado —
    // e abrir a janela seria pior que nao abrir.
    throw new Error(`origem invalida do servidor: ${origemCrua}`);
  }

  // =========================================================================
  // ONDE A JANELA NASCE
  // =========================================================================
  // **O mini player guardado tem prioridade sobre a medida normal**: se o
  // usuario fechou o app em mini, ele quer reabrir em mini — e o renderer vai
  // ligar o `body.is-mini-player` pelo que ele mesmo guardou no `localStorage`.
  // *Os dois lados leem o mesmo "sim", de duas fontes diferentes, e chegam ao
  // mesmo estado.*
  const ondeEstava = await lerJanelaSalva();
  const displays = obterDisplaysVisiveis();
  const workAreaInicial = obterWorkArea(ondeEstava.miniBounds ?? ondeEstava.normalBounds);
  const medidaNormal = ondeEstava.normalBounds
    ? clampingNormalBounds(ondeEstava.normalBounds, obterWorkArea(ondeEstava.normalBounds))
    : { width: 1440, height: 900 };
  // O sinal explicito. **E a variavel de ambiente permite abrir em mini sem
  // mexer no arquivo** — util para testar a janela pequena sem sujar os dados
  // do usuario.
  const nasceEmMini = (ondeEstava.mini === true || process.env.ROQUETIFY_MINI === "1")
    && process.env.ROQUETIFY_MINI !== "0";
  const miniInicial = nasceEmMini
    ? resolverMiniBounds(ondeEstava.miniBounds, workAreaInicial, displays)
    : null;

  const window = new BrowserWindow({
    ...(nasceEmMini
      ? {
          ...miniInicial,
          width: MINI_LARGURA,
          height: MINI_ALTURA,
          minWidth: MINI_LARGURA_MIN,
          minHeight: MINI_ALTURA_MIN,
          alwaysOnTop: true,
        }
      : { ...medidaNormal, minWidth: LARGURA_MINIMA, minHeight: ALTURA_MINIMA }),
    backgroundColor: "#0a0a0a",
    title: "Roquetify",
    show: false,
    // =======================================================================
    // O `#2101` — *e a barra do sistema SAI (`frame: false`)*
    // =======================================================================
    // ***E com ela sai o `?`*** *(`#2098`/`#2099`) *— *que era o botao de ajuda
    // da barra de titulo do Windows, *e **nao** um menu que eu pudesse mudar
    // daqui.*
    //
    // ***E o que se PERDE ao tirar a moldura*** *— *e o app tem de dar:
    //
    //     ** arrastar ** ..... a faixa de cima (`-webkit-app-region: drag`)
    //     ** minimizar ** .... e o `#janela-minimizar`
    //     ** maximizar ** .... e o `#janela-maximizar` (alterna)
    //     ** fechar ** ....... e o `#janela-fechar`
    //     ** redimensionar **  — *e e o que `frame: false` **nao** tira no
    //                          Windows: *a `WS_THICKFRAME` continua, *logo as
    //                          bordas continuam a esticar.*
    //
    // > ### ***"E o `#2102`: *esta e a parte que **nao** se pode esquecer — a
    // > ### janela sem barra e uma janela que so se mexe se o app **deixar**."***
    // =======================================================================
    frame: !SEM_MOLDURA,
    // =======================================================================
    // O `#2230` — A SOLUCAO 3 DA DICA DO OPERADOR — *a unica das tres que faltava*
    // =======================================================================
    // ***O operador passou-me tres solucoes.*** *O resultado de cada uma, medido:*
    //
    //     ** Solucao 1 ** *(`autoHideMenuBar` + `setMenuBarVisibility(false)`
    //                     nos eventos)*
    //         *aplicada na ronda 59* *— *e resolveu o **icone** (`□`/`❐`)
    //         *e o menu **nunca** reaparece (`barraDeMenuVisivel: false`)
    //         ** e o `?` ficou **
    //     ** Solucao 2 ** *(`Menu.setApplicationMenu(null)`)*
    //         *ja estava desde a ronda 19* *— *e o `WS_SYSMENU` **caiu**
    //         ** e o `?` ficou **
    //     ** Solucao 3 ** *(esta)* *— *`frame: false` + `titleBarStyle: 'hidden'`
    //
    // ***E o sub-agente que leu o codigo-fonte do Electron disse:*** *«no Windows,
    // `titleBarStyle` **nao** altera o `GWL_STYLE` — *o efeito e **desenhar
    // botoes proprios**»* *— *que e o que esta barra ja faz.*
    //
    // ***Logo esta e a ultima das tres*** *— *e se **nao** tirar o `?`, *entao
    // a resposta e **esta**: *nao e nenhuma das tres, *e o `?` esta **fora** do
    // alcance do Electron.*
    // =======================================================================
    titleBarStyle: SEM_MOLDURA ? "hidden" : "default",
    // =======================================================================
    // O `#2265` — *`thickFrame: false` — *a UNICA que limpa o `WS_CAPTION`*
    // =======================================================================
    // ***E era a unica das opcoes do sub-agente que eu **nunca** tinha
    // experimentado.*** *Ele mediu-o no codigo-fonte do Electron:*
    //
    //     `if (!thick_frame_) {`
    //       `frame_style &= ~(WS_THICKFRAME | WS_CAPTION);`  <<< ** so AQUI o `WS_CAPTION` sai **
    //     `}`
    //
    // ***E o meu `GWL_STYLE` medido e `0x14C70000`*** *— *com `WS_CAPTION` a
    // `True` *apesar* de `frame: false`, *de `titleBarStyle: hidden` *e do
    // `Menu.setApplicationMenu(null)`.*
    //
    // ***Logo a previsao e esta:*** **`0x14C70000` -> `0x14870000`** *(*perde
    // `WS_THICKFRAME 0x40000` *e `WS_CAPTION 0xC00000`)*.
    //
    // -----------------------------------------------------------------------
    // O CUSTO — *declarado antes de o aceitar*
    // -----------------------------------------------------------------------
    //     ** perde o redimensionar ** por arrasto de borda e canto
    //     ** perde os cantos arredondados ** (`rounded_corner_ = false`)
    //
    // ***E o que NAO perde:*** *a barra propria da janela ja tem `minimizar`,
    // `maximizar`/`restaurar` e `fechar` *— *e o app e `fixed` em quase tudo,
    // *com alturas calculadas. *O redimensionar por arrasto e o que menos
    // falta faz.
    // =======================================================================
    thickFrame: !SEM_MOLDURA,
    roundedCorners: true,
    autoHideMenuBar: true,
    icon: join(here, "..", "icons", "roquetify-512.png"),
    webPreferences: {
      // `.cjs` E OBRIGATORIO, nao preferencia.
      //
      // DESCOBERTO EM EXECUCAO REAL (2026-10-20): com `sandbox: true`, o
      // preload NAO e carregado como ES module — ele roda como script
      // classico. Um `.mjs` com `import` falha com
      //
      //     SyntaxError: Cannot use import statement outside a module
      //
      // e o script inteiro nao executa: `window.roquetifyDesktop` nunca
      // existe. Tudo que passa pela ponte fica morto em silencio, sem erro
      // visivel para o usuario.
      //
      // A alternativa seria `sandbox: false` para usar `.mjs` — e isso
      // entregaria acesso a Node no renderer, que e o que o sandbox impede.
      // Nao se troca isolamento por conveniencia de sintaxe.
      preload: join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  if (nasceEmMini) {
    window.setAlwaysOnTop(true, "floating");
    miniPlayerAtivo.set(window, true);
    if (ondeEstava.normalBounds) normalBounds.set(window, ondeEstava.normalBounds);
    estavaMaximizadaAntesDoMini.set(window, ondeEstava.estavaMaximizada === true);
  }
  aplicarCantosDwm(window, { forcar: true });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  // =========================================================================
  // A ORIGEM E COMPARADA POR IGUALDADE, E NAO POR PREFIXO
  // =========================================================================
  // O `Plano de entrega` (P2) pediu: *"will-navigate usa startsWith(origin):
  // planejar comparacao exata de URL.origin e allowlist"*.
  //
  // Com a porta fixa 41730, `url.startsWith(origin)` aceitava:
  //
  //     http://127.0.0.1:41730/#/home    -> correto
  //     http://127.0.0.1:417300/         -> **ACEITO** (outra porta)
  //     http://127.0.0.1:41730.exemplo/  -> **ACEITO** (outro host)
  //
  // **Os dois ultimos nao sao a origem do app.** O segundo e outra porta que
  // comeca com os mesmos digitos; o terceiro e um host que comeca com o IP.
  //
  // `new URL(url).origin` compara esquema, host e porta — e nada mais.
  //
  // O `try` NAO e decoracao: `new URL("nao-e-url")` LANCA, e um handler que
  // lanca **nao chega ao `preventDefault`** — que e o pior resultado possivel
  // numa defesa. O `catch` nega, que e o lado seguro.
  window.webContents.on("will-navigate", (event, url) => {
    let mesmaOrigem = false;
    try {
      mesmaOrigem = new URL(url).origin === origin;
    } catch {
      mesmaOrigem = false; // URL malformada NAO e a origem do app
    }
    if (!mesmaOrigem) {
      event.preventDefault();
      // Link externo legitimo vai para o navegador do sistema — e nao para
      // dentro da janela do app, que tem `nodeIntegration: false` mas ainda
      // assim nao deve navegar para fora.
      try {
        if (new URL(url).protocol === "https:") shell.openExternal(url);
      } catch {
        // Sem URL valida nao ha o que abrir.
      }
    }
  });
  window.once("ready-to-show", () => {
    if (!nasceEmMini && ondeEstava.estavaMaximizada === true) {
      try { window.maximize(); } catch { /* segue */ }
    }
    window.show();
  });

  // =========================================================================
  // O `#2211` — *e a janela CONTA o que lhe acontece — *nos EVENTOS*
  // =========================================================================
  // ***MEDIDO na ronda 58:*** *a janela estava **maximizada**
  // (`maximizada: true`) *e o botao dizia **«Maximizar»**, *com o `□` simples
  // *— *porque o `pintarOEstadoDaJanela` do `app.js` **so** corria no arranque
  // *e no clique, *e no arranque a janela **ainda nao** estava maximizada
  // (o Electron maximiza-a **depois** do `ready-to-show`).
  //
  // > ### ***"E o `#2211`: *e e a `#247` **outra vez**: *ler o estado **uma
  // > ### vez** nao chega — *ele **muda**, *e quem o muda e o **sistema**."***
  //
  // ***E a dica do operador descreve o mesmo defeito do lado do menu:***
  // *«ao restaurar, o Chromium forca o redesenho dos componentes nativos e
  // ignora o `setMenuBarVisibility(false)`»* *— *e a cura que ela propoe e
  // **esta**: *reagir aos eventos em vez de confiar no estado inicial.*
  //
  // ***E um canal serve para os dois*** *(`#176`):* *o `roquetify:janela:mudou`
  // leva o **mesmo** objecto que o `janela:estado` devolve *— *e o `app.js`
  // repinta o icone **e**, se for preciso, *reafirma a barra de menu.*
  //
  //     `maximize` / `unmaximize` ... a janela mudou de tamanho
  //     `restore` .................. voltou do minimizado
  //     `focus` .................... e o caso em que o Windows **repinta** a
  //                                 moldura — *e onde o menu costuma voltar
  // =========================================================================
  const contarOEstadoDaJanela = () => {
    aplicarCantosDwm(window);
    emitirEstadoDaJanela(window);
  };
  // =========================================================================
  // O `#2271` — *e o `resize` entra na lista, *e a ORDEM e o que importa*
  // =========================================================================
  // ***A dica que o operador passou diz:***
  //
  // > ### ***"ao restaurar, o Chromium forca o redesenho dos componentes
  // > ### nativos e ignora temporariamente o `setMenuBarVisibility(false)`"***
  //
  // ***E ela propoe reafirmar em `restore` e `maximize`.*** *Eu ja reafirmava
  // nesses dois *e em mais tres* *— *e o `?` voltava **na mesma**.
  //
  // ***E o `#2271` explica porque:*** ***maximizar e um `resize`** — *e o
  // `resize` dispara **depois** do `maximize` *— *e logo a reafirmacao do
  // `maximize` corre **antes** do Windows repintar a moldura, *e perde.*
  //
  //     `maximize` ... a minha reafirmacao corre
  //     `resize` ..... e o Windows repinta a moldura DEPOIS
  //
  // > ### ***"E a `#247` outra vez, *na sua forma mais fina: *nao basta reagir
  // > ### ao evento certo *— *e preciso reagir ao **ultimo** evento da
  // > ### sequencia."***
  //
  // ***Logo o `resize` entra*** *— *e ele e o **ultimo** a chegar nos dois
  // casos que o operador descreve: *maximizar *e restaurar.
  // =========================================================================
  for (const evento of ["maximize", "unmaximize", "restore", "resize", "focus", "enter-full-screen", "leave-full-screen"]) {
    window.on(evento, () => {
      if (evento === "leave-full-screen" && !window.isFullScreen?.()) {
        const salvo = estadoAntesDaTelaCheia.get(window);
        if (salvo?.ativa) {
          estadoAntesDaTelaCheia.delete(window);
          if (salvo.estavaMaximizada && !window.isMaximized?.()) {
            try { window.maximize(); } catch { /* segue */ }
          } else if (!salvo.estavaMaximizada && salvo.bounds) {
            try { window.setBounds(salvo.bounds, false); } catch { /* segue */ }
          }
        }
      } else if ((evento === "unmaximize" || evento === "restore" || evento === "resize") && !window.isFullScreen?.()) {
        const salvo = estadoAntesDaTelaCheia.get(window);
        const foraDaJanelaDeEntrada = !Number.isFinite(salvo?.iniciadoEm) || (Date.now() - salvo.iniciadoEm) >= 250;
        if (salvo?.ativa && foraDaJanelaDeEntrada) {
          const b = window.getBounds?.();
          const mon = obterDisplayBoundsDaJanela(window);
          if (!b || !mon || b.width < mon.width - 2 || b.height < mon.height - 2) {
            estadoAntesDaTelaCheia.delete(window);
            aplicarCantosDwm(window, { forcar: true });
          }
        }
      }
      if (evento === "unmaximize" || evento === "restore" || evento === "leave-full-screen") {
        aplicarCantosDwm(window, { forcar: true });
        setTimeout(() => {
          if (!window.isDestroyed?.()) aplicarCantosDwm(window, { forcar: true });
        }, 50);
        setTimeout(() => {
          if (!window.isDestroyed?.()) aplicarCantosDwm(window, { forcar: true });
        }, 160);
      }
      contarOEstadoDaJanela();
    });
  }

  janelaPrincipal = window;
  if (!bandeja) {
    bandeja = criarBandeja({
      app,
      window,
      aoSair: sairDoApp,
      aoComando: enviarComandoMenu,
    });
  } else {
    bandeja.definirJanela(window);
  }

  window.on("close", (event) => {
    try {
      if (!window.isDestroyed?.()) {
        const emMini = miniPlayerAtivo.get(window) === true;
        const maxAtual = emMini
          ? estavaMaximizadaAntesDoMini.get(window) === true
          : window.isMaximized?.() === true;
        const boundsParaSalvar = emMini
          ? (normalBounds.get(window) ?? medidaNormal)
          : (maxAtual ? (normalBounds.get(window) ?? window.getNormalBounds?.() ?? window.getBounds?.()) : window.getBounds?.());
        if (boundsParaSalvar) {
          void salvarJanela({
            ...boundsParaSalvar,
            emMiniPlayer: emMini,
            estavaEmMini: emMini,
            estavaMaximizada: maxAtual,
            normalBounds: boundsParaSalvar,
            ...(emMini ? { miniBounds: window.getBounds?.() } : {}),
          }).catch(() => {});
        }
      }
    } catch { /* segue */ }
    if (!saindoDeVerdade && prefsNativas.minimizarParaBandeja && bandeja?.ativa) {
      event.preventDefault();
      window.hide?.();
    }
  });

  // Impede o sistema operacional de suspender o app enquanto houver áudio tocando.
  window.webContents.on("media-started-playing", () => ativarBloqueioEnergia());
  window.webContents.on("media-paused", () => liberarBloqueioEnergia());
  window.on("closed", () => {
    const timer = miniPlayerTimers.get(window);
    if (timer) {
      clearTimeout(timer);
      miniPlayerTimers.delete(window);
    }
    const timerFs = telaCheiaTimers.get(window);
    if (timerFs) {
      clearTimeout(timerFs);
      telaCheiaTimers.delete(window);
    }
    miniPlayerAtivo.delete(window);
    estavaMaximizadaAntesDoMini.delete(window);
    estadoDwmPorJanela.delete(window);
    estadoAntesDaTelaCheia.delete(window);
    if (janelaPrincipal === window) janelaPrincipal = null;
    liberarBloqueioEnergia();
  });

  window.loadURL(`${origin}/#/home`);
}

/**
 * A PORTA PRECISA SER ESTAVEL — e `port: 0` nao era.
 *
 * ===========================================================================
 * O DEFEITO, e ele apaga a biblioteca do usuario entre execucoes
 * ===========================================================================
 * O `localStorage`, o `IndexedDB` e o `CacheStorage` sao indexados por
 * **ORIGEM** — `http://127.0.0.1:PORTA`. Com `port: 0`, o sistema operacional
 * escolhe uma porta livre, e ela **muda a cada vez que o app abre**.
 *
 * O sintoma que o usuario ve: abre o Roquetify, e **a biblioteca, as playlists,
 * os downloads e o tema sumiram**. Nao sumiram — estao guardados sob outra
 * origem, inalcancavel.
 *
 * E o pior tipo de perda: silenciosa, e o dado continua ocupando espaco.
 *
 * ===========================================================================
 * A CORRECAO
 * ===========================================================================
 * Tenta a porta FIXA primeiro. So cai para uma livre se a fixa estiver ocupada
 * — e nesse caso avisa, porque a sessao daquela execucao sera uma origem nova.
 *
 * POR QUE NAO EXIGIR A FIXA SEMPRE: se outro processo estiver na porta, o app
 * nao abriria. Um app que nao abre e pior que um que abre numa origem nova —
 * mas os dois casos precisam ser VISIVEIS, nao silenciosos.
 */
const PORTA_FIXA = 41730;

async function subirServidor() {
  try {
    const started = await startRoquetifyServer({ port: PORTA_FIXA });
    return { ...started, estavel: true };
  } catch (erro) {
    if (erro?.code !== "EADDRINUSE") throw erro;
    // A porta fixa esta tomada. O app tem de abrir mesmo assim — mas a origem
    // muda, e o usuario precisa saber por que a biblioteca parece vazia.
    console.warn(
      `[Roquetify] a porta ${PORTA_FIXA} esta ocupada por outro processo. ` +
      `Abrindo numa porta livre — esta sessao tera uma origem DIFERENTE, ` +
      `e a biblioteca guardada nao vai aparecer aqui. Feche o outro processo ` +
      `e reabra para voltar a origem normal.`
    );
    const started = await startRoquetifyServer({ port: 0 });
    return { ...started, estavel: false };
  }
}

// ===========================================================================
// UMA INSTANCIA SO — e isto conserta um defeito que o aviso nao evitava
// ===========================================================================
// O `subirServidor` JA avisa quando a porta fixa esta ocupada, e cai para uma
// porta livre. **Mas o aviso vai para o `console.warn` — que o usuario de um
// app empacotado NAO VE.**
//
// O que ele via, abrindo o EXE duas vezes:
//
//     1a instancia -> porta 41730, origem certa, biblioteca visivel
//     2a instancia -> EADDRINUSE -> porta ALEATORIA -> **biblioteca VAZIA**
//
// E as duas ficavam rodando, cada uma com o proprio servidor: **duas janelas
// do mesmo app, uma com a biblioteca e outra sem.** O usuario conclui que
// perdeu tudo.
//
// **A causa raiz nao e a porta — e o app permitir duas instancias.** A porta
// fixa e a consequencia: com `port: 0` cada instancia teria a propria origem,
// e o defeito seria o mesmo, so mais espalhado.
//
// `requestSingleInstanceLock` e o mecanismo do Electron para isto: a segunda
// instancia NAO abre, e a primeira recebe o pedido — que usamos para TRAZER A
// JANELA EXISTENTE para a frente. *Abrir de novo passa a significar "me mostre
// o que ja esta aberto", que e o que o usuario queria.*
// Desativa a expiracao de 5s do transient user activation no Chromium desktop,
// evitando NotAllowedError quando /api/music-resolve ou /api/soundcloud-stream demoram > 5s.
app.commandLine?.appendSwitch?.("autoplay-policy", "no-user-gesture-required");
const temALock = app.requestSingleInstanceLock();

if (!temALock) {
  // Outra instancia ja e dona. Sair SEM subir servidor e sem criar janela —
  // e o `second-instance` na instancia original que faz o resto.
  app.quit();
} else {
  app.on("second-instance", () => {
    // O usuario tentou abrir de novo. A resposta certa e mostrar o que existe,
    // e nao abrir uma segunda janela com outra origem.
    for (const janela of BrowserWindow.getAllWindows()) {
      if (janela.isMinimized()) janela.restore();
      janela.show();
      janela.focus();
    }
    if (BrowserWindow.getAllWindows().length === 0 && appServer) {
      createWindow(`http://127.0.0.1:${PORTA_FIXA}`);
    }
  });

  app.whenReady().then(async () => {
    process.env.ROQUETIFY_DATA_DIR = app.getPath("userData");
    process.env.ROQUETIFY_SESSION_KEY = obterOuCriarChaveDeSessao({
      userDataDir: process.env.ROQUETIFY_DATA_DIR,
    });
    prefsNativas = await lerPreferenciasNativas();

    const started = await subirServidor();
    void aquecerVisitorData();
    appServer = started.server;
    // A origem fica guardada para o IPC conferir quem chamou.
    appOrigin = started.origin;
    tirarOMenuNativo();

    discordRpc = criarDiscordRpc();
    discordRpc.definirAtivo(prefsNativas.discordRpc);
    aplicarAtalhosGlobais(prefsNativas.atalhosGlobais);

    createWindow(started.origin);
    app.on("activate", () => {
      const janelas = BrowserWindow.getAllWindows();
      if (janelas.length === 0) {
        createWindow(started.origin);
      } else {
        const ativa = janelas[0];
        if (ativa.isMinimized?.()) ativa.restore?.();
        ativa.show?.();
        ativa.focus?.();
      }
    });
  });
}

// ===========================================================================
// O `#2043` — O MENU DO APP — *e o `?` deixa de ser o do Electron, *vazio*
// ===========================================================================
// ***O operador, com o `?` circulado a vermelho:***
//
// > ### ***"o que seria esse ponto de navegaçao"***
//
// ***e depois:***
//
// > ### ***"que ele seja uma ajuda aos controles e funcionalidades do app —
// > ### *tal como os 3 pontinhos superior do spotify"***
//
// ***E o `#2016` mediu de onde ele vinha:*** *nao havia `Menu` nenhum neste
// ficheiro *— *so `autoHideMenuBar: true` no `BrowserWindow`.* *Logo o `?`
// era o menu **por omissao do Electron**: *um item de ajuda que **nao faz
// nada**.
//
// > ### ***"E o `#2018`: *e o que estava feio **nao era o `?`** — *era o `?`
// > ### **vazio**."***
//
// ---------------------------------------------------------------------------
// O `#2051` — *e O MENU NATIVO **NAO** EXISTE: o `?` sai com ele*
// ---------------------------------------------------------------------------
// ***Eu tinha-o criado aqui*** *— *para o `?` de cima ter conteudo, *como nos
// `3` pontinhos do Spotify *— *e a guarda `test/tamanho-do-pacote.test.js`
// **travou-me**:*
//
//     'o main cria menu nativo — restringir `electronLanguages`
//      deixaria de ser seguro'
//
// ***E ela nao guardava um detalhe: guardava `48.3` MB.***
// *MEDIDO: *`node_modules/electron/dist/locales` tem **`55` ficheiros** e
// **`48.3` MB** *— *os `*.pak` que traduzem os menus **do Chromium**
// (*copiar, *colar, *inspecionar*). *Restringir `electronLanguages` corta-os,
// *e so e seguro porque o app **nao expoe** esses menus.*
//
// > ### ***"E o `#2049`: *a guarda nao protegia um detalhe — *protegia
// > ### **`48.3` MB** *— *e era isso que eu ia partir sem saber."***
//
// ***E o trabalho todo fica com o painel da pagina*** *(`#ajuda-panel`):
// *os `8` atalhos medidos, *os `7` grupos de funcionalidades *— *e abre no
// `?` da barra (`#ajuda-toggle`) *e no **`F1`**, *que e o atalho do Spotify.*
//
// > ### ***"E o `#2051`: *e e melhor assim: *o menu do topo so existia aos
// > ### pedacos *— *o painel mostra **tudo**, *agrupado, *e num atalho."***
//
// ***E sem menu de aplicacao*** *(`Menu.setApplicationMenu(null)`) *o `?` do
// Electron **desaparece** *— *em vez de ficar la, *vazio, *como estava.*
//
// *E a guarda continua a valer: *este ficheiro **nao** cria menu nativo,
// *e por isso restringir os idiomas **continua** a ser seguro.*
// ===========================================================================
function tirarOMenuNativo() {
  // *Sem menu de aplicacao, o Windows nao desenha nem o `?` nem a barra.*
  Menu.setApplicationMenu(null);
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  saindoDeVerdade = true;
  liberarBloqueioEnergia();
  try { appServer?.closeAllConnections?.(); } catch { /* segue */ }
  appServer?.close();
  encerrarRecursosNativos();
});
