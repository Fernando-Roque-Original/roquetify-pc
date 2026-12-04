#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do CAMINHO da barra muda
 * file: sondas/porque-a-barra-muda-nao-muda.mjs
 *
 * ===========================================================================
 * O QUE ACONTECEU
 * ===========================================================================
 * *Alterei o `circular` para desenhar `m.amplitude` quando a banda e' muda:*
 *
 *     ? (temSinal
 *         ? Math.max(m.amplitude, ...)
 *         : m.amplitude)          // <- ** novo **
 *
 * *E a sonda deu **exactamente os mesmos numeros**: `153°` e `84°`.*
 *
 * > ### ***"Uma correccao que nao chega ao sitio de uso nao e' uma
 * > ### correccao."***
 *
 * ---------------------------------------------------------------------------
 * AS TRES CAUSAS POSSIVEIS
 * ---------------------------------------------------------------------------
 *   (a) o `temSinal` **nao** e' falso quando a banda e' `0`
 *   (b) o `comprimento` **nao** e' o que decide a tinta — *outra coisa corta antes*
 *   (c) o ficheiro servido **nao tem** a alteracao
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Desenha com uma banda a zero e **espia o `ctx`** — *poe um `Proxy` e conta
 * quantos `stroke()` sao feitos.*
 *
 * ***Se forem os mesmos `144` com e sem zeros, o laco corre nas 48 — e o
 * defeito esta' no comprimento. Se forem menos, o laco salta-as.***
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, casos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = { casos: [], temALetra: false };

  // *o ficheiro servido tem a minha alteracao?*
  try {
    const txt = await fetch('./src/visualizador-desenho.mjs?bust=' + Date.now()).then((x) => x.text());
    r.temALetra = txt.includes('A BARRA MUDA DESENHA O PISO');
    r.temONovo = txt.includes(': m.amplitude)');
  } catch (e) { r.temALetra = 'erro: ' + (e && e.message); }

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const real = c.getContext('2d', { willReadFrequently: true });

    let strokes = 0;
    const espiao = new Proxy(real, {
      get(alvo, prop) {
        if (prop === 'stroke') return () => { strokes++; return alvo.stroke(); };
        const v = alvo[prop];
        if (typeof v === 'function') return v.bind(alvo);
        return v;
      },
      set(alvo, prop, val) { alvo[prop] = val; return true; },
    });

    mod.desenhar(espiao, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    // *e a tinta, medida no real*
    const img = real.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;
    const g = mod.geometriaDoAnel(lado, lado, caso.alturas.length);
    const raio = g.r0 + g.curso * 0.5;
    let comTinta = 0;
    for (let grau = 0; grau < 360; grau++) {
      const a = (grau * Math.PI) / 180 - Math.PI / 2;
      const x = Math.round(cx + Math.cos(a) * raio);
      const y = Math.round(cy + Math.sin(a) * raio);
      const alfa = (x >= 0 && y >= 0 && x < lado && y < lado) ? px[(y * lado + x) * 4 + 3] : 0;
      if (alfa > 32) comTinta++;
    }

    r.casos.push({
      nome: caso.nome,
      zeros: caso.alturas.filter((x) => x === 0).length,
      strokes,
      esperado: caso.alturas.length * 3,
      comTinta,
      amplitudeDoPiso: +g.m.amplitude.toFixed(2),
    });
    c.remove();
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

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const LADO = 480, N = 48;

  console.log('='.repeat(80));
  console.log(' PORQUE A BARRA MUDA NAO MUDA — o espiao no ctx');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const cheias = Array.from({ length: N }, () => 0.5);
  const metadeZero = Array.from({ length: N }, (_, k) => (k >= N / 2 ? 0 : 0.5));

  const casos = [
    { nome: 'todas a 0,5', alturas: cheias },
    { nome: '24 ultimas a ZERO', alturas: metadeZero },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  o ficheiro servido tem a alteracao?');
  console.log('    a letra "A BARRA MUDA DESENHA O PISO" .. ' + v.temALetra);
  console.log('    o ramo ": m.amplitude)" ................ ' + v.temONovo);

  console.log('\n  %-20s %6s %8s %10s %9s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(20) + 'zeros'.padStart(6) + 'strokes'.padStart(8)
    + 'esperado'.padStart(10) + 'comTinta'.padStart(9));
  console.log('  ' + '-'.repeat(56));

  for (const x of v.casos) {
    console.log('  ' + x.nome.padEnd(20)
      + String(x.zeros).padStart(6)
      + String(x.strokes).padStart(8)
      + String(x.esperado).padStart(10)
      + String(x.comTinta + '°').padStart(9));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));

  const a = v.casos[0], b = v.casos[1];
  console.log('\n  strokes com zeros ... ' + b.strokes + '  (esperado ' + b.esperado + ')');

  if (b.strokes === a.strokes) {
    console.log('  >>> O LACO corre nas 48 bandas, mesmo as mudas.');
    console.log('      *Entao o defeito esta no COMPRIMENTO, nao no laco.*');
  } else {
    console.log('  >>> O LACO salta as bandas mudas: ' + (a.strokes - b.strokes) + ' tracos a menos.');
  }

  console.log('\n  amplitude do piso (`m.amplitude`) ... ' + a.amplitudeDoPiso + ' px');
  console.log('  comTinta: todas ' + a.comTinta + '° -> metade a zero ' + b.comTinta + '°');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
