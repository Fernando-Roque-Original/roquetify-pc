/**
 * language: JavaScript (ESM) — o arco do `curva|barras|continuo` em PNG
 * file: sondas/o-arco-em-png.mjs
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

  const c = document.createElement('canvas');
  c.width = LADO; c.height = LADO;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  let tracos = 0;
  const espiao = new Proxy(ctx, {
    get(alvo, prop) {
      if (prop === 'stroke') return () => { tracos++; return alvo.stroke(); };
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) { alvo[prop] = val; return true; },
  });

  const desenhadas = des.desenhar(espiao, {
    alturas, largura: LADO, altura: LADO,
    forma: 'barras', estilo: 'curva', fase: 0.4, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0.4, bater: 0.4,
    limpar: true, ladoDoAro: 264, corte: 'serra',
  });

  const img = ctx.getImageData(0, 0, LADO, LADO);
  let tinta = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] > 32) tinta++;

  const png = c.toDataURL('image/png');
  c.remove();
  return { desenhadas, tracos, tinta, png: png.slice(png.indexOf(',') + 1) };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');

  console.log('='.repeat(70));
  console.log(' O ARCO DO `curva|barras|continuo`');
  console.log('='.repeat(70) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || !v.png) {
    console.log('  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o `desenhar` devolveu ..... ' + v.desenhadas);
  console.log('  os `stroke` .............. ' + v.tracos);
  console.log('  a tinta .................. ' + v.tinta + ' px');

  const fs = await import('node:fs');
  const caminho = 'backups/analise-visual/ARCO-curva-barras.png';
  fs.writeFileSync(caminho, Buffer.from(v.png, 'base64'));
  console.log('\n  o print .................. ' + caminho);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
