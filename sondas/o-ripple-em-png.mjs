/**
 * language: JavaScript (ESM) — o RIPPLE em PNG
 * file: sondas/o-ripple-em-png.mjs
 *
 * ===========================================================================
 * PORQUE UMA SONDA PROPRIA
 * ===========================================================================
 * *O `os-seis-modos-em-png.mjs` desenha **uma vez** por modo, e com
 * `batida: 0.3`.* *O ripple exige `batida > 0,55` e precisa de **varios
 * quadros** — *um anel nasce num instante e leva `1,1 s` a viajar.*
 *
 * ***Logo o print dos seis modos nunca vai mostrar o ripple.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 *   *desenha `22` quadros com a batida a pulsar (`0,9` cada `4` quadros)*
 *   *no fim, grava o canvas em PNG*
 *
 * *E mede: os `arc` do ripple, o numero de aneis vivos, e o raio de cada um.*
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
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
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

  let ultimos = [];
  for (let q = 0; q < 22; q++) {
    const arcs = [];
    const espiao = new Proxy(ctx, {
      get(alvo, prop) {
        if (prop === 'arc') {
          return (x, y, r, a0, a1, ac) => {
            if (r > 50) arcs.push(+r.toFixed(1));
            return alvo.arc(x, y, r, a0, a1, ac);
          };
        }
        const v = alvo[prop];
        if (typeof v === 'function') return v.bind(alvo);
        return v;
      },
      set(alvo, prop, val) { alvo[prop] = val; return true; },
    });
    des.desenhar(espiao, {
      alturas, largura: LADO, altura: LADO,
      forma: 'onda', estilo: 'curva', fase: 0.2, cor: '#ffd200',
      tocando: 1, continuo: false,
      batida: (q % 5 === 0 ? 0.95 : 0.15), bater: 0.3,
      limpar: true, ladoDoAro: 264, corte: 'serra',
    });
    ultimos = arcs;
    await esperar(70);
  }

  const png = c.toDataURL('image/png');
  c.remove();
  return { aneis: ultimos, png: png.slice(png.indexOf(',') + 1) };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(70));
  console.log(' O RIPPLE EM PNG — 22 quadros com batidas');
  console.log('='.repeat(70));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || !v.png) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  os aneis vivos no ultimo quadro ... ' + JSON.stringify(v.aneis));
  console.log('  o numero de aneis ................. ' + v.aneis.length);

  const fs = await import('node:fs');
  const caminho = 'backups/analise-visual/RIPPLE-curva-onda.png';
  fs.writeFileSync(caminho, Buffer.from(v.png, 'base64'));
  console.log('\n  o print .......................... ' + caminho);
  console.log('  o tamanho ........................ '
    + (fs.statSync(caminho).size / 1024).toFixed(1) + ' KB');

  if (v.aneis.length >= 2) {
    console.log('\n  >>> ' + v.aneis.length + ' ANEIS a viajar em simultaneo.');
  } else if (v.aneis.length === 1) {
    console.log('\n  >>> 1 anel — *poucos.*');
  } else {
    console.log('\n  >>> NENHUM anel.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
