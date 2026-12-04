/**
 * language: JavaScript (ESM) — o `--pulso` oscila?
 * file: sondas/o-pulso-oscila.mjs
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
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  if (audio && audio.paused) {
    audio.loop = true; audio.muted = false; audio.volume = 0.1;
    try { await audio.play(); } catch (e) { /* ignora */ }
  }
  await esperar(600);

  const aro = document.querySelector('.vitrine-capa-aro');
  if (!aro) return { erro: 'sem .vitrine-capa-aro' };

  const valores = [];
  for (let k = 0; k < 30; k++) {
    const cru = aro.style.getPropertyValue('--pulso');
    const v = parseFloat(cru);
    valores.push(Number.isFinite(v) ? +v.toFixed(4) : 1);
    await esperar(80);
  }
  return {
    audio: audio ? (audio.paused ? 'PARADO' : 'a tocar') : 'ausente',
    valores,
    min: Math.min(...valores),
    max: Math.max(...valores),
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(72));
  console.log(' O `--pulso` OSCILA? — 30 amostras em 2,4 s');
  console.log('='.repeat(72) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro || !v.valores) {
    console.log('  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o audio .......... ' + v.audio);
  console.log('  as 30 amostras ...');
  console.log('    ' + v.valores.map((x) => x.toFixed(3)).join('  '));
  console.log('');
  console.log('  o minimo ......... ' + v.min.toFixed(4));
  console.log('  o maximo ......... ' + v.max.toFixed(4));
  console.log('  a variacao ....... ' + ((v.max - v.min) * 100).toFixed(1) + ' %');
  console.log('  em pixeis ........ ' + ((v.max - v.min) * 263).toFixed(0) + ' px (o disco tem 263)');

  console.log('\n' + '='.repeat(72));
  const mm = (v.max - v.min) * 100;
  if (mm > 4) {
    console.log('  >>> O DISCO DA BATIDA: *o pulso variou ' + mm.toFixed(1) + ' %.*');
  } else if (v.max > 1.01) {
    console.log('  >>> O pulso MEXE mas pouco (' + mm.toFixed(1) + ' %) — *talvez o `batida` esteja baixo.*');
  } else {
    console.log('  >>> O PULSO NAO MEXE.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
