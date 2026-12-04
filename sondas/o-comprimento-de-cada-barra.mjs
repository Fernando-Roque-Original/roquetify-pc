#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do COMPRIMENTO de cada barra
 * file: sondas/o-comprimento-de-cada-barra.mjs
 *
 * ===========================================================================
 * O QUE O PRINT DA VITRINE MOSTROU (ronda 59)
 * ===========================================================================
 * *O contorno ondulado saiu — **o halo ja' nao desenha a borda.***
 *
 * ***Mas as barras aparecem so' num LEQUE, no canto superior-esquerdo.***
 *
 *     espectro: `39` de `48` bandas vivas · `max=142`
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *Para cada uma das `48` bandas, com o `r0` da capa:*
 *
 *     o `bruto` (a altura da banda)
 *     o `comprimento` que o `desenhar` lhe da'
 *     onde a barra vai de .. a ..
 *     se passa o raio da CAPA
 *
 * ***E mostra quantas passam, e quantas ficam escondidas.***
 *
 * *Nao ha' como ler isso por fora — *por isso o calculo e' refeito com a MESMA
 * formula do codigo, e comparado com o que o desenho mostra.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, ladoDoAro } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const g = mod.geometriaDoAnel(lado, lado, alturas.length, ladoDoAro);
  const raioDaCapa = ladoDoAro / 2;
  const PISO = mod.PISO_DO_RAIO;

  const barras = [];
  for (let i = 0; i < alturas.length; i++) {
    const bruto = Math.max(0, Math.min(1, alturas[i]));
    // *a formula do desenhar: v = pisoDoRaio + bruto, e o comprimento
    // (v - pisoDoRaio) * comprimentoMaximo, com o minimo m.amplitude*
    const v = PISO + bruto;
    const comprimento = bruto > 0
      ? Math.max(g.m.amplitude, Math.min(Math.max(0, v - PISO) * g.comprimentoMaximo, g.comprimentoMaximo))
      : g.m.amplitude;
    const base = g.r0;
    const ponta = base + comprimento;
    barras.push({
      i,
      bruto: +bruto.toFixed(3),
      comprimento: +comprimento.toFixed(1),
      base: +base.toFixed(1),
      ponta: +ponta.toFixed(1),
      passaDaCapa: ponta > raioDaCapa,
    });
  }

  // *e a tinta real, para comparar*
  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'circular', fase: 0, cor,
    tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    ladoDoAro,
  });
  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;
  let dentro = 0, fora = 0;
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      if (px[(y * lado + x) * 4 + 3] <= 32) continue;
      if (Math.hypot(x - cx, y - cy) > raioDaCapa) fora++; else dentro++;
    }
  }

  return {
    piso: PISO,
    r0: +g.r0.toFixed(1),
    curso: +g.curso.toFixed(1),
    comprimentoMaximo: +g.comprimentoMaximo.toFixed(1),
    amplitudeMinima: +g.m.amplitude.toFixed(2),
    raioDaCapa: Math.round(raioDaCapa),
    barras,
    passam: barras.filter((b) => b.passaDaCapa).length,
    tintaFora: fora,
    tintaDentro: dentro,
  };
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

  console.log('='.repeat(84));
  console.log(' O COMPRIMENTO DE CADA BARRA — quantas passam a capa');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // *o sinal real do app: 39 vivas, max 142 de 255*
  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    const v = Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2));
    return Math.min(1, v) * (142 / 255);
  });

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ffd200', alturas, ladoDoAro: 261 })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 200)); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  piso .................. ' + v.piso);
  console.log('  r0 .................... ' + v.r0 + ' px   <- onde a barra NASCE');
  console.log('  curso ................. ' + v.curso + ' px');
  console.log('  comprimentoMaximo ..... ' + v.comprimentoMaximo + ' px');
  console.log('  amplitude minima ...... ' + v.amplitudeMinima + ' px');
  console.log('  raio da CAPA .......... ' + v.raioDaCapa + ' px');
  console.log();
  console.log('  barras que passam a capa .. ' + v.passam + ' de ' + v.barras.length);
  console.log('  tinta FORA da capa ........ ' + v.tintaFora + ' px   <- *a que se ve*');
  console.log('  tinta DENTRO da capa ...... ' + v.tintaDentro + ' px');

  console.log('\n  --- as 12 primeiras barras ---');
  console.log('  %-4s %8s %12s %10s %10s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'i'.padEnd(4) + 'bruto'.padStart(8) + 'comprimento'.padStart(13)
    + 'ponta'.padStart(10) + 'passa?'.padStart(10));
  console.log('  ' + '-'.repeat(48));
  for (const b of v.barras.slice(0, 12)) {
    console.log('  ' + String(b.i).padEnd(4)
      + String(b.bruto).padStart(8)
      + String(b.comprimento).padStart(13)
      + String(b.ponta).padStart(10)
      + String(b.passaDaCapa ? 'SIM' : 'nao').padStart(10));
  }

  console.log('\n' + '='.repeat(84));
  console.log(' A CONTA');
  console.log('='.repeat(84));
  console.log('\n  a barra nasce a ' + v.r0 + ' px, e a capa acaba a ' + v.raioDaCapa + ' px.');
  console.log('  ***O `r0` esta\' ' + (v.r0 - v.raioDaCapa).toFixed(1) + ' px FORA da capa.***');
  console.log('\n  *Logo TODA a barra devia ver-se — *ela comeca fora do disco.*');
  console.log('  *Se ha\' tinta escondida (' + v.tintaDentro + ' px), *algo desenha para dentro.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
