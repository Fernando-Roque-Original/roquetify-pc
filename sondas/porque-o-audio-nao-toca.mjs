#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-o-audio-nao-toca.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * A sonda `as-16-no-app-a-correr.mjs` reporta `audio: tocando=false`.
 *
 * *E sem audio a tocar o `AnalyserNode` devolve zeros — *o `temSinal` e' falso
 * em todas as bandas, e o desenho nao pinta nada.*
 *
 * **As 16 darem `tinta 0` nao e' defeito do desenho: e' nao haver som.**
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Verifica as TRES condicoes que o Chrome exige para um `<audio>` tocar:
 *
 *   1. ha' um `src` com bytes? (o `readyState` diz)
 *   2. o `play()` devolveu promessa cumprida ou erro?
 *   3. o `AudioContext` esta' `running`?
 *
 * *E tenta as duas curas conhecidas:*
 *
 *   A) um gesto do usuario (um `click` sintetico) antes do `play()`
 *   B) o `AudioContext.resume()`
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('4173')) || pag[0];
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0; const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const { ok, erro } = pend.get(m.id); pend.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error))); else ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq; pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar };
}

const EXPR = `(async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!audio) { r.erro = 'sem <audio>'; return r; }
  dizer('audio encontrado: ' + audio.tagName + ' id=' + (audio.id || '(sem id)'));

  // (1) o src tem bytes?
  const temSrc = !!(audio.src && audio.src.length > 10);
  dizer('src: ' + (temSrc ? audio.src.slice(0, 40) + '...' : 'VAZIO'));
  dizer('readyState: ' + audio.readyState + '  (4 = HAVE_ENOUGH_DATA)');
  dizer('networkState: ' + audio.networkState);
  dizer('paused: ' + audio.paused + '  muted: ' + audio.muted + '  volume: ' + audio.volume);

  // (2) um gesto do usuario — o Chrome exige para o autoplay
  try {
    const btn = document.querySelector('#vitrine-toggle') || document.body;
    btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    dizer('gesto sintetico: disparado');
  } catch (e) { dizer('gesto falhou: ' + (e && e.message)); }

  // (3) o AudioContext
  const R = globalThis.Roquetify || {};
  const vis = R.visualizador || {};
  const no = R.__noDoVisualizador;
  let ctxAudio = null;
  if (no && no.ctx) ctxAudio = no.ctx;
  else if (no && no.contexto) ctxAudio = no.contexto;
  else if (vis.ctx) ctxAudio = vis.ctx;
  dizer('AudioContext: ' + (ctxAudio ? ctxAudio.state : 'nao encontrado'));
  if (ctxAudio && ctxAudio.state !== 'running') {
    try { await ctxAudio.resume(); dizer('resume(): ' + ctxAudio.state); }
    catch (e) { dizer('resume falhou: ' + (e && e.message)); }
  }

  // (4) tentar o play, com o erro a' vista
  try {
    await audio.play();
    dizer('play(): OK  paused=' + audio.paused);
  } catch (e) {
    dizer('play() FALHOU: ' + (e && e.name) + ' — ' + (e && e.message));
  }

  // (5) esperar e confirmar
  await new Promise((k) => setTimeout(k, 900));
  dizer('depois de 900ms: paused=' + audio.paused + ' currentTime=' + audio.currentTime.toFixed(2));
  if (ctxAudio) dizer('AudioContext agora: ' + ctxAudio.state);

  // (6) o analisador tem dados?
  if (no) {
    dizer('no do visualizador: ' + Object.keys(no).join(','));
    const buf = no.bytes || no.dados;
    if (buf && buf.length) {
      let max = 0, nz = 0;
      for (const b of buf) { if (b > max) max = b; if (b > 0) nz++; }
      dizer('espectro: max=' + max + '  bandas nao-zero=' + nz + ' de ' + buf.length);
    } else {
      dizer('espectro: sem buffer');
    }
  }

  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' PORQUE O AUDIO NAO TOCA — as tres condicoes do Chrome');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (v.erro) { console.log('\n  [erro] ' + v.erro); return; }

  console.log('\n  --- os passos ---');
  for (const p of v.passos) console.log('    ' + p);

  console.log('\n' + '='.repeat(78));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
