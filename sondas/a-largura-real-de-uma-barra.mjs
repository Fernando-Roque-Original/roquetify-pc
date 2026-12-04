#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da LARGURA REAL da barra
 * file: sondas/a-largura-real-de-uma-barra.mjs
 *
 * ===========================================================================
 * O NUMERO QUE NAO FECHA
 * ===========================================================================
 *     `lineWidth` ................ `21,58 px`
 *     o raio ..................... `117 px`
 *     o angulo que a conta da' .... ** `10,6` graus **
 *
 * ***Medido no desenho: `26,1` graus.*** *Razao de `2,5x`.*
 *
 * ---------------------------------------------------------------------------
 * E A CONTA DO LADO NAO E' A DO ARCO
 * ---------------------------------------------------------------------------
 * *O `lineWidth` do Canvas 2D e' uma largura em PIXELS, perpendicular ao
 * traco.* *Numa barra RADIAL, perpendicular ao raio e' a direcao TANGENCIAL —
 * e a corda de `21,58 px` num raio de `117` da' `10,6` graus.*
 *
 * *Mas ha' DUAS coisas que alargam:*
 *
 *   1. **o `lineCap: 'round'`** — *acrescenta um semicirculo de raio `lw/2`
 *      em cada PONTA do traco. Numa barra radial as pontas sao o comprimento,
 *      nao a largura — *logo nao devia alargar.*
 *   2. **a antialiasing** — *um pixel de cada lado, `~2 px` em `117` = `1` grau.*
 *
 * **Nenhuma das duas explica `2,5x`.**
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — desenha UMA barra, sozinha
 * ===========================================================================
 * *Um canvas limpo, **um** `stroke` radial de `lineWidth = 21,58` num raio de
 * `117`, e mede o arco.*
 *
 * ***Se a barra sozinha der `10,6` graus, o defeito esta' no desenho do anel
 * (as barras sobrepoem-se). Se der `26,1`, o defeito esta' no traco.***
 */
const FUNCAO = `
async (parametros) => {
  const { lado, lw, raio, comprimento } = parametros;
  const r = {};

  const medirArco = (ctx, lado2, raio2) => {
    const img = ctx.getImageData(0, 0, lado2, lado2);
    const px = img.data;
    const cx = lado2 / 2, cy = lado2 / 2;
    const PASSOS = 720;
    const solido = [];
    for (let k = 0; k < PASSOS; k++) {
      const a = (k / PASSOS) * Math.PI * 2 - Math.PI / 2;
      const x = Math.round(cx + Math.cos(a) * raio2);
      const y = Math.round(cy + Math.sin(a) * raio2);
      const alfa = (x >= 0 && y >= 0 && x < lado2 && y < lado2)
        ? px[(y * lado2 + x) * 4 + 3] : 0;
      solido.push(alfa > 32);
    }
    let n = 0;
    for (let k = 0; k < PASSOS; k++) {
      if (solido[k] && !solido[(k - 1 + PASSOS) % PASSOS]) n++;
    }
    let total = 0;
    for (const s of solido) if (s) total++;
    return { barras: n, arcoTotal: +(total * 360 / PASSOS).toFixed(1) };
  };

  // =====================================================================
  // (A) UMA barra so', a' altura recta (o angulo 0 = a' direita)
  // =====================================================================
  {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const cx = lado / 2, cy = lado / 2;
    ctx.strokeStyle = '#ff00ff';
    ctx.lineWidth = lw;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx + raio, cy);
    ctx.lineTo(cx + raio + comprimento, cy);
    ctx.stroke();
    const m = medirArco(ctx, lado, raio + comprimento / 2);
    r.umaBarra = { ...m, lw, raioMedido: raio + comprimento / 2 };
    c.remove();
  }

  // =====================================================================
  // (B) o mesmo, sem lineCap redondo
  // =====================================================================
  {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const cx = lado / 2, cy = lado / 2;
    ctx.strokeStyle = '#ff00ff';
    ctx.lineWidth = lw;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(cx + raio, cy);
    ctx.lineTo(cx + raio + comprimento, cy);
    ctx.stroke();
    const m = medirArco(ctx, lado, raio + comprimento / 2);
    r.semRound = { ...m, lw, raioMedido: raio + comprimento / 2 };
    c.remove();
  }

  // =====================================================================
  // (C) o anel do modulo, para comparar
  // =====================================================================
  {
    const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
    const alturas = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor: '#ff00ff',
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });
    const g = mod.geometriaDoAnel(lado, lado, 48);
    const m = medirArco(ctx, lado, g.r0 + g.curso * 0.5);
    r.anel = { ...m, raioMedido: Math.round(g.r0 + g.curso * 0.5) };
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
  const LADO = 480;

  console.log('='.repeat(80));
  console.log(' A LARGURA REAL DE UMA BARRA — um stroke sozinho, e o anel');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, lw: 21.58, raio: 117, comprimento: 60 })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  (A) UMA barra, `lineCap: round`:');
  console.log('      barras ..... ' + v.umaBarra.barras);
  console.log('      arco total . ' + v.umaBarra.arcoTotal + ' graus');
  console.log('      raio ....... ' + v.umaBarra.raioMedido + ' px');

  console.log('\n  (B) a mesma, `lineCap: butt`:');
  console.log('      barras ..... ' + v.semRound.barras);
  console.log('      arco total . ' + v.semRound.arcoTotal + ' graus   <- **a largura pura**');

  console.log('\n  (C) o anel inteiro do modulo:');
  console.log('      barras ..... ' + v.anel.barras + '  (o codigo pede 48)');
  console.log('      arco total . ' + v.anel.arcoTotal + ' graus');
  console.log('      raio ....... ' + v.anel.raioMedido + ' px');

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));
  const esperado = +(2 * Math.asin(Math.min(1, 21.58 / 2 / (117 + 30))) * 180 / Math.PI).toFixed(1);
  console.log('\n  a conta para `21,58 px` num raio de `147` .. ' + esperado + ' graus');
  console.log('  a barra sozinha mediu .................... ' + v.umaBarra.arcoTotal + ' graus');
  console.log('  a barra SEM round mediu .................. ' + v.semRound.arcoTotal + ' graus');

  if (v.umaBarra.arcoTotal < 30) {
    console.log('\n  >>> UMA BARRA ocupa o que a conta diz.');
    console.log('      *Entao o `26,1` do anel vem das barras a SOBREPOR-SE,*');
    console.log('      **e nao de o traco ser mais largo.**');
  } else {
    console.log('\n  >>> UMA BARRA ja e larga de mais. *O defeito esta no traco.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
