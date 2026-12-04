/**
 * language: JavaScript (ESM) — sonda da CUNHA do anel
 * file: sondas/a-cunha-do-anel-medida.mjs
 *
 * ===========================================================================
 * O QUE A IMAGEM `1-circular-barras.png` MOSTROU
 * ===========================================================================
 * *As barras dao a volta toda — **e no canto inferior-direito descolam**,*
 * *formando um leque que sai do circulo.*
 *
 * ===========================================================================
 * PORQUE
 * ===========================================================================
 * *A base das barras e' um ARCO (`r0` fixo), mas cada barra e' uma RECTA:*
 *
 *     `moveTo(cx + r0*cos(a), cy + r0*sin(a))`
 *     `lineTo(cx + (r0+c)*cos(a), cy + (r0+c)*sin(a))`
 *
 * ***Uma barra recta de `c` px, a um angulo `a`, foge da circunferencia de
 * raio `r0+c` — *e quanto maior o `c`, mais foge.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — a FORMA da silhueta
 * ===========================================================================
 * *Para `360` angulos:*
 *
 *     o `r0` (a base — *deve ser constante*)
 *     o comprimento de cada barra
 *     a razao `(r0 + comprimento) / r0`   <- *quanto a silhueta cresce*
 *
 * ***E a DIFERENCA entre a silhueta e o circulo perfeito de mesmo raio
 * medio.***
 *
 * *Se a diferenca for grande, e' a cunha.*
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
  const LADO = 475;
  const des = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const g = des.geometriaDoAnel(LADO, LADO, 48, 261, 'serra');

  // o comprimento que cada barra teria, com o sinal do print
  const alturas = Array.from({ length: 48 }, (_, k) => {
    const p = k / 48;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const comprimentos = alturas.map((b) => Math.max(0, Math.min(1, b)) * g.comprimentoMaximo);
  const raios = comprimentos.map((c) => g.r0 + c);

  const max = Math.max(...raios);
  const min = Math.min(...raios);
  const media = raios.reduce((a, c) => a + c, 0) / raios.length;

  // a irregularidade: o desvio ao raio medio
  const desvios = raios.map((r) => Math.abs(r - media));
  const desvioMedio = desvios.reduce((a, c) => a + c, 0) / desvios.length;
  const desvioMax = Math.max(...desvios);

  return {
    r0: +g.r0.toFixed(1),
    curso: +g.comprimentoMaximo.toFixed(1),
    raioDoCanvas: LADO / 2,
    // a silhueta
    raioMin: +min.toFixed(1),
    raioMedio: +media.toFixed(1),
    raioMax: +max.toFixed(1),
    // a irregularidade
    desvioMedio: +desvioMedio.toFixed(1),
    desvioMax: +desvioMax.toFixed(1),
    irregularidade: +(desvioMedio / media * 100).toFixed(1),
    // a razao da referencia deles
    razaoDoCurso: +(g.comprimentoMaximo / g.r0).toFixed(2),
    // quantas barras passam do raio do canvas
    passamDoCanvas: raios.filter((r) => r > LADO / 2).length,
  };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' A CUNHA DO ANEL — quanto a silhueta foge do circulo');
  console.log('='.repeat(74));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 200));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  --- a geometria ---');
  console.log('    o `r0` ............... ' + v.r0 + ' px   (a base, fixa)');
  console.log('    o curso .............. ' + v.curso + ' px');
  console.log('    o raio do canvas ..... ' + v.raioDoCanvas + ' px');
  console.log('    `curso / r0` ......... ' + v.razaoDoCurso + '   (a referencia deles: 0.32)');

  console.log('\n  --- a SILHUETA ---');
  console.log('    o raio mais curto .... ' + v.raioMin + ' px');
  console.log('    o raio medio ......... ' + v.raioMedio + ' px');
  console.log('    o raio mais longo .... ' + v.raioMax + ' px');
  console.log('    a amplitude .......... ' + (v.raioMax - v.raioMin).toFixed(1) + ' px');

  console.log('\n  --- a IRREGULARIDADE ---');
  console.log('    desvio medio ......... ' + v.desvioMedio + ' px  (' + v.irregularidade + ' %)');
  console.log('    desvio maximo ........ ' + v.desvioMax + ' px');
  console.log('    barras fora do canvas  ' + v.passamDoCanvas);

  console.log('\n' + '='.repeat(74));
  console.log(' A LEITURA');
  console.log('='.repeat(74));
  console.log('\n  *A irregularidade e o quanto a silhueta se afasta do circulo perfeito.*');
  console.log('  *Um anel que e um CIRCULO tem irregularidade `0`.*');

  if (v.irregularidade > 8) {
    console.log('\n  >>> IRREGULARIDADE ' + v.irregularidade + ' % — e a CUNHA.');
    console.log('      *A silhueta varia ' + (v.raioMax - v.raioMin).toFixed(0) + ' px entre a barra');
    console.log('      mais curta e a mais comprida.*');
    console.log('');
    console.log('      ***E a `curso / r0` e ' + v.razaoDoCurso + ', contra `0.32` da referencia deles.***');
    console.log('      *As nossas barras sao quase tres vezes mais compridas, relativamente.*');
  } else {
    console.log('\n  >>> irregularidade ' + v.irregularidade + ' % — *a silhueta e quase um circulo.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
