#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/o-audio-toca-com-a-flag.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * `porque-o-audio-nao-toca.mjs` reportou:
 *
 *     play() FALHOU: NotAllowedError — the user didn't interact first
 *
 * *E depois de reiniciar o Chrome com `--autoplay-policy=no-user-gesture-
 * required`, a sonda ficou PRESA.* **O `play()` com o blob nao resolve nem
 * rejeita — fica pendente.**
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Um teste minimo, com `Promise.race` para nao travar:*
 *
 *   1. cria um `<audio>` NOVO (sem tocar no do app)
 *   2. alimenta-o com um WAV sintetico
 *   3. chama `play()` com um limite de tempo
 *   4. reporta o que aconteceu
 *
 * **Se o `<audio>` novo tocar, o problema e' do `<audio>` do app.**
 * *Se nao tocar, e' do ambiente — e a medicao no headless nao serve para audio.*
 */

const EXPR = `(async () => {
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);
  const comLimite = (p, ms) => Promise.race([
    p, new Promise((ok) => setTimeout(() => ok('TIMEOUT'), ms)),
  ]);

  dizer('autoplay policy: ' + (navigator.userActivation
    ? ('ja ativou=' + navigator.userActivation.hasBeenActive)
    : 'sem navigator.userActivation'));

  // um audio NOVO
  const a = document.createElement('audio');
  dizer('audio novo criado');
  a.muted = false;   // *com som: o autoplay e' mais restrito, e e' o caso real*
  a.volume = 0.02;

  // WAV sintetico
  const taxa = 44100, seg = 1, n = taxa * seg;
  const buf = new ArrayBuffer(44 + n * 2);
  const dv = new DataView(buf);
  const txt = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  txt(0, 'RIFF'); dv.setUint32(4, 36 + n * 2, true); txt(8, 'WAVE');
  txt(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
  dv.setUint16(22, 1, true); dv.setUint32(24, taxa, true);
  dv.setUint32(28, taxa * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  txt(36, 'data'); dv.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) {
    const v = 0.3 * Math.sin(2 * Math.PI * 220 * (i / taxa));
    dv.setInt16(44 + i * 2, v * 32767, true);
  }
  a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  document.body.appendChild(a);
  dizer('src blob: ' + a.src.slice(0, 40));

  // esperar o readyState
  const pronto = await comLimite(new Promise((ok) => {
    if (a.readyState >= 3) return ok('ja pronto');
    a.oncanplaythrough = () => ok('canplaythrough');
    a.onerror = () => ok('ERRO: ' + (a.error && a.error.code));
    setTimeout(() => ok('readyState=' + a.readyState), 3000);
  }), 4000);
  dizer('prontidao: ' + pronto);

  // o play, com limite
  const res = await comLimite(a.play().then(() => 'OK').catch((e) => 'FALHOU: ' + e.name), 5000);
  dizer('play(): ' + res);

  await new Promise((k) => setTimeout(k, 600));
  dizer('paused=' + a.paused + ' currentTime=' + a.currentTime.toFixed(3));

  // o AudioContext
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    const c = new AC();
    dizer('AudioContext novo: ' + c.state);
    const res2 = await comLimite(c.resume().then(() => 'OK').catch((e) => 'FALHOU: ' + e.name), 3000);
    dizer('resume(): ' + res2 + ' -> ' + c.state);
    c.close();
  } catch (e) {
    dizer('AudioContext falhou: ' + (e && e.name));
  }

  a.remove();
  return r;
})()`;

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

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' O AUDIO TOCA COM A FLAG? — teste minimo, com limite de tempo');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 25000,
  });
  const v = r.result.value;

  if (!v) { console.log('\n  sem resultado'); return; }
  console.log('\n  --- passos ---');
  for (const p of v.passos) console.log('    ' + p);

  console.log('\n' + '='.repeat(78));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
