/**
 * language: JavaScript (ESM) — o raio real do anel do `circular|onda`
 * file: sondas/o-raio-do-anel-da-onda.mjs
 *
 * ===========================================================================
 * A CONTA E O RESULTADO NAO BATEM
 * ===========================================================================
 * *A minha correccao punha:*
 *
 *     `m.meio = ladoDoAro/2 + m.amplitude + m.espessura/2 + 7,6`
 *             `= 132 + 2,28 + 1,43 + 7,6 = ** 143,3 **`
 *
 * ***E a auditoria mostra a tinta na faixa 8 de 12 — *que da' `158`.***
 *
 * > ### ***«A mudanca funcionou e o numero nao e' o que eu previ. *Devo dize-lo,
 * > ### nao esconde-lo.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — o raio, e nao uma faixa
 * ===========================================================================
 * *Para `720` angulos: o raio da tinta mais afastada e da mais proxima.*
 *
 *     **se as duas derem `~143`** ... *a conta esta' certa e a faixa mentiu*
 *     **se derem `~158`** ........... *ha' outro termo na conta*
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
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const LADO = 475;
  const alturas = new Array(48).fill(0.5);

  const medir = (ladoDoAro) => {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    des.desenhar(ctx, {
      alturas, largura: LADO, altura: LADO,
      forma: 'onda', estilo: 'circular', fase: 0, cor: '#ffd200',
      tocando: 1, continuo: true, batida: 0, bater: 0,
      limpar: true, ladoDoAro, corte: 'serra',
    });
    const img = ctx.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    const cx = LADO / 2, cy = LADO / 2;
    const raios = [];
    for (let k = 0; k < 720; k++) {
      const a = (k / 720) * Math.PI * 2;
      let longe = 0, perto = 0;
      for (let rr = 4; rr < LADO / 2; rr++) {
        const x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr);
        if (x < 0 || y < 0 || x >= LADO || y >= LADO) break;
        if (px[(y * LADO + x) * 4 + 3] > 32) {
          if (!perto) perto = rr;
          longe = rr;
        }
      }
      if (longe) raios.push({ longe, perto });
    }
    c.remove();
    if (!raios.length) return { erro: 'sem tinta' };
    return {
      longeMin: Math.min(...raios.map((r) => r.longe)),
      longeMax: Math.max(...raios.map((r) => r.longe)),
      pertoMin: Math.min(...raios.map((r) => r.perto)),
      pertoMax: Math.max(...raios.map((r) => r.perto)),
    };
  };

  const g = des.geometriaDoAnel(LADO, LADO, 48, 264, 'serra');
  return {
    comAro: medir(264),
    semAro: medir(0),
    // *o que a conta preve*
    previsto: {
      meio: 264 / 2 + 2.28 + 2.85 / 2 + 7.6,
    },
  };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' O RAIO REAL DO ANEL DA ONDA');
  console.log('='.repeat(74));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  a conta preve `meio` = ' + v.previsto.meio.toFixed(1) + ' px');
  console.log('');
  for (const [nome, x] of [['COM aro', v.comAro], ['SEM aro', v.semAro]]) {
    console.log('  ' + nome + ':');
    if (x.erro) { console.log('    ' + x.erro); continue; }
    console.log('    a tinta mais LONGE ... ' + x.longeMin + ' a ' + x.longeMax + ' px');
    console.log('    a tinta mais PERTO ... ' + x.pertoMin + ' a ' + x.pertoMax + ' px');
  }

  console.log('\n' + '='.repeat(74));
  const medio = (v.comAro.longeMin + v.comAro.longeMax) / 2;
  console.log('\n  o raio medio com aro .... ' + medio.toFixed(0) + ' px');
  console.log('  a conta previa .......... ' + v.previsto.meio.toFixed(0) + ' px');
  console.log('  a diferenca ............. ' + (medio - v.previsto.meio).toFixed(0) + ' px');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
