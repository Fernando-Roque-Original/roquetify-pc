/**
 * language: JavaScript (ESM) — o BASS BOOST faz a onda tremer?
 * file: sondas/o-bass-boost-treme.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR PEDIU, e o que falta provar
 * ===========================================================================
 * > ### ***"adicione um glow um halo e um bassboosted (*quando a batida
 * > ### tocar ele tremer)"***
 *
 * *Ja' medido (`a-auditoria-dos-outros-modos.mjs`):*
 *
 *     `circular|onda` ... 23.706 px · **`3` tracos** · **`2` gradientes**
 *     as larguras ....... `["10.3", "4.1", "2.8"]`  <- *o glow, o halo e a linha*
 *
 * ***Falta o BASS BOOST.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — o raio com e sem batida
 * ===========================================================================
 * *Desenha o `circular|onda` com `bater: 0` e com `bater: 1`, e mede:*
 *
 *     o raio MAXIMO da tinta     <- *o bass boost ABRE a coroa*
 *     o numero de tracos
 *     o brilho medio             <- *a linha ACENDE com a batida*
 *
 * ***Se o raio maximo subir, o bass boost funciona.***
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
  const alturas = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const medir = (bater) => {
    const c = document.createElement('canvas');
    c.width = LADO; c.height = LADO;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    des.desenhar(ctx, {
      alturas, largura: LADO, altura: LADO,
      forma: 'onda', estilo: 'circular', fase: 0, cor: '#ffd200',
      tocando: 1, continuo: true, batida: bater, bater,
      limpar: true, ladoDoAro: 264, corte: 'serra',
    });
    const img = ctx.getImageData(0, 0, LADO, LADO);
    const px = img.data;
    const cx = LADO / 2, cy = LADO / 2;
    let raioMax = 0, tinta = 0, brilho = 0;
    for (let y = 0; y < LADO; y++) {
      for (let x = 0; x < LADO; x++) {
        const i = (y * LADO + x) * 4;
        if (px[i + 3] <= 32) continue;
        tinta++;
        const d = Math.hypot(x - cx, y - cy);
        if (d > raioMax) raioMax = d;
        brilho += px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1;
      }
    }
    c.remove();
    return {
      bater,
      raioMax: +raioMax.toFixed(1),
      tinta,
      brilhoMedio: tinta ? +(brilho / tinta).toFixed(0) : 0,
    };
  };

  return [medir(0), medir(0.4), medir(1)];
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(70));
  console.log(' O BASS BOOST FAZ A ONDA TREMER?');
  console.log('='.repeat(70));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  %-8s %10s %9s %12s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'bater'.padEnd(8) + 'raio max'.padStart(10)
    + 'tinta'.padStart(9) + 'brilho'.padStart(12));
  console.log('  ' + '-'.repeat(42));
  for (const x of v) {
    console.log('  ' + String(x.bater).padEnd(8)
      + String(x.raioMax).padStart(10)
      + String(x.tinta).padStart(9)
      + String(x.brilhoMedio).padStart(12));
  }

  console.log('\n' + '='.repeat(70));
  const sem = v[0], com = v[2];
  const subiu = com.raioMax - sem.raioMax;
  console.log('\n  o raio maximo sem batida .... ' + sem.raioMax + ' px');
  console.log('  o raio maximo a batida cheia  ' + com.raioMax + ' px');
  console.log('  a diferenca ................. ' + (subiu > 0 ? '+' : '') + subiu.toFixed(1) + ' px');
  console.log('  (a previsao era `52 x 0,18 = 9,4 px`)');

  if (subiu > 3) {
    console.log('\n  >>> O BASS BOOST FUNCIONA: *a coroa abre com a batida.*');
  } else {
    console.log('\n  >>> O BASS BOOST NAO ABRE A COROA — *verificar o `bater`.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
