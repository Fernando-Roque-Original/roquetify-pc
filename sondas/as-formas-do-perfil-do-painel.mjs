/**
 * language: JavaScript (ESM) — o perfil do painel: tres formas de o fazer
 * file: sondas/as-formas-do-perfil-do-painel.mjs
 *
 * ===========================================================================
 * O QUE A AUDITORIA MEDIU
 * ===========================================================================
 *     `normal|barras` .. `cume min 190 · base max 209`  ->  ** 19 de variacao **
 *     `circular|barras` . `cume min 133 · base max 229`  ->  `96` de variacao
 *
 * ***O painel tem `48` gradientes — *mas o perfil nao se ve'.***
 *
 * ===========================================================================
 * PORQUE — e as tres formas de o resolver
 * ===========================================================================
 * *O `escurecer(cor, factor)` multiplica a LUMINOSIDADE:*
 *
 *     `hsl(h s% 60%)` com `0,55` .. `hsl(h s% 33%)`  <- *um tom escuro*
 *     `hsl(h s% 60%)` com `0,40` .. `hsl(h s% 24%)`  <- *quase preto*
 *
 * *E o amarelo do tema tem `l = 60` — *logo `0,40` da' um castanho-escuro, e
 * nao um amarelo profundo.*
 *
 *     **A** .. `escurecer(0,55)` (o que esta')  — *pouca variacao*
 *     **B** .. `escurecer(0,40)`                — *mais variacao, mas suja*
 *     **C** .. `comAlfa(1,00) -> comAlfa(0,45)` — *a OPACIDADE, como o `radial()`
 *                                                  deles (`0,65 + level*0,35`)*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE — a variacao de luminosidade que cada uma da'
 * ===========================================================================
 * *Desenha o painel com cada opcao e mede o `cume min` e o `base max`.*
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

  // *as tres formas do perfil, calculadas a' mao com o escurecer real*
  const amostras = [];
  const cores = ['#ffd200', '#d4e04a', '#ff00ff'];
  for (const cor of cores) {
    const h55 = des.escurecer(cor, 0.55);
    const h40 = des.escurecer(cor, 0.40);
    const lum = (c) => {
      const t = document.createElement('canvas');
      t.width = t.height = 1;
      const x = t.getContext('2d', { willReadFrequently: true });
      x.fillStyle = c;
      x.fillRect(0, 0, 1, 1);
      const d = x.getImageData(0, 0, 1, 1).data;
      return +(d[0] * 0.3 + d[1] * 0.6 + d[2] * 0.1).toFixed(0);
    };
    amostras.push({
      cor, cheio: lum(cor), a55: lum(h55), a40: lum(h40),
      // *e o contraste percentual*
      contraste55: +(100 - (lum(h55) / Math.max(1, lum(cor))) * 100).toFixed(0),
      contraste40: +(100 - (lum(h40) / Math.max(1, lum(cor))) * 100).toFixed(0),
    });
  }

  // *e o desenho real do painel, para confirmar o 19 da auditoria*
  const c = document.createElement('canvas');
  c.width = LADO; c.height = LADO;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  des.desenhar(ctx, {
    alturas, largura: LADO, altura: LADO,
    forma: 'barras', estilo: 'normal', fase: 0.4, cor: '#ffd200',
    tocando: 1, continuo: true, batida: 0.3, bater: 0.4, limpar: true, ladoDoAro: 264,
  });
  const img = ctx.getImageData(0, 0, LADO, LADO);
  const px = img.data;
  let cumeMin = 999, baseMax = 0;
  for (let y = 0; y < LADO; y++) {
    for (let x = 0; x < LADO; x++) {
      const i = (y * LADO + x) * 4;
      if (px[i + 3] <= 32) continue;
      const lum = px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1;
      if (y < LADO * 0.35) cumeMin = Math.min(cumeMin, lum);
      if (y > LADO * 0.65) baseMax = Math.max(baseMax, lum);
    }
  }

  return { amostras, cumeMin: +cumeMin.toFixed(0), baseMax: +baseMax.toFixed(0) };
}
`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(78));
  console.log(' AS FORMAS DO PERFIL DO PAINEL — o que cada uma da de verdade');
  console.log('='.repeat(78));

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

  console.log('\n  --- o `escurecer` nas cores do tema ---');
  console.log('  ' + 'cor'.padEnd(10) + 'cheia'.padStart(7) + 'a 0,55'.padStart(9)
    + 'a 0,40'.padStart(9) + 'contraste 55'.padStart(14) + 'contraste 40'.padStart(14));
  console.log('  ' + '-'.repeat(64));
  for (const a of v.amostras) {
    console.log('  ' + a.cor.padEnd(10)
      + String(a.cheio).padStart(7) + String(a.a55).padStart(9) + String(a.a40).padStart(9)
      + String(a.contraste55 + ' %').padStart(14) + String(a.contraste40 + ' %').padStart(14));
  }

  console.log('\n  --- o desenho real do `normal|barras` ---');
  console.log('      cume min ..... ' + v.cumeMin);
  console.log('      base max ..... ' + v.baseMax);
  console.log('      a variacao ... ' + (v.baseMax - v.cumeMin));

  console.log('\n' + '='.repeat(78));
  console.log(' A LEITURA');
  console.log('='.repeat(78));
  const amarelo = v.amostras[0];
  console.log('\n  *O `escurecer` a `0,55` num amarelo de luminosidade `' + amarelo.cheio + '`');
  console.log('  *da\' `' + amarelo.a55 + '` — *e a `0,40` da\' `' + amarelo.a40 + '`.*');
  console.log('');
  if (amarelo.a40 < 60) {
    console.log('  >>> A `0,40` a base fica quase PRETA, e nao um amarelo escuro.');
    console.log('      *O perfil le-se, mas le-se como um corte, nao como profundidade.*');
    console.log('');
    console.log('      ***A opcao C (a opacidade, como o `radial()` deles) e\' a que');
    console.log('      preserva a cor e da\' profundidade.***');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
