// language: JavaScript — o localStorage sobrevive a um reload NESTA pagina?
//
// `achar-quem-apaga-a-fila.mjs` deu "nenhuma escrita registrada" e a chave
// apagada. Se o app tivesse apagado, a instrumentacao teria pego.
//
// Antes de acusar o app, testo a hipotese mais simples e mais provavel de eu
// ter errado: **o proprio `localStorage` nao persiste entre os `Page.navigate`
// desta sonda**. Se for isso, o "defeito" e artefato do meu metodo — e eu
// quase reportei um bug inexistente.
//
// Roda com: node sondas/testar-persistencia-localstorage.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const ESPERA = (ms) => new Promise((r) => setTimeout(r, ms));

const navegador = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
].find((p) => existsSync(p));

const porta = 9884;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-persist-'));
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

  console.log('='.repeat(76));
  console.log('A. Uma chave INVENTADA sobrevive ao reload?');
  console.log('='.repeat(76));

  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(3500);

  console.log('  origem: ' + await avaliar('location.origin'));
  await avaliar('localStorage.setItem("__sonda_teste__", "vivo")');
  console.log('  gravado   : ' + JSON.stringify(await avaliar('localStorage.getItem("__sonda_teste__")')));

  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(3500);
  const depois = await avaliar('localStorage.getItem("__sonda_teste__")');
  console.log('  apos reload: ' + JSON.stringify(depois));
  console.log();
  const persiste = depois === 'vivo';
  console.log('  ==> ' + (persiste
    ? 'O localStorage PERSISTE. Entao o app realmente apaga a sessao.'
    : 'O localStorage NAO persiste nesta sonda. O "defeito" era artefato do metodo.'));
  console.log();

  // ---------------------------------------------------------------------
  // B. E a chave da sessao, com o CONTEUDO real?
  // ---------------------------------------------------------------------
  console.log('='.repeat(76));
  console.log('B. A chave da sessao, gravada no formato que o app espera');
  console.log('='.repeat(76));

  const sessao = {
    version: 1,
    currentTrack: { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA' },
    queueTracks: [
      { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA' },
      { id: 'sonda:B', name: 'Bravo', creator: 'Banda B', streamUrl: 'audius:sondaB' },
    ],
    position: 0, volume: 0.8, playbackRate: 1,
    shuffleEnabled: false, repeatMode: 0, savedAt: Date.now(),
  };
  await avaliar(`localStorage.setItem("roquetify:playback-session", ${JSON.stringify(JSON.stringify(sessao))})`);
  const gravado = await avaliar('localStorage.getItem("roquetify:playback-session")');
  console.log('  gravado    : ' + (gravado ? 'SIM (' + String(gravado).length + ' bytes)' : 'NAO'));

  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(4000);
  const lido = await avaliar('localStorage.getItem("roquetify:playback-session")');
  let p = null; try { p = JSON.parse(lido); } catch {}
  console.log('  apos reload: ' + (lido ? 'SIM  currentTrack=' + (p?.currentTrack ? 'SIM' : 'NAO') + '  fila=' + (p?.queueTracks?.length ?? 0) : 'APAGADO'));

  await avaliar('document.getElementById("queue-toggle").click()');
  await ESPERA(700);
  const c = await avaliar([
    '(function () { return {',
    '  linhas: document.querySelectorAll("#queue-list .queue-item").length,',
    '  vazio: Boolean(document.querySelector("#queue-list .empty-state")),',
    '}; })()',
  ].join('\n'));
  console.log('  painel     : linhas=' + c.linhas + '  estadoVazio=' + c.vazio);

  ws.close();
} finally {
  try { chrome.kill(); } catch {}
  try { servidor.kill(); } catch {}
  await ESPERA(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch {}
}
