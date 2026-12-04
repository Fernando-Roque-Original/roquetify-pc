/**
 * language: JavaScript (ESM) — QUEM desenha a 237 px no `circular|onda`?
 * file: sondas/quem-desenha-a-237.mjs
 *
 * ===========================================================================
 * O QUE SE SABE
 * ===========================================================================
 *     a minha correccao poe `m.meio = 143` (L1969)
 *     o `desenhar` usa `m.meio` (L2147 e L2203)
 *
 * ***E a tinta continua a chegar a `234..237 px`.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — espia CADA primitiva de caminho
 * ===========================================================================
 * *Regista o raio de cada `moveTo`, `lineTo` e `arc` (visto do centro):*
 *
 *     **se houver chamadas a `~237`**, *quem as faz e' o culpado*
 *     **se todas forem a `~143`**, *a tinta a `237` vem de outro sitio —
 *      *um `fill`, um `rect`, ou o `clip` da capa*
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
  const cx = LADO / 2, cy = LADO / 2;

  const c = document.createElement('canvas');
  c.width = LADO; c.height = LADO;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // *os raios de cada primitiva, agrupados por metodo*
  const raios = new Map();
  const regista = (metodo, x, y) => {
    const r = Math.round(Math.hypot(x - cx, y - cy));
    if (!raios.has(metodo)) raios.set(metodo, new Map());
    const m = raios.get(metodo);
    m.set(r, (m.get(r) || 0) + 1);
  };

  const espiao = new Proxy(ctx, {
    get(alvo, prop) {
      if (prop === 'moveTo' || prop === 'lineTo') {
        return (x, y) => { regista(prop, x, y); return alvo[prop](x, y); };
      }
      if (prop === 'arc') {
        return (x, y, r, a0, a1, ac) => {
          regista('arc', x, y);
          return alvo.arc(x, y, r, a0, a1, ac);
        };
      }
      if (prop === 'rect' || prop === 'fillRect') {
        return (...a) => { regista(prop, a[0], a[1]); return alvo[prop](...a); };
      }
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) { alvo[prop] = val; return true; },
  });

  des.desenhar(espiao, {
    alturas, largura: LADO, altura: LADO,
    forma: 'onda', estilo: 'circular', fase: 0, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0, bater: 0,
    limpar: true, ladoDoAro: 264, corte: 'serra',
  });

  const saida = {};
  for (const [metodo, mapa] of raios) {
    const entradas = [...mapa.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    saida[metodo] = entradas;
  }
  c.remove();
  return saida;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' QUEM DESENHA A 237? — o raio de cada primitiva');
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

  for (const [metodo, entradas] of Object.entries(v)) {
    console.log('\n  ' + metodo + ':');
    for (const [raio, n] of entradas) {
      console.log('    raio ' + String(raio).padStart(4) + ' px   ×' + n);
    }
  }

  console.log('\n' + '='.repeat(74));
  const tudo = Object.values(v).flat().map(([r2]) => r2);
  const temGrande = tudo.some((r2) => r2 > 200);
  console.log('\n  ha raios acima de 200 px: ' + (temGrande ? 'SIM' : 'NAO'));
  if (!temGrande) {
    console.log('\n  >>> TODAS as primitivas estao a `~143`.');
    console.log('      *A tinta a `237` NAO vem de um caminho — *vem de um `fill`');
    console.log('      ou de um `clip` da capa.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
