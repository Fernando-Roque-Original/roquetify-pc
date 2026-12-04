#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda das BANDAS QUE DAO ZERO
 * file: sondas/quais-bandas-dao-zero-no-app.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR PROVOU
 * ===========================================================================
 *     as 48 bandas a 0,5 ....... `210°` de `360°` com tinta
 *     com 12 bandas a ZERO ..... `153°`          *(-57°)*
 *     com 24 bandas a ZERO ..... ` 84°`          *(-126°)*
 *
 * ***Uma banda muda apaga o seu sector inteiro do anel.***
 *
 * ===========================================================================
 * E O PRINT DO OPERADOR MOSTRAVA DOIS ARCOS
 * ===========================================================================
 *     espectro: **33 de 48** bandas vivas
 *
 * *Faltam 15. E o anel mostrou dois arcos separados — *o tamanho do vazio bate
 * com 15 barras.*
 *
 * ===========================================================================
 * A PERGUNTA QUE ESTA SONDA RESPONDE
 * ===========================================================================
 * ***As bandas que dao ZERO sao um bloco contiguo, ou estao espalhadas?***
 *
 *   - **contiguas** ..... *o sinal nao tem energia naquela faixa de Hz*
 *   - **espalhadas** .... *e' ruido de quantizacao, e a cura e' outra*
 *
 * *E em que faixa de Hz caem?* **As altas costumam ter menos energia.**
 */
const EXPR = `(async () => {
  const r = { passos: [], amostras: [] };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const fn = R.__noDoVisualizador;
  if (typeof fn !== 'function') { r.erro = 'sem __noDoVisualizador'; return r; }

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio) {
    // *A licao da ronda 6: muted = true mata o espectro.*
    audio.muted = false;
    audio.volume = 0.15;
    try { await audio.play(); } catch (e) { dizer('play: ' + (e && e.name)); }
    await new Promise((k) => setTimeout(k, 700));
    dizer('audio: paused=' + audio.paused + ' muted=' + audio.muted);
  }

  const no = fn();
  if (!no || !no.bandas) { r.erro = 'sem bandas'; return r; }
  dizer('bandas: ' + no.bandas.constructor.name + '[' + no.bandas.length + ']');

  const N = no.bandas.length;
  for (let t = 0; t < 12; t++) {
    const b = Array.from(no.bandas);
    const zeros = [];
    for (let i = 0; i < N; i++) if (b[i] === 0) zeros.push(i);
    r.amostras.push({
      t,
      zeros,
      vivas: N - zeros.length,
      max: Math.max(...b),
      soma: b.reduce((a, c) => a + c, 0),
    });
    await new Promise((k) => setTimeout(k, 160));
  }

  return r;
})()`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730')) || pag[0];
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
  return { ws, enviar, alvo };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(80));
  console.log(' QUAIS BANDAS DAO ZERO NO APP — contiguas ou espalhadas?');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 60));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  %-4s %7s %8s %10s  %s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 't'.padEnd(4) + 'vivas'.padStart(8) + 'max'.padStart(8)
    + 'soma'.padStart(10) + '  os indices a zero');
  console.log('  ' + '-'.repeat(76));

  for (const a of v.amostras) {
    const lista = a.zeros.length
      ? (a.zeros.length <= 12 ? a.zeros.join(',') : a.zeros.slice(0, 6).join(',') + '…+' + (a.zeros.length - 6))
      : '(nenhum)';
    console.log('  ' + String(a.t).padEnd(4)
      + String(a.vivas).padStart(8)
      + String(a.max).padStart(8)
      + String(a.soma).padStart(10)
      + '  ' + lista);
  }

  // *analise: sao contiguas?*
  console.log('\n' + '='.repeat(80));
  console.log(' A ANALISE');
  console.log('='.repeat(80));

  // *juntar todos os zeros que apareceram*
  const todos = new Set();
  for (const a of v.amostras) for (const z of a.zeros) todos.add(z);
  const ordenados = [...todos].sort((x, y) => x - y);

  console.log('\n  indices que deram zero em ALGUMA amostra: ' + ordenados.length);
  if (ordenados.length) {
    console.log('  ' + ordenados.join(','));
    // *contar os grupos contiguos*
    let grupos = 0;
    for (let k = 0; k < ordenados.length; k++) {
      if (k === 0 || ordenados[k] !== ordenados[k - 1] + 1) grupos++;
    }
    console.log('\n  grupos contiguos: ' + grupos);
    console.log('  o primeiro: ' + ordenados[0] + '  o ultimo: ' + ordenados[ordenados.length - 1]);

    // *em que faixa de Hz caem?*
    const HZ_MIN = 40, HZ_MAX = 16000, N = 48;
    const razao = Math.pow(HZ_MAX / HZ_MIN, 1 / N);
    const hz = ordenados.map((i) => Math.round(HZ_MIN * Math.pow(razao, i)));
    console.log('\n  a faixa de Hz: ' + hz[0] + ' Hz .. ' + hz[hz.length - 1] + ' Hz');

    if (grupos === 1) {
      console.log('\n  >>> SAO CONTIGUAS: *um bloco de faixa de Hz sem energia.*');
      console.log('      *A cura e\' o desenho nao abrir buraco — *e nao o sinal.*');
    } else {
      console.log('\n  >>> ESTAO ESPALHADAS em ' + grupos + ' grupos.');
      console.log('      *E\' ruido de quantizacao em varias faixas.*');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
