#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de CONTAGEM das barras visiveis
 * file: sondas/as-barras-que-nao-desenham.mjs
 *
 * ===========================================================================
 * O QUE O GRAFICO MOSTROU
 * ===========================================================================
 * `sondas/o-halo-cobre-o-intervalo.mjs`, a opacidade ao longo do anel:
 *
 *     ...#.....+..+..+.....#.....#..#..#..#.....#.....+.....#..+..#..#+.#..#..
 *
 * *Cada coluna e' `5` graus. Contando as `#` (barra solida):* **36 marcas.**
 *
 * ***Mas o `n` e' 48.*** *Deviam ser 48 marcas, uma por banda.*
 *
 * > ### ***"Faltam doze barras. *Ou o desenho as salta, ou a amostragem as
 * > ### perde."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Amostra o anel com `0,5` grau (720 pontos) e conta as**transicoes**
 * `fundo -> barra`.* **Cada transicao e' uma barra.**
 *
 * *E compara com o `n` que o `desenhar` recebeu.*
 *
 * **Se der menos que `n`, ha' barras a saltar.** *Se der `n`, o grafico ASCII
 * era grosso de mais — `5` graus por coluna com `21,58 px` de barra num raio
 * de `117` (`10,5` graus de arco) devia mostrar `2` colunas por barra.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, alturas, cor } = parametros;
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

  const m = mod.geometriaDoAnel(lado, lado, alturas.length);
  const raio = m.r0 + m.curso * 0.5;

  // *720 amostras = 0,5 grau cada.*
  const PASSOS = 720;
  const solido = [];
  for (let k = 0; k < PASSOS; k++) {
    const a = (k / PASSOS) * Math.PI * 2 - Math.PI / 2;
    const x = Math.round(cx + Math.cos(a) * raio);
    const y = Math.round(cy + Math.sin(a) * raio);
    const alfa = (x >= 0 && y >= 0 && x < lado && y < lado)
      ? px[(y * lado + x) * 4 + 3] : 0;
    solido.push(alfa > 200);
  }

  // *Contar as transicoes falso -> verdadeiro.*
  let barras = 0;
  const inicios = [];
  for (let k = 0; k < PASSOS; k++) {
    const anterior = solido[(k - 1 + PASSOS) % PASSOS];
    if (solido[k] && !anterior) { barras++; inicios.push(k); }
  }

  // *E a largura de cada barra, em graus.*
  const larguras = [];
  for (const ini of inicios) {
    let w = 0;
    for (let k = 0; k < PASSOS; k++) {
      if (solido[(ini + k) % PASSOS]) w++; else break;
    }
    larguras.push(w * 360 / PASSOS);
  }

  return {
    nPedido: alturas.length,
    barrasContadas: barras,
    larguraMediaEmGraus: larguras.length
      ? +(larguras.reduce((a, b) => a + b, 0) / larguras.length).toFixed(1) : 0,
    larguraMin: larguras.length ? +Math.min(...larguras).toFixed(1) : 0,
    larguraMax: larguras.length ? +Math.max(...larguras).toFixed(1) : 0,
    raio: Math.round(raio),
    passo: +m.passo.toFixed(2),
    larguraBarra: +m.larguraBarra.toFixed(2),
    // *o que a conta diz: cada barra devia ocupar este arco*
    arcoEsperadoEmGraus: +(360 * m.larguraBarra / (Math.PI * 2 * (m.meio || 1)) * 0 + 
      360 * (m.larguraBarra / (2 * Math.PI * (raio)))).toFixed(1),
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
  const LADO = 480;

  console.log('='.repeat(80));
  console.log(' AS BARRAS QUE NAO DESENHAM — 720 amostras, 0,5 grau cada');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: 48 }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, alturas, cor: '#ff00ff' })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n    n pedido ao desenhar ..... ' + v.nPedido);
  console.log('    barras CONTADAS no anel .. ' + v.barrasContadas);
  console.log();
  console.log('    passo .................... ' + v.passo + ' px');
  console.log('    largura da barra ......... ' + v.larguraBarra + ' px');
  console.log('    raio da amostra .......... ' + v.raio + ' px');
  console.log();
  console.log('    largura em graus ......... media ' + v.larguraMediaEmGraus
    + '° · min ' + v.larguraMin + '° · max ' + v.larguraMax + '°');

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));

  const diferenca = v.nPedido - v.barrasContadas;
  if (diferenca === 0) {
    console.log('\n  >>> Todas as ' + v.nPedido + ' barras desenham.');
    console.log('      *O grafico ASCII anterior era grosso de mais: `5` graus por');
    console.log('      coluna contra ' + v.larguraMediaEmGraus + '° de barra.*');
  } else {
    console.log('\n  >>> FALTAM ' + diferenca + ' barras: pediram-se ' + v.nPedido
      + ' e contaram-se ' + v.barrasContadas + '.');
  }

  // *a ocupacao total do anel*
  const ocupado = v.barrasContadas * v.larguraMediaEmGraus;
  console.log('\n    a tinta solida ocupa ..... ' + ocupado.toFixed(0) + ' de 360 graus  ('
    + (100 * ocupado / 360).toFixed(0) + ' %)');
  console.log('    o fundo ocupa ............ ' + (360 - ocupado).toFixed(0)
    + ' graus  (' + (100 * (360 - ocupado) / 360).toFixed(0) + ' %)');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
