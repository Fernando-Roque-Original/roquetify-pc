/**
 * language: JavaScript (ESM) — quem e' o amarelo e quem e' o verde
 * file: sondas/o-amarelo-e-o-verde.mjs
 *
 * ===========================================================================
 * A CACA, e o que ja' se sabe
 * ===========================================================================
 * *O `2-circular-onda.png` mostra **dois** aneis:*
 *
 *     um **verde-ondulado** a' volta da capa   .. *o `squiggle` corrigido*
 *     um **amarelo liso** na borda do canvas   .. *um intruso*
 *
 * *E a sonda `quem-desenha-a-237.mjs` encontrou **um** `moveTo` a `234` — *e
 * nenhum `lineTo` a esse raio.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — separa por COR
 * ===========================================================================
 * *Para cada raio (`0..237`), conta:*
 *
 *     os pixeis **amarelos**  (o canal `R` alto, o `B` baixo)
 *     os pixeis **verdes**    (o `G` alto, o `R` baixo)
 *
 * ***Assim ve-se a que raio vive cada um, sem ambiguidade.***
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

  const c = document.createElement('canvas');
  c.width = LADO; c.height = LADO;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  des.desenhar(ctx, {
    alturas, largura: LADO, altura: LADO,
    forma: 'onda', estilo: 'circular', fase: 0, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0, bater: 0,
    limpar: true, ladoDoAro: 264, corte: 'serra',
  });

  const img = ctx.getImageData(0, 0, LADO, LADO);
  const px = img.data;
  const cx = LADO / 2, cy = LADO / 2;

  const amarelo = new Map();
  const verde = new Map();
  let outros = 0;

  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const i = (y * LADO + x) * 4;
      if (px[i + 3] <= 32) continue;
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const raio = Math.round(Math.hypot(x - cx, y - cy));
      // *amarelo: R alto, B baixo*
      if (r > 150 && b < 100) {
        amarelo.set(raio, (amarelo.get(raio) || 0) + 1);
      } else if (g > 80 && r < 120) {
        verde.set(raio, (verde.get(raio) || 0) + 1);
      } else {
        outros++;
      }
    }
  }

  const resumir = (mapa) => {
    const entradas = [...mapa.entries()];
    if (!entradas.length) return { min: null, max: null, total: 0 };
    const raios = entradas.map(([r]) => r);
    return {
      min: Math.min(...raios), max: Math.max(...raios),
      total: entradas.reduce((a, [, n]) => a + n, 0),
      pico: entradas.sort((a, b) => b[1] - a[1])[0][0],
    };
  };

  c.remove();
  return { amarelo: resumir(amarelo), verde: resumir(verde), outros };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(72));
  console.log(' O AMARELO E O VERDE — a que raio vive cada um');
  console.log('='.repeat(72));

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

  for (const [nome, x] of [['AMARELO', v.amarelo], ['VERDE', v.verde]]) {
    console.log('\n  ' + nome + ':');
    if (x.min === null) { console.log('    (nenhum)'); continue; }
    console.log('    o raio de ' + x.min + ' a ' + x.max + ' px');
    console.log('    o pico .... ' + x.pico + ' px');
    console.log('    o total ... ' + x.total + ' px');
  }
  console.log('\n  os outros (nem amarelo nem verde) .. ' + v.outros + ' px');

  console.log('\n' + '='.repeat(72));
  console.log(' A LEITURA');
  console.log('='.repeat(72));
  console.log('\n  *O `squiggle` corrigido devia estar a `143` e ser VERDE (o `pincelDaOnda`).*');
  if (v.amarelo.min !== null && v.amarelo.max > 200) {
    console.log('\n  >>> O AMARELO vai ate\' ' + v.amarelo.max + ' px — *e\' o anel intruso.*');
    console.log('      *A cor CHEIA (`#ffd200`) e o raio do canvas: *e\' um traco que');
    console.log('      nao passa pelo `pincelDaOnda`.*');
  }
  if (v.verde.min !== null) {
    console.log('\n  o VERDE vive de ' + v.verde.min + ' a ' + v.verde.max + ' px.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
