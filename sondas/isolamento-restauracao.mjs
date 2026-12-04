// language: JavaScript — por que a fila gravada nao aparece, isolado
//
// A sonda de arrastar grava a sessao e recarrega, mas a fila continua vazia
// MESMO com o painel aberto. Duas hipoteses:
//
//   H1 — o app grava por cima da sessao entre a gravacao e o reload
//   H2 — o `restorePlaybackSession` nao roda, ou sai cedo
//
// Este script distingue as duas lendo o `localStorage` nos TRES momentos:
// antes de gravar, logo apos gravar, e depois do reload.
//
// Roda com: node sondas/isolamento-restauracao.mjs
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
const porta = 9842;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-iso-'));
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

  const resumo = (rotulo, valor) => {
    let p = null;
    try { p = JSON.parse(valor); } catch { /* nao era json */ }
    const temCurrent = Boolean(p && p.currentTrack);
    const n = Array.isArray(p?.queueTracks) ? p.queueTracks.length : 0;
    console.log(`  ${rotulo.padEnd(28)} currentTrack=${temCurrent ? 'SIM' : 'NAO'}  fila=${n}`);
    return { temCurrent, n };
  };

  // ---------------------------------------------------------------------
  // 1. Boot limpo
  // ---------------------------------------------------------------------
  console.log('[*] navegando para o app...');
  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(4000);

  console.log();
  console.log('=== LOCALSTORAGE, PASSO A PASSO ===');
  resumo('1. boot limpo', await avaliar('localStorage.getItem("roquetify:playback-session")'));

  // ---------------------------------------------------------------------
  // 2. Grava a sessao
  // ---------------------------------------------------------------------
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
  const depoisDeGravar = resumo('2. logo apos gravar', await avaliar('localStorage.getItem("roquetify:playback-session")'));

  // ---------------------------------------------------------------------
  // 3. Recarrega IMEDIATAMENTE (sem esperar)
  // ---------------------------------------------------------------------
  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(4500);
  const depoisDoReload = resumo('3. apos o reload', await avaliar('localStorage.getItem("roquetify:playback-session")'));

  // ---------------------------------------------------------------------
  // 4. Abre o painel e conta
  // ---------------------------------------------------------------------
  await avaliar('document.getElementById("queue-toggle").click()');
  await ESPERA(700);
  const contagem = await avaliar([
    '(function () {',
    '  return {',
    '    painelAberto: !document.getElementById("queue-panel").hidden,',
    '    linhas: document.querySelectorAll("#queue-list .queue-item").length,',
    '    estadoVazio: Boolean(document.querySelector("#queue-list .empty-state")),',
    '  };',
    '})()',
  ].join('\n'));

  console.log();
  console.log('  painel aberto  : ' + contagem.painelAberto);
  console.log('  linhas na fila : ' + contagem.linhas);
  console.log('  estado vazio   : ' + contagem.estadoVazio);

  console.log();
  console.log('='.repeat(78));
  console.log('DIAGNOSTICO');
  console.log('='.repeat(78));
  console.log();
  if (!depoisDeGravar.temCurrent) {
    console.log('  A gravacao da sonda NAO chegou ao localStorage. Problema na sonda.');
  } else if (!depoisDoReload.temCurrent) {
    console.log('  A sonda GRAVOU e o app APAGOU antes do reload.');
    console.log('  ==> H1 CONFIRMADA: o app grava a sessao vazia por cima da do usuario.');
    console.log('      Este e um defeito REAL: a fila persistida e perdida.');
  } else if (contagem.linhas < 2) {
    console.log('  A sessao SOBREVIVEU ao reload mas a fila nao apareceu.');
    console.log('  ==> H2 CONFIRMADA: `restorePlaybackSession` nao restaurou');
    console.log('      (ou restaurou e o `renderQueue` nao desenhou).');
  } else {
    console.log('  A fila restaurou corretamente. A sonda de arrastar tem outro problema.');
  }

  ws.close();
} finally {
  try { chrome.kill(); } catch {}
  try { servidor.kill(); } catch {}
  await ESPERA(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch {}
}
