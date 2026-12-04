// language: JavaScript — captura o ERRO que aborta o boot do app
//
// `diagnosticar-fila.mjs` mostrou:
//   - a sessao gravada estava correta
//   - depois de recarregar, `currentTrack` virou null e a fila virou []
//   - `estadoVazio = null`  <- o `renderQueue()` NUNCA rodou
//
// `estadoVazio` nulo e o sinal mais forte: `renderQueue()` ou nao foi chamado,
// ou parou antes de escrever. Como `restorePlaybackSession()` termina com
// `renderQueue()`, a conclusao provavel e que **o boot abortou antes disso**.
//
// Esta sonda escuta `Runtime.exceptionThrown` e os erros de console para
// capturar a excecao REAL, em vez de eu inferir pela ausencia de efeito.
//
// Roda com: node sondas/capturar-erro-do-boot.mjs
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
const porta = 9821;
const perfil = mkdtempSync(join(tmpdir(), 'roquetify-boot-'));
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
  const erros = [];
  const logs = [];

  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);

    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      erros.push({
        texto: d?.exception?.description ?? d?.text ?? '(sem descricao)',
        linha: d?.lineNumber,
        url: d?.url,
        pilha: (d?.stackTrace?.callFrames ?? []).slice(0, 6).map((f) => `${f.functionName || '(anonimo)'} @ ${String(f.url).split('/').pop()}:${f.lineNumber + 1}`),
      });
    }
    if (m.method === 'Runtime.consoleAPICalled' && (m.params.type === 'error' || m.params.type === 'warning')) {
      logs.push(m.params.type + ': ' + (m.params.args ?? []).map((a) => a.value ?? a.description ?? '').join(' '));
    }
    if (m.method === 'Log.entryAdded') {
      const t = m.params.entry;
      if (t.level === 'error') logs.push('log: ' + t.text + (t.url ? ' @ ' + t.url.split('/').pop() + ':' + t.lineNumber : ''));
    }

    if (m.id && pend.has(m.id)) {
      const { res, rej } = pend.get(m.id); pend.delete(m.id);
      m.error ? rej(new Error(m.error.message)) : res(m.result);
    }
  });

  const enviar = (method, params = {}) => new Promise((res, rej) => {
    const i = id++; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params }));
  });

  await enviar('Runtime.enable');
  await enviar('Log.enable');
  await enviar('Page.enable');

  const avaliar = async (expr) => {
    const r = await enviar('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) return { __erro: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text };
    return r.result.value;
  };

  console.log('[*] carregando o app limpo (sem sessao gravada)...');
  await enviar('Page.navigate', { url: 'http://127.0.0.1:4173/' });
  await ESPERA(5000);

  console.log();
  console.log('='.repeat(78));
  console.log('BOOT LIMPO — erros capturados');
  console.log('='.repeat(78));
  console.log();

  if (erros.length === 0) console.log('  (nenhuma excecao)');
  for (const e of erros) {
    console.log('  EXCECAO: ' + String(e.texto).split('\n')[0].slice(0, 130));
    console.log('    em ' + String(e.url ?? '?').split('/').pop() + ':' + (e.linha ?? '?'));
    for (const p of e.pilha) console.log('      ' + p);
    console.log();
  }

  if (logs.length) {
    console.log('  mensagens de erro/aviso:');
    for (const l of [...new Set(logs)].slice(0, 10)) console.log('    ' + l.slice(0, 130));
    console.log();
  }

  // Confere se a funcao `renderQueue` chegou a rodar, pelo efeito colateral:
  // sem fila, ela escreve o estado vazio.
  const saudavel = await avaliar([
    '(function () {',
    '  return {',
    '    listaExiste: Boolean(document.getElementById("queue-list")),',
    '    filhosDentroDaLista: document.getElementById("queue-list") ? document.getElementById("queue-list").children.length : -1,',
    '    estadoVazio: Boolean(document.querySelector("#queue-list .empty-state")),',
    '    appMontou: Boolean(document.querySelector("#player-dock")),',
    '  };',
    '})()',
  ].join('\n'));

  console.log('  estado do boot:');
  for (const [k, v] of Object.entries(saudavel ?? {})) console.log(`    ${k.padEnd(22)} = ${JSON.stringify(v)}`);
  console.log();
  console.log('  LEITURA: se `filhosDentroDaLista` for 0 e `estadoVazio` for false,');
  console.log('  o boot parou ANTES de chamar `renderQueue()`.');

  ws.close();
} finally {
  try { chrome.kill(); } catch {}
  try { servidor.kill(); } catch {}
  await ESPERA(400);
  try { rmSync(perfil, { recursive: true, force: true }); } catch {}
}
