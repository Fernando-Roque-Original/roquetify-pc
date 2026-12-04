#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de LOCALIZACAO da regressao
 * file: sondas/onde-o-curva-perdeu-a-tinta.mjs
 *
 * ===========================================================================
 * O FATO
 * ===========================================================================
 * Baixar o `PISO_DO_RAIO` de `0,35` para `0,02` deu:
 *
 *     `circular|barras` ... ** ganhou **  (`62 -> 93` pontos de percurso)
 *     `curva|barras|esp` .. ** perdeu 70 % ** (`31.577 -> 9.538`)
 *     `curva|barras|cont` . perdeu 29 %     (`84.690 -> 59.835`)
 *
 * ***A mesma constante, tres desenhos, e um deles piorou.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — sem adivinhar
 * ===========================================================================
 * *Le' os numeros que a geometria REALMENTE devolve*, para os dois valores do
 * piso, e mostra onde a tinta nasce e onde morre:
 *
 *     `geometriaDoAnel()`: `meioEfetivo`, `r0`, `curso`, `comprimentoMaximo`,
 *                          `raioDaPonta`, `larguraBarra`
 *
 * *E desenha o `curva|barras` para ler a CAIXA da tinta* — *se ela encolheu
 * para dentro ou se saiu.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, alturas, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = {};

  // *A geometria, como ela e' hoje.*
  const g = mod.geometriaDoAnel(lado, lado, 48);
  r.geometria = {
    meioEfetivo: +g.meioEfetivo.toFixed(2),
    r0: +g.r0.toFixed(2),
    curso: +g.curso.toFixed(2),
    comprimentoMaximo: +g.comprimentoMaximo.toFixed(2),
    raioDaPonta: +g.raioDaPonta.toFixed(2),
    larguraBarra: +g.larguraBarra.toFixed(2),
    piso: +g.piso.toFixed(2),
    raioDoCanvas: +g.raioDoCanvas.toFixed(2),
    passo: +g.passo.toFixed(2),
    meioDoSquiggle: +g.m.meio.toFixed(2),
    amplitudeDaOnda: +g.m.amplitude.toFixed(2),
    espessura: +g.m.espessura.toFixed(2),
  };

  // *E a caixa da tinta do curva.*
  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'curva', fase: 0, cor,
    tocando: 1, continuo: false, batida: 0, bater: 0, limpar: true,
  });
  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  let tinta = 0, minY = lado, maxY = 0, minX = lado, maxX = 0;
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      if (px[(y * lado + x) * 4 + 3] <= 32) continue;
      tinta++;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
    }
  }
  r.curva = { tinta, minY, maxY, minX, maxX, alturaDaTinta: maxY - minY };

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
  console.log(' ONDE O CURVA PERDEU A TINTA — a geometria real, nao a de cabeca');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, alturas, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  --- a geometria que o modulo devolve HOJE ---');
  for (const [k, x] of Object.entries(v.geometria)) {
    console.log('    ' + k.padEnd(22) + String(x).padStart(10));
  }

  console.log('\n  --- a tinta do `curva|barras|espelhado` ---');
  const c = v.curva;
  console.log('    tinta ............. ' + c.tinta);
  console.log('    caixa x ........... ' + c.minX + '..' + c.maxX);
  console.log('    caixa y ........... ' + c.minY + '..' + c.maxY);
  console.log('    altura da tinta ... ' + c.alturaDaTinta + ' px  (de ' + LADO + ')');

  console.log('\n' + '='.repeat(80));
  console.log(' A CONTA, com os numeros REAIS');
  console.log('='.repeat(80));
  const g = v.geometria;
  console.log('\n  o `r0` (onde a barra nasce) ... ' + g.r0);
  console.log('  o `curso` (quanto percorre) ... ' + g.curso);
  console.log('  a barra vai de ' + g.r0 + ' a ' + (g.r0 + g.curso).toFixed(2));
  console.log('  e o disco acaba em .......... ' + (g.meioDoSquiggle).toFixed(2)
    + ' (+' + g.amplitudeDaOnda + ' de onda)');
  console.log('\n  >>> a barra ' + (g.r0 + g.curso > g.meioDoSquiggle ? 'PASSA' : 'NAO PASSA')
    + ' do squiggle.');
  console.log('  >>> e por isso que o `clip` come ' + (g.r0 + g.curso > g.meioDoSquiggle
    ? 'so\' o que passa' : 'TUDO o que esta\' dentro') + '.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
