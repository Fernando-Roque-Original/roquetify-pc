/**
 * language: JavaScript (ESM) — os aneis do RIPPLE aparecem e viajam?
 * file: sondas/o-ripple-viaja.mjs
 *
 * ===========================================================================
 * O QUE FOI DESENHADO
 * ===========================================================================
 * *No `desenharCurvaEmAnel`, quando `tocando` e o `batida` passa de `0,55`:*
 *
 *     um anel nasce (`aneisDoRipple.push({ nascido: agora })`)
 *     cada anel viaja `raioCapa` + `idade * 260 px/s`
 *     e desvanece em `1,1 s`
 *
 * *O estado vive num modulo (`aneisDoRipple`), logo **chamadas sucessivas
 * acumulam aneis** — *e e' isso que se vai provar.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Chama o `desenhar` em `16` quadros seguidos com `batida` a `0,9`, e regista:*
 *
 *     os `arc` (o ripple) e o raio de cada um
 *
 *     *se houver varios raios diferentes, os aneis VIAJAM*
 *     *se houver um raio so', so' ha' um anel*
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

  const quadros = [];
  for (let q = 0; q < 16; q++) {
    const arcs = [];
    const espiao = new Proxy(ctx, {
      get(alvo, prop) {
        if (prop === 'arc') {
          return (x, y, r, a0, a1, ac) => {
            arcs.push(+r.toFixed(1));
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
      forma: 'onda', estilo: 'curva', fase: 0, cor: '#ffd200',
      tocando: 1, continuo: false, batida: (q % 4 === 0 ? 0.9 : 0.2), bater: 0.3,
      limpar: true, ladoDoAro: 264, corte: 'serra',
    });
    quadros.push(arcs);
    await esperar(90);
  }

  c.remove();
  return {
    ripple: des.RIPPLE,
    quadros: quadros.map((a) => a.slice(0, 8)),
    totais: quadros.map((a) => a.length),
  };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' OS ANEIS DO RIPPLE — aparecem e viajam?');
  console.log('='.repeat(74));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || !v.quadros) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  a configuracao ... ' + JSON.stringify(v.ripple));
  console.log('\n  os `arc` (o ripple) por quadro:');
  for (let k = 0; k < v.quadros.length; k++) {
    console.log('    q' + String(k).padStart(2, '0') + '  ' + v.totais[k] + ' arcs  '
      + JSON.stringify(v.quadros[k]));
  }

  const comArc = v.totais.filter((x) => x > 0).length;
  const todosRaios = new Set(v.quadros.flat());

  console.log('\n' + '='.repeat(74));
  console.log('\n  os quadros com aneis ....... ' + comArc + ' de ' + v.totais.length);
  console.log('  os raios distintos ......... ' + todosRaios.size);

  if (todosRaios.size >= 3) {
    console.log('\n  >>> O RIPPLE VIAJA: *os aneis aparecem em raios diferentes.*');
  } else if (todosRaios.size > 0) {
    console.log('\n  >>> So\\ um raio — *os aneis nao acumulam.*');
  } else {
    console.log('\n  >>> NENHUM anel desenhado.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
