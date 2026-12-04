// Diagnostico: por que a fila persistida nao aparece ao recarregar?
//
// A sonda `fila-arrastar-browser.mjs` grava uma sessao valida em
// `localStorage["roquetify:playback-session"]` e recarrega. A fila continua
// com ZERO linhas. As faixas passam em `validTrack` (tem id, name, creator e
// streamUrl) e ha `currentTrack`, entao `restorePlaybackSession` deveria
// restaurar.
//
// Este script descobre ONDE a cadeia quebra, em vez de eu adivinhar.
//
// Roda com: node sondas/diagnosticar-fila.mjs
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

const porta = 9777;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-diag-'));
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
  const console_ = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.method === 'Runtime.consoleAPICalled') {
      console_.push((m.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') {
      console_.push('EXCECAO: ' + (m.params.exceptionDetails?.exception?.description ?? m.params.exceptionDetails?.text ?? ''));
    }
    if (m.id && pend.has(m.id)) {
      const { res, rej } = pend.get(m.id); pend.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    }
  });
  const enviar = (method, params = {}) => new Promise((res, rej) => {
    const i = id++; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
  });

  await enviar('Page.enable');
  await enviar('Runtime.enable');
  const avaliar = async (expr) => {
    const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) return { __erro: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text };
    return r.result.value;
  };

  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(3500);

  const faixas = [
    { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA' },
    { id: 'sonda:B', name: 'Bravo', creator: 'Banda B', streamUrl: 'audius:sondaB' },
  ];
  const sessao = { currentTrack: faixas[0], queueTracks: faixas, position: 0, volume: 0.8, playbackRate: 1, shuffleEnabled: false, repeatMode: 0, savedAt: Date.now() };

  console.log('=== 1. O que a sessao contem ao ser gravada ===');
  console.log(JSON.stringify(sessao).slice(0, 160));
  console.log();

  await avaliar(`localStorage.setItem('roquetify:playback-session', ${JSON.stringify(JSON.stringify(sessao))})`);

  const lido = await avaliar(`localStorage.getItem('roquetify:playback-session')`);
  console.log('=== 2. O que voltou do localStorage ===');
  console.log(String(lido).slice(0, 160));
  console.log();

  // Recarrega e inspeciona CADA elo da cadeia.
  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(4000);

  console.log('=== 3. Depois de recarregar ===');
  // A expressao fica numa string comum: dentro de template literal, as crases
  // e os `${}` do codigo do navegador quebrariam o arquivo. Foi o que
  // aconteceu na primeira versao.
  const expressao = [
    '(function () {',
    '  var bruto = localStorage.getItem("roquetify:playback-session");',
    '  var parsed = null;',
    '  try { parsed = JSON.parse(bruto); } catch (e) { parsed = null; }',
    '  return {',
    '    sessaoAindaGravada: bruto !== null,',
    '    sessaoTemCurrent: Boolean(parsed && parsed.currentTrack),',
    '    sessaoTemFila: Array.isArray(parsed && parsed.queueTracks) ? parsed.queueTracks.length : "nao e array",',
    '    listaExiste: Boolean(document.getElementById("queue-list")),',
    '    linhas: document.querySelectorAll("#queue-list .queue-item").length,',
    '    itensTexto: Array.prototype.map.call(document.querySelectorAll("#queue-list .queue-item strong"), function (e) { return e.textContent; }),',
    '    estadoVazio: (document.querySelector("#queue-list .empty-state") || {}).textContent || null,',
    '    painelEscondido: document.getElementById("queue-panel") ? document.getElementById("queue-panel").hidden : "sem painel",',
    '    url: location.href,',
    '  };',
    '})()',
  ].join('\n');

  const estado = await avaliar(expressao);

  for (const [k, v] of Object.entries(estado)) {
    console.log(`  ${k.padEnd(22)} = ${JSON.stringify(v)}`);
  }

  console.log();
  console.log('=== 4. Console do navegador (ultimas linhas) ===');
  const relevantes = console_.filter((l) => l && !/DevTools|Autofill|extension/i.test(l)).slice(-12);
  if (relevantes.length) relevantes.forEach((l) => console.log('  ' + String(l).slice(0, 140)));
  else console.log('  (nada)');

  ws.close();
} finally {
  try { chrome.kill(); } catch {}
  try { servidor.kill(); } catch {}
  await ESPERA(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch {}
}
