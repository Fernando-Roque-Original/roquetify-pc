/**
 * language: JavaScript (ESM) — com musica, o `curva|onda` desenha?
 * file: sondas/o-curva-onda-com-musica-de-novo.mjs
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.erro(new Error(JSON.stringify(m.error))); else p.ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar, alvo };
}

const FUNCAO = `
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const r = { passos: [] };
  const dizer = (m) => r.passos.push(m);

  // *abrir a vitrine*
  const v = document.querySelector('#vitrine');
  const aberta = () => (v ? (v.open === true || (!v.hasAttribute('hidden') && v.offsetWidth > 0)) : false);
  if (v && !aberta()) {
    const t = document.querySelector('#vitrine-toggle');
    if (t) { t.click(); await esperar(700); }
  }

  // *arrancar o audio*
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio) {
    audio.loop = true; audio.volume = 0.05;
    try { audio.muted = false; await audio.play(); } catch (e) { dizer('play recusado: ' + e.message); }
  }
  await esperar(2000);

  dizer('a vitrine .......... ' + aberta());
  dizer('o audio ............. ' + (audio ? (audio.paused ? 'PARADO' : 'a tocar') : 'ausente'));
  dizer('o equalizador ....... ' + JSON.stringify(globalThis.lerOEqualizador ? globalThis.lerOEqualizador() : {}));

  const c = document.querySelector('#vitrine-visualizador');
  if (!c) { r.erro = 'sem canvas'; return r; }
  dizer('o canvas ............ ' + c.width + 'x' + c.height);

  const ctx = c.getContext('2d', { willReadFrequently: true });
  const amostras = [];
  for (let k = 0; k < 6; k++) {
    try {
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let tinta = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 32) tinta++;
      amostras.push(tinta);
    } catch (e) { amostras.push(-1); }
    await esperar(180);
  }
  dizer('a tinta em 6 quadros  ' + amostras.join('  '));
  r.amostras = amostras;
  return r;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(70));
  console.log(' O `curva|onda` COM MUSICA — a tinta aparece?');
  console.log('='.repeat(70) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  [erro] ' + String(JSON.stringify(v)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  for (const p of v.passos) console.log('  ' + p);

  const max = Math.max(...(v.amostras || [0]));
  console.log('\n' + '='.repeat(70));
  console.log('  a tinta maxima .... ' + max + ' px');
  if (max > 100) console.log('  >>> DESENHA com musica.');
  else console.log('  >>> NAO desenha — *mesmo com o audio a tocar.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
