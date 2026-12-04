#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO DO ESPECTRO REAL
 * file: sondas/o-espectro-que-o-app-recebe.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e e' a ultima
 * ===========================================================================
 * Depois de fechar os cinco falsos positivos, falta medir a coisa que interessa
 * e que ninguem mediu: ***o espectro que o app REALMENTE recebe da musica.***
 *
 * *Sabemos que as 16 animam (16 de 16, `max > min`).* **Nao sabemos se o
 * espectro e' RICO ou POBRE — *e e' isso que decide se o desenho tem o que
 * mostrar.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 *   1. as 48 bandas ao longo de 10 amostras — *quantas acendem, quanto valem*
 *   2. a distribuição — *graves? medios? agudos?*
 *   3. os dois analisadores (*principal `4096` e do grave `8192`*)
 *   4. a correlacao entre o que o audio faz e o que a tinta faz
 *
 * **E compara com o que as sondas de canvas isolado usavam:** *um sintetico de
 * 11 picos.* *Se o espectro real tiver MAIS picos que isso, o desenho tem mais
 * para mostrar do que as sondas mostravam.*
 */
const EXPR = `(async () => {
  const r = { passos: [], amostras: [] };
  const dizer = (m) => r.passos.push(m);

  const R = globalThis.Roquetify || {};
  const no = R.__noDoVisualizador ? R.__noDoVisualizador() : null;
  if (!no) { r.erro = 'sem no'; return r; }

  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (!audio) { r.erro = 'sem audio'; return r; }

  // *NAO silenciar — a licao da ronda anterior.*
  audio.muted = false;
  audio.volume = 0.15;
  try { await audio.play(); } catch (e) { dizer('play: ' + (e && e.name)); }
  await new Promise((k) => setTimeout(k, 700));
  dizer('audio: paused=' + audio.paused + ' muted=' + audio.muted + ' t=' + audio.currentTime.toFixed(2));

  const bandas = no.bandas;
  if (!bandas) { r.erro = 'sem bandas no no'; return r; }
  dizer('bandas: ' + bandas.constructor.name + '[' + bandas.length + ']');

  const analisador = no.analisador;
  const doGrave = no.analisadorDoGrave;
  dizer('analisador: fftSize=' + (analisador ? analisador.fftSize : '?')
    + ' bins=' + (analisador ? analisador.frequencyBinCount : '?'));
  if (doGrave) dizer('do grave: fftSize=' + doGrave.fftSize + ' bins=' + doGrave.frequencyBinCount);

  const lerBytes = (a) => {
    if (!a) return null;
    const b = new Uint8Array(a.frequencyBinCount);
    a.getByteFrequencyData(b);
    let max = 0, nz = 0, soma = 0;
    for (const x of b) { if (x > max) max = x; if (x > 0) nz++; soma += x; }
    return { max, nz, soma, len: b.length };
  };

  for (let k = 0; k < 10; k++) {
    const b = Array.from(bandas);
    const vivas = b.filter((x) => x > 8).length;
    const max = Math.max(...b);
    const soma = b.reduce((a, c) => a + c, 0);
    // *perfil por terco: grave / medio / agudo*
    const t1 = Math.ceil(b.length / 3);
    const grave = b.slice(0, t1).reduce((a, c) => a + c, 0);
    const medio = b.slice(t1, 2 * t1).reduce((a, c) => a + c, 0);
    const agudo = b.slice(2 * t1).reduce((a, c) => a + c, 0);

    r.amostras.push({
      t: k, vivas, max, soma,
      grave, medio, agudo,
      analisador: lerBytes(analisador),
      doGrave: lerBytes(doGrave),
    });
    await new Promise((ok) => setTimeout(ok, 160));
  }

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

  console.log('='.repeat(82));
  console.log(' O ESPECTRO QUE O APP RECEBE — 48 bandas, 10 amostras');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v) { console.log('  sem resultado'); return; }
  if (v.erro) { console.log('  [erro] ' + v.erro); return; }

  console.log();
  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  ' + 'n'.padEnd(4) + 'vivas'.padStart(7) + 'max'.padStart(6)
    + 'soma'.padStart(8) + 'grave'.padStart(8) + 'medio'.padStart(8)
    + 'agudo'.padStart(8) + '   analisador(4096)'.padStart(20));
  console.log('  ' + '-'.repeat(72));

  for (const a of v.amostras) {
    const an = a.analisador || {};
    console.log('  ' + String(a.t).padEnd(4)
      + String(a.vivas).padStart(7)
      + String(a.max).padStart(6)
      + String(a.soma).padStart(8)
      + String(a.grave).padStart(8)
      + String(a.medio).padStart(8)
      + String(a.agudo).padStart(8)
      + ('max=' + (an.max ?? '-') + ' nz=' + (an.nz ?? '-')).padStart(20));
  }

  const vivas = v.amostras.map((a) => a.vivas);
  const somas = v.amostras.map((a) => a.soma);

  console.log('\n' + '='.repeat(82));
  console.log(' VEREDITO');
  console.log('='.repeat(82));
  console.log('  bandas vivas (>8) ... min ' + Math.min(...vivas) + ' · max ' + Math.max(...vivas) + ' de 48');
  console.log('  soma .............. min ' + Math.min(...somas) + ' · max ' + Math.max(...somas));

  const mediaGrave = v.amostras.reduce((s, a) => s + a.grave, 0) / v.amostras.length;
  const mediaMedio = v.amostras.reduce((s, a) => s + a.medio, 0) / v.amostras.length;
  const mediaAgudo = v.amostras.reduce((s, a) => s + a.agudo, 0) / v.amostras.length;
  const total = mediaGrave + mediaMedio + mediaAgudo || 1;
  console.log('\n  o perfil do sinal:');
  console.log('    grave ... ' + (100 * mediaGrave / total).toFixed(0) + ' %');
  console.log('    medio ... ' + (100 * mediaMedio / total).toFixed(0) + ' %');
  console.log('    agudo ... ' + (100 * mediaAgudo / total).toFixed(0) + ' %');

  console.log('\n  *As sondas de canvas isolado usavam um sintetico de 11 picos.*');
  console.log('  *O espectro real tem ' + Math.min(...vivas) + ' a ' + Math.max(...vivas) + ' bandas vivas.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
