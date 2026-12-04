/**
 * language: JavaScript (ESM) — o estado do visualizador na vitrine
 * file: sondas/o-estado-do-visualizador.mjs
 *
 * *O print do operador mostra o disco **sem nenhum aro** — *nem o squiggle,
 * nem o anel do espectro.*
 *
 * ***Suspeita: a sonda `todos-os-botoes-ligados-2.mjs` ligou todos os botoes e
 * repôs `6` de `8` — *pode ter deixado o `#vtr-visual-ligar` desligado.***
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
  const o = {};
  const ler = (id) => {
    const b = document.querySelector('#' + id);
    return b ? b.getAttribute('aria-pressed') : 'ausente';
  };
  o.visualLigar = ler('vtr-visual-ligar');
  o.vitrineToggle = ler('vitrine-toggle');
  o.disco = document.body.dataset.disco;
  o.visualizador = document.body.dataset.visualizador;

  const e = globalThis.lerOEqualizador ? globalThis.lerOEqualizador() : null;
  o.eq = e ? { ligado: e.ligado, estilo: e.estilo, forma: e.forma, corte: e.corte } : 'sem ler';

  const c = document.querySelector('#vitrine-visualizador');
  o.canvas = c ? c.width + 'x' + c.height : 'sem canvas';
  o.canvasVisivel = c ? getComputedStyle(c).display : '-';

  // *a capa carregou?*
  const capa = document.querySelector('#vitrine-capa img') || document.querySelector('.vitrine-capa img');
  o.capa = capa ? (capa.naturalWidth + 'x' + capa.naturalHeight) + ' src=' + (capa.currentSrc || capa.src || '').slice(-50) : 'sem img';

  // *quantos pixeis de tinta no canvas*
  let tinta = 0;
  if (c) {
    try {
      const ctx = c.getContext('2d', { willReadFrequently: true });
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 32) tinta++;
    } catch (err) { o.erroCanvas = String(err).slice(0, 80); }
  }
  o.tinta = tinta;

  // *o audio*
  const audio = document.querySelector('#audio-player') || document.querySelector('audio');
  o.audio = audio ? (audio.paused ? 'parado' : 'a tocar') : 'ausente';

  return o;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(70));
  console.log(' O ESTADO DO VISUALIZADOR');
  console.log('='.repeat(70) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  [erro] ' + String(JSON.stringify(r)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  #vtr-visual-ligar ..... ' + v.visualLigar);
  console.log('  #vitrine-toggle ....... ' + v.vitrineToggle);
  console.log('  o disco ............... ' + v.disco);
  console.log('  a visualizacao ........ ' + v.visualizador);
  console.log('  o canvas .............. ' + v.canvas + '  display=' + v.canvasVisivel);
  console.log('  a capa ................ ' + v.capa);
  console.log('  o audio ............... ' + v.audio);
  console.log('  a tinta no canvas ..... ' + v.tinta + ' px');
  console.log('');
  console.log('  o equalizador ......... ' + JSON.stringify(v.eq));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
