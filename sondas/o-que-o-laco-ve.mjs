#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/o-que-o-laco-ve.mjs
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *O estado aplica (`lido.estilo` muda), mas so' o `circular` pinta.*
 *
 * **Esta sonda poe um espião no `desenhar` do laco** — *envolve o
 * `ctx` do canvas com um Proxy e anota TODAS as chamadas de desenho de um
 * quadro.*
 *
 * *Assim se ve':*
 *
 *   1. o laco CHAMOU o `desenhar`? (*ha' `beginPath`?*)
 *   2. quantas operacoes fez?
 *   3. em que coordenadas? (*fora do canvas?*)
 *   4. o `clearRect` aconteceu?
 *
 * *Se o laco chamar e nao pintar, o defeito e' de geometria.
 * Se nao chamar, e' de despacho.*
 */

const FUNCAO = `
async (parametros) => {
  const { estilo, forma, modo } = parametros;
  const log = [];

  const canvas = document.querySelector('#vitrine-visualizador');
  if (!canvas) return { erro: 'sem canvas', log };
  const real = canvas.getContext('2d', { willReadFrequently: true });

  // =====================================================================
  // O ESPIAO — conta e guarda a bounding box
  // =====================================================================
  const conta = {};
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  const anota = (n) => { conta[n] = (conta[n] || 0) + 1; };
  const ve = (x, y) => {
    if (typeof x === 'number' && typeof y === 'number') {
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      if (y < yMin) yMin = y;
      if (y > yMax) yMax = y;
    }
  };

  const espiao = new Proxy(real, {
    get(alvo, prop) {
      const v = alvo[prop];
      if (typeof v === 'function') {
        const nome = String(prop);
        if (nome === 'moveTo' || nome === 'lineTo') {
          return (x, y) => { anota(nome); ve(x, y); return v.call(alvo, x, y); };
        }
        if (nome === 'arc') {
          return (x, y, r, ...resto) => { anota(nome); ve(x - r, y - r); ve(x + r, y + r); return v.call(alvo, x, y, r, ...resto); };
        }
        if (nome === 'fillRect' || nome === 'roundRect' || nome === 'clearRect') {
          return (x, y, w, h) => { anota(nome); ve(x, y); ve(x + w, y + h); return v.call(alvo, x, y, w, h); };
        }
        if (nome === 'bezierCurveTo' || nome === 'quadraticCurveTo') {
          return (...a) => { anota(nome); ve(a[a.length - 2], a[a.length - 1]); return v.apply(alvo, a); };
        }
        return (...a) => { anota(nome); return v.apply(alvo, a); };
      }
      return v;
    },
    set(a, p, val) { a[p] = val; return true; },
  });

  // *Trocar o getContext do canvas para o laco receber o espiao.*
  const original = canvas.getContext;
  canvas.getContext = function (tipo, opts) {
    return tipo === '2d' ? espiao : original.call(this, tipo, opts);
  };

  // aplicar a combinacao
  const definidor = globalThis.definirOEqualizador;
  definidor({ ligado: true, estilo, forma, modo });

  // *Deixar correr 3 quadros — o laco pede um por quadro.*
  await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(ok))));
  await new Promise((ok) => setTimeout(ok, 250));

  // devolver o getContext
  canvas.getContext = original;

  // medir a tinta que ficou
  const img = real.getImageData(0, 0, canvas.width, canvas.height);
  let tinta = 0;
  for (let k = 3; k < img.data.length; k += 4) if (img.data[k] > 32) tinta++;

  return {
    log, conta, tinta,
    bbox: xMin === Infinity ? null : {
      x0: +xMin.toFixed(1), x1: +xMax.toFixed(1),
      y0: +yMin.toFixed(1), y1: +yMax.toFixed(1),
    },
    canvas: { w: canvas.width, h: canvas.height },
  };
}
`;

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

  console.log('='.repeat(84));
  console.log(' O QUE O LACO VE — um espiao no ctx do canvas');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const casos = [
    ['circular', 'barras', 'espelhado'],
    ['normal', 'barras', 'espelhado'],
    ['curva', 'barras', 'espelhado'],
    ['segmentos', 'barras', 'espelhado'],
  ];

  for (const [estilo, forma, modo] of casos) {
    const expr = `(${FUNCAO})(${JSON.stringify({ estilo, forma, modo })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const v = r.result.value;
    const rot = `${estilo}|${forma}|${modo}`;

    console.log('\n  ' + rot);
    if (!v || v.erro) { console.log('    ERRO: ' + (v && v.erro)); continue; }

    console.log('    tinta ......... ' + v.tinta);
    console.log('    chamadas ...... ' + JSON.stringify(v.conta));
    if (v.bbox) {
      console.log('    bounding box .. x ' + v.bbox.x0 + '..' + v.bbox.x1
        + '  y ' + v.bbox.y0 + '..' + v.bbox.y1
        + '   (canvas ' + v.canvas.w + 'x' + v.canvas.h + ')');
    } else {
      console.log('    bounding box .. NENHUMA coordenada registada');
    }
  }

  console.log('\n' + '='.repeat(84));
  console.log(' LEITURA');
  console.log('='.repeat(84));
  console.log('\n  Se o `circular` tiver chamadas e os outros nao, o despacho para');
  console.log('  antes de desenhar.');
  console.log('  Se os outros tiverem chamadas mas a bbox estiver fora do canvas,');
  console.log('  o defeito e de geometria.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
