#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do FIO e do BRILHO no anel
 * file: sondas/o-fio-e-o-brilho-no-anel.mjs
 *
 * ===========================================================================
 * O QUE O PRINT DA VITRINE MOSTROU (ronda 48)
 * ===========================================================================
 * *O anel apareceu — e com ele, **tres coisas ao mesmo tempo**:*
 *
 *     1. o **fio verde-ondulado** na borda do disco     <- *o `squiggle`*
 *     2. as **barras amarelas** a sair para fora        <- *o anel*
 *     3. o gradiente amarelo->esverdeado em volta
 *
 * ***E na referencia do operador o anel NAO convive com um fio: ele e' o anel.***
 *
 * ===========================================================================
 * AS DUAS PERGUNTAS
 * ===========================================================================
 *   (a) **o `squiggle` desenha-se no `circular|barras`?** *E devia?*
 *   (b) **as barras tem halo?** *O print mostra-as chapadas.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Desenha o `circular|barras` em quatro configuracoes e mede:*
 *
 *     a tinta TOTAL
 *     a tinta na FAIXA DO FIO (o anel do squiggle)
 *     a tinta NAS BARRAS (fora do fio)
 *
 * *E conta os `stroke()` de cada `lineWidth`, para ver se o halo corre.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, casos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const real = c.getContext('2d', { willReadFrequently: true });

    // *espiao do lineWidth*
    const porLargura = new Map();
    const espiao = new Proxy(real, {
      get(alvo, prop) {
        if (prop === 'stroke') {
          return () => {
            const k = alvo.lineWidth.toFixed(2);
            porLargura.set(k, (porLargura.get(k) || 0) + 1);
            return alvo.stroke();
          };
        }
        const v = alvo[prop];
        if (typeof v === 'function') return v.bind(alvo);
        return v;
      },
      set(alvo, prop, val) { alvo[prop] = val; return true; },
    });

    mod.desenhar(espiao, {
      alturas, largura: lado, altura: lado,
      forma: caso.forma, estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
      ...(caso.ladoDoAro ? { ladoDoAro: caso.ladoDoAro } : {}),
    });

    const img = real.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;
    const g = mod.geometriaDoAnel(lado, lado, alturas.length, caso.ladoDoAro ?? null);

    // *onde vive o fio: g.r0 e a borda do squiggle*
    const raioDoFio = g.r0;
    const faixa = Math.max(6, g.m.espessura * 3);

    let total = 0, noFio = 0, nasBarras = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (px[(y * lado + x) * 4 + 3] <= 32) continue;
        total++;
        const d = Math.hypot(x - cx, y - cy);
        if (Math.abs(d - raioDoFio) < faixa) noFio++; else nasBarras++;
      }
    }

    r.push({
      nome: caso.nome,
      total, noFio, nasBarras,
      raioDoFio: Math.round(raioDoFio),
      faixa: Math.round(faixa),
      larguras: [...porLargura.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5),
    });
    c.remove();
  }

  return r;
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  const LADO = 475, N = 48;

  console.log('='.repeat(82));
  console.log(' O FIO E O BRILHO NO ANEL — quem desenha o que');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const casos = [
    { nome: 'barras, sem aro', forma: 'barras' },
    { nome: 'barras, aro 261', forma: 'barras', ladoDoAro: 261 },
    { nome: 'onda, sem aro', forma: 'onda' },
    { nome: 'onda, aro 261', forma: 'onda', ladoDoAro: 261 },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas, casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!Array.isArray(v)) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 200)); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  %-20s %8s %9s %10s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(20) + 'total'.padStart(8) + 'no fio'.padStart(9)
    + 'nas barras'.padStart(11) + 'raio'.padStart(8));
  console.log('  ' + '-'.repeat(58));

  for (const x of v) {
    console.log('  ' + x.nome.padEnd(20)
      + String(x.total).padStart(8)
      + String(x.noFio).padStart(9)
      + String(x.nasBarras).padStart(11)
      + String(x.raioDoFio).padStart(8));
  }

  console.log('\n  --- os `lineWidth` que chegaram ao canvas ---');
  for (const x of v) {
    console.log('  ' + x.nome.padEnd(20) + JSON.stringify(x.larguras));
  }

  console.log('\n' + '='.repeat(82));
  console.log(' LEITURA');
  console.log('='.repeat(82));

  const comAro = v.find((x) => x.nome === 'barras, aro 261');
  if (comAro && comAro.total > 0) {
    const pctFio = Math.round(100 * comAro.noFio / comAro.total);
    console.log('\n  com o aro a `261`, a tinta divide-se:');
    console.log('    na faixa do fio ... ' + comAro.noFio + ' px  (' + pctFio + ' %)');
    console.log('    nas barras ........ ' + comAro.nasBarras + ' px  (' + (100 - pctFio) + ' %)');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
