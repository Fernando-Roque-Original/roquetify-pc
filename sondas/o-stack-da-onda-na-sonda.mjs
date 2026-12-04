/**
 * language: JavaScript (ESM) — o stack do `circular|onda` na SONDA
 * file: sondas/o-stack-da-onda-na-sonda.mjs
 *
 * ===========================================================================
 * O QUE NAO FECHA
 * ===========================================================================
 * *A sonda `os-seis-modos-em-png.mjs` chama `des.desenhar` **uma vez**, com o
 * `circular|onda`, e o PNG mostra **barras radiais com uma cunha**.*
 *
 * *Eu mudei a L2233 (o squiggle) e depois o `resting` — **e a imagem nao
 * mudou**.*
 *
 * > ### ***«Ou a minha mudanca nao corre, ou quem desenha nao e' a L2233.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — o stack de cada `stroke`, no mesmo canvas da sonda
 * ===========================================================================
 * *Sem vitrine, sem runtime, sem `desenharOHalo`.* *So' o `desenhar`.*
 *
 * *E, para cada traco, o numero de pontos e o raio — *para se ver qual e' o das
 * barras e qual e' o da onda.*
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
  const cx = LADO / 2, cy = LADO / 2;

  const tracos = [];
  let raios = [];
  let centroX = null, centroY = null;
  let arco = null;

  const espiao = new Proxy(ctx, {
    get(alvo, prop) {
      if (prop === 'beginPath') return () => { raios = []; return alvo.beginPath(); };
      if (prop === 'moveTo' || prop === 'lineTo') {
        return (x, y) => {
          raios.push(Math.round(Math.hypot(x - cx, y - cy)));
          return alvo[prop](x, y);
        };
      }
      if (prop === 'arc') {
        return (x, y, r, a0, a1, ac) => {
          arco = r;
          raios.push(Math.round(Math.hypot(x - cx, y - cy)));
          return alvo.arc(x, y, r, a0, a1, ac);
        };
      }
      if (prop === 'stroke') {
        return () => {
          const util = raios.filter((x) => x > 0);
          tracos.push({
            largura: +alvo.lineWidth.toFixed(2),
            alfa: +alvo.globalAlpha.toFixed(2),
            raioMin: util.length ? Math.min(...util) : null,
            raioMax: util.length ? Math.max(...util) : null,
            pontos: util.length,
            arco,
            stack: (new Error()).stack.split('\\n').slice(1, 4).join(' | '),
          });
          return alvo.stroke();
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
    forma: 'onda', estilo: 'circular', fase: 0.4, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0.3, bater: 0.4,
    limpar: true, ladoDoAro: 264, corte: 'serra',
  });

  c.remove();
  return tracos;
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(82));
  console.log(' O STACK DO `circular|onda` NA SONDA');
  console.log('='.repeat(82));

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

  console.log('\n  ' + v.length + ' traco(s):\n');
  for (const t of v) {
    console.log('  largura ' + t.largura + '  alfa ' + t.alfa
      + '  raio ' + t.raioMin + '..' + t.raioMax
      + '  (' + t.pontos + ' pontos'
      + (t.arco ? ', arc r=' + t.arco.toFixed(1) : '') + ')');
    console.log('    ' + (t.stack || 'sem stack').slice(0, 160));
    console.log('');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
