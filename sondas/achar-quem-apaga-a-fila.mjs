// language: JavaScript — QUEM apaga a fila persistida?
//
// `isolamento-restauracao.mjs` provou o defeito:
//
//   1. boot limpo          currentTrack=NAO  fila=0
//   2. logo apos gravar    currentTrack=SIM  fila=2   <- gravado certo
//   3. apos o reload       currentTrack=NAO  fila=0   <- APAGADO
//
// O app tem 17 chamadas de `savePlaybackSession()` em app.js. Qualquer uma
// disparada antes de a restauracao terminar destroi a fila do usuario.
//
// Este script intercepta `localStorage.setItem` ANTES do app carregar e
// registra a PILHA de cada escrita na chave da sessao. Assim o culpado e
// identificado por evidencia, nao por eliminacao.
//
// Roda com: node sondas/achar-quem-apaga-a-fila.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const CHROMES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
];
const navegador = CHROMES.find((p) => existsSync(p));
const porta = 9863;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-quem-'));
const servidor = spawn(process.execPath, ['server.mjs'], { cwd: APP, stdio: 'ignore' });
await ESPERA(3000);

const chrome = spawn(navegador, [
  `--remote-debugging-port=${porta}`, `--user-data-dir=${perfil}`,
  '--headless=new', '--no-first-run', '--disable-gpu', '--mute-audio', 'about:blank',
], { stdio: 'ignore' });

try {
  let alvo;
  for (let i = 0; i < 40 && !alvo; i += 1) {
    try {
      const lista = await (await fetch(`http://127.0.0.1:${porta}/json/list`)).json();
      alvo = lista.find((a) => a.type === 'page' && a.webSocketDebuggerUrl);
    } catch { /* subindo */ }
    if (!alvo) await ESPERA(250);
  }

  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });

  let id = 1;
  const pend = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) {
      const { res, rej } = pend.get(m.id); pend.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    }
  });
  const enviar = (method, params = {}) => new Promise((res, rej) => {
    const i = id++; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
  });

  await enviar('Runtime.enable');
  await enviar('Page.enable');

  const avaliar = async (expr) => {
    const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) return { __erro: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text };
    return r.result.value;
  };

  // ---------------------------------------------------------------------
  // INSTRUMENTACAO: interceptar setItem ANTES de qualquer script do app
  // ---------------------------------------------------------------------
  // `Page.addScriptToEvaluateOnNewDocument` roda antes de cada documento,
  // entao o gancho existe antes do primeiro import do app.
  const gancho = [
    '(function () {',
    '  var CHAVE = "roquetify:playback-session";',
    '  window.__escritasDaSessao = [];',
    '  var original = Storage.prototype.setItem;',
    '  Storage.prototype.setItem = function (chave, valor) {',
    '    if (chave === CHAVE) {',
    '      var fila = 0, tem = false;',
    '      try { var p = JSON.parse(valor); tem = Boolean(p && p.currentTrack); fila = Array.isArray(p && p.queueTracks) ? p.queueTracks.length : 0; } catch (e) {}',
    '      var pilha = (new Error()).stack || "";',
    '      window.__escritasDaSessao.push({',
    '        quando: Date.now(),',
    '        currentTrack: tem,',
    '        fila: fila,',
    '        pilha: pilha.split("\\n").slice(1, 5).map(function (l) { return l.trim(); }),',
    '      });',
    '    }',
    '    return original.call(this, chave, valor);',
    '  };',
    '})()',
  ].join('\n');

  await enviar('Page.addScriptToEvaluateOnNewDocument', { source: gancho });

  console.log('[*] navegando com a instrumentacao ativa...');
  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(4000);

  // Grava a sessao do usuario — a instrumentacao vai registrar TODA escrita
  // seguinte, inclusive a que apagar.
  const faixas = [
    { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA' },
    { id: 'sonda:B', name: 'Bravo', creator: 'Banda B', streamUrl: 'audius:sondaB' },
  ];
  const sessao = {
    currentTrack: faixas[0], queueTracks: faixas,
    position: 0, volume: 0.8, playbackRate: 1,
    shuffleEnabled: false, repeatMode: 0, savedAt: Date.now(),
  };
  await avaliar(`localStorage.setItem("roquetify:playback-session", ${JSON.stringify(JSON.stringify(sessao))})`);

  console.log('[*] sessao do usuario gravada. Recarregando...');
  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(5000);

  const escritas = await avaliar('window.__escritasDaSessao || []');
  const final = await avaliar('localStorage.getItem("roquetify:playback-session")');

  console.log();
  console.log('='.repeat(78));
  console.log('TODAS AS ESCRITAS NA CHAVE DA SESSAO');
  console.log('='.repeat(78));
  console.log();

  if (!Array.isArray(escritas) || !escritas.length) {
    console.log('  (nenhuma escrita registrada)');
  } else {
    escritas.forEach((e, i) => {
      const marca = e.currentTrack ? '  ' : 'APAGA';
      console.log(`  ${String(i + 1).padStart(2)}. [${marca}] currentTrack=${e.currentTrack ? 'SIM' : 'NÃO'} fila=${e.fila}`);
      for (const p of e.pilha ?? []) console.log('        ' + String(p).slice(0, 110));
      console.log();
    });
  }

  let p = null;
  try { p = JSON.parse(final); } catch { /* vazio */ }
  const n = Array.isArray(p?.queueTracks) ? p.queueTracks.length : 0;
  console.log('  ESTADO FINAL: currentTrack=' + (p?.currentTrack ? 'SIM' : 'NAO') + '  fila=' + n);

  ws.close();
} finally {
  try { chrome.kill(); } catch {}
  try { servidor.kill(); } catch {}
  await ESPERA(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch {}
}
