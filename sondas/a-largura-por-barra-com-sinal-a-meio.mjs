#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da LARGURA com o sinal a 0,5
 * file: sondas/a-largura-por-barra-com-sinal-a-meio.mjs
 *
 * ===========================================================================
 * O NUMERO QUE NAO FECHA
 * ===========================================================================
 *     as 48 bandas a 0,5 ........ `210` de `360` graus com tinta  (** 58 % **)
 *
 * *E a conta:*
 *
 *     `larguraFita` ... `21,58 px`
 *     `passo` ......... `30,83 px`
 *     *48 barras ocupam `48 * 21,58 = 1035,8 px` de corda*
 *     *e o circulo tem `2*PI*117,3 = 737,0 px`*
 *
 * ***`1035,8 / 737,0` = `1,4` voltas — *logo devia dar `100 %` de tinta e
 * ainda sobrar.***
 *
 * **Mediu `58 %`.** *E as barras **nao** estao a sobrepor-se: ha' `42 %` de
 * vazio.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — conta as barras e mede cada uma
 * ===========================================================================
 * *Amostra `1.440` pontos (`0,25` grau) e mede:*
 *
 *     quantas barras
 *     a largura de CADA uma, em graus
 *     o intervalo entre os inicios de barras seguidas
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'circular', fase: 0, cor,
    tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
  });

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;
  const g = mod.geometriaDoAnel(lado, lado, alturas.length);
  const raio = g.r0 + g.curso * 0.5;

  const PASSOS = 1440;
  const solido = [];
  for (let k = 0; k < PASSOS; k++) {
    const a = (k / PASSOS) * Math.PI * 2 - Math.PI / 2;
    const x = Math.round(cx + Math.cos(a) * raio);
    const y = Math.round(cy + Math.sin(a) * raio);
    const alfa = (x >= 0 && y >= 0 && x < lado && y < lado) ? px[(y * lado + x) * 4 + 3] : 0;
    solido.push(alfa > 32);
  }

  // *os inicios*
  const inicios = [];
  for (let k = 0; k < PASSOS; k++) {
    if (solido[k] && !solido[(k - 1 + PASSOS) % PASSOS]) inicios.push(k);
  }

  // *a largura de cada barra e o intervalo entre inicios*
  const larguras = [];
  for (const ini of inicios) {
    let w = 0;
    for (let k = 0; k < PASSOS; k++) {
      if (solido[(ini + k) % PASSOS]) w++; else break;
    }
    larguras.push(w * 360 / PASSOS);
  }
  const intervalos = [];
  for (let k = 1; k < inicios.length; k++) {
    intervalos.push((inicios[k] - inicios[k - 1]) * 360 / PASSOS);
  }

  let total = 0;
  for (const s of solido) if (s) total++;

  return {
    barras: inicios.length,
    esperado: alturas.length,
    grausComTinta: Math.round(total * 360 / PASSOS),
    larguraMedia: larguras.length
      ? +(larguras.reduce((a, b) => a + b, 0) / larguras.length).toFixed(1) : 0,
    larguraMin: larguras.length ? +Math.min(...larguras).toFixed(1) : 0,
    larguraMax: larguras.length ? +Math.max(...larguras).toFixed(1) : 0,
    intervaloMedio: intervalos.length
      ? +(intervalos.reduce((a, b) => a + b, 0) / intervalos.length).toFixed(1) : 0,
    raio: Math.round(raio),
    larguraFita: +g.larguraBarra.toFixed(2),
    passo: +g.passo.toFixed(2),
    // *a largura em graus que a conta promete*
    prometido: +(2 * Math.asin(Math.min(1, g.larguraBarra / 2 / raio)) * 180 / Math.PI).toFixed(1),
  };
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
  console.log(' A LARGURA POR BARRA COM O SINAL A 0,5 — 1.440 amostras');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, () => 0.5);
  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n    barras contadas .......... ' + v.barras + '  (pedidas ' + v.esperado + ')');
  console.log('    graus com tinta .......... ' + v.grausComTinta + '° de 360°');
  console.log();
  console.log('    largura por barra ........ media ' + v.larguraMedia + '° · min '
    + v.larguraMin + '° · max ' + v.larguraMax + '°');
  console.log('    a conta promete .......... ' + v.prometido + '°');
  console.log();
  console.log('    intervalo entre inicios .. ' + v.intervaloMedio + '°');
  console.log('    (o passo `30,83 px` num raio `' + v.raio + '` = '
    + (360 * v.passo / (2 * Math.PI * v.raio)).toFixed(1) + '°)');
  console.log();
  console.log('    larguraFita .............. ' + v.larguraFita + ' px');
  console.log('    passo .................... ' + v.passo + ' px');
  console.log('    raio da amostra .......... ' + v.raio + ' px');

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));

  const passoEmGraus = 360 * v.passo / (2 * Math.PI * v.raio);
  console.log('\n  a barra ocupa ' + v.larguraMedia + '° e o passo e\' ' + passoEmGraus.toFixed(1) + '°');
  const ocupacao = v.larguraMedia / passoEmGraus;
  console.log('  a razao largura/passo .... ' + ocupacao.toFixed(2)
    + '  (o codigo pede 0,70)');

  if (v.larguraMedia > v.prometido * 1.3) {
    console.log('\n  >>> A BARRA e\' MAIS LARGA do que a conta diz.');
  } else if (v.larguraMedia < v.prometido * 0.7) {
    console.log('\n  >>> A BARRA e\' MAIS ESTREITA do que a conta diz.');
  } else {
    console.log('\n  >>> A largura BATE com a conta.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
