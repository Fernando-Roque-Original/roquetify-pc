#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da RESOLUCAO das barras
 * file: sondas/quantas-barras-cabem-no-anel.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * *O `radial` do `AudioVisualKit` tem:*
 *
 *     let n = min(76, max(24, count))
 *
 * *O nosso tem `n = alturas.length`, e o app entrega **48** bandas.*
 *
 * ***Nao e' falta de dados: e' resolucao de DESENHO.*** *Dá para desenhar
 * 76 barras a partir das mesmas 48 bandas, interpolando.*
 *
 * ===========================================================================
 * O QUE ISTO MUDA, em numeros
 * ===========================================================================
 * Com mais barras e o mesmo passo:
 *
 *     a barra fica MAIS FINA   (`passo * 0.7` com `passo` menor)
 *     e o anel fica MAIS DENSO
 *
 * *Mas tambem:* **o halo tem de caber no passo, e o passo encolhe** — *logo o
 * halo maximo encolhe com ele, e o brilho perde-se.*
 *
 * **E' isso que esta sonda vai medir:** *o que se ganha e o que se perde ao
 * passar de 48 para 76.*
 *
 * *Uma nota: o `desenhar` recebe `alturas`, e o `n` e' `alturas.length`. Para
 * desenhar 76 barras sem mentir nas bandas, o caminho e' **interpolar** — mas
 * isso muda a funcao, nao a sonda.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, casos, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = { piso: mod.PISO_DO_RAIO, casos: [] };

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    // *Para cada um dos n raios, a distancia maxima com tinta.*
    const n = caso.alturas.length;
    const raios = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 2;
      let maxR = 0;
      for (let d = 1; d < lado / 2; d++) {
        const x = Math.round(cx + Math.cos(a) * d);
        const y = Math.round(cy + Math.sin(a) * d);
        if (x < 0 || y < 0 || x >= lado || y >= lado) break;
        if (px[(y * lado + x) * 4 + 3] > 32) maxR = d;
      }
      raios.push(maxR);
    }

    // *Sectores de 2,5 graus: 144 no total — fino o bastante para 76 barras.*
    const SECTORES = 144;
    const comTinta = new Set();
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (px[(y * lado + x) * 4 + 3] <= 32) continue;
        let ang = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
        if (ang < 0) ang += 360;
        comTinta.add(Math.floor(ang / (360 / SECTORES)));
      }
    }

    let tinta = 0;
    for (let k = 3; k < px.length; k += 4) if (px[k] > 32) tinta++;

    const m = mod.geometriaDoAnel(lado, lado, n);
    r.casos.push({
      nome: caso.nome,
      n,
      tinta,
      sectoresComTinta: comTinta.size,
      passo: +m.passo.toFixed(2),
      larguraBarra: +m.larguraBarra.toFixed(2),
      raioMin: Math.min(...raios),
      raioMax: Math.max(...raios),
      percurso: Math.max(...raios) - Math.min(...raios),
    });
  }

  return r;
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

// *Interpola `n` bandas para `m` — o caminho para desenhar mais barras sem mentir nos dados.*
function interpolar(base, m) {
  const n = base.length;
  const out = [];
  for (let k = 0; k < m; k++) {
    const t = (k / m) * n;
    const i0 = Math.floor(t) % n;
    const i1 = (i0 + 1) % n;
    const f = t - Math.floor(t);
    out.push(base[i0] * (1 - f) + base[i1] * f);
  }
  return out;
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const LADO = 480;

  console.log('='.repeat(84));
  console.log(' QUANTAS BARRAS CABEM NO ANEL — 48 contra 64 contra 76');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const base48 = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));

  const casos = [
    { nome: 'AGORA · 48 bandas', alturas: base48 },
    { nome: '64 barras (interp.)', alturas: interpolar(base48, 64) },
    { nome: '76 barras (interp.)', alturas: interpolar(base48, 76) },
    { nome: '96 barras (interp.)', alturas: interpolar(base48, 96) },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, casos, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  piso: ' + v.piso);
  console.log('\n  %-22s %5s %8s %8s %9s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(22) + 'n'.padStart(5) + 'tinta'.padStart(8)
    + 'passo'.padStart(8) + 'largura'.padStart(9) + 'sect/144'.padStart(9));
  console.log('  ' + '-'.repeat(66));

  for (const x of v.casos) {
    console.log('  ' + x.nome.padEnd(22)
      + String(x.n).padStart(5)
      + String(x.tinta).padStart(8)
      + String(x.passo).padStart(8)
      + String(x.larguraBarra).padStart(9)
      + String(x.sectoresComTinta).padStart(9));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' O QUE SE GANHA E O QUE SE PERDE');
  console.log('='.repeat(84));
  const a = v.casos[0];
  const b = v.casos.find((x) => x.n === 76);
  if (a && b) {
    console.log('\n  48 -> 76 barras:');
    console.log('    o passo ..... ' + a.passo + ' -> ' + b.passo
      + '  (' + Math.round(100 * (b.passo - a.passo) / a.passo) + ' %)');
    console.log('    a largura ... ' + a.larguraBarra + ' -> ' + b.larguraBarra
      + '  (' + Math.round(100 * (b.larguraBarra - a.larguraBarra) / a.larguraBarra) + ' %)');
    console.log('    a tinta ..... ' + a.tinta + ' -> ' + b.tinta
      + '  (' + Math.round(100 * (b.tinta - a.tinta) / a.tinta) + ' %)');
    console.log('    o percurso .. ' + a.percurso + ' -> ' + b.percurso + ' px');
    console.log('\n  >>> as barras ficam ' + Math.round(100 * (1 - b.larguraBarra / a.larguraBarra))
      + ' % mais finas — *e o halo encolhe com elas.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
