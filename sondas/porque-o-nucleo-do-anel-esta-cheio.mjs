#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do NUCLEO cheio
 * file: sondas/porque-o-nucleo-do-anel-esta-cheio.mjs
 *
 * ===========================================================================
 * O QUE O PRINT MOSTROU
 * ===========================================================================
 * `ANEL-todas-a-0-5.png`, depois da razao `0,28`: **48 riscas radiais
 * separadas** — *o desenho certo.*
 *
 * ***Mas o NUCLEO continua solido de magenta ate' `~110 px`*** — *e com o
 * `PISO_DO_RAIO = 0,02` a barra devia NASCER a `4,7 px` do centro.*
 *
 * ===========================================================================
 * AS TRES FONTES POSSIVEIS DE TINTA NO INTERIOR
 * ===========================================================================
 *   1. **o halo** — *`larguraFita * 3,6` no bloom, e o bloom cobre o interior*
 *   2. **o `m.amplitude`** — *o comprimento minimo de cada barra (`2,3 px`)*
 *   3. **o Nucleo do `swiftify`** — *eles desenham um circulo cheio no centro*
 *
 * *A (3) nao existe no nosso codigo. Entao e' (1) ou (2).*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * *A tinta por raio, de `0` a `240`, com `1 px` de resolucao, para TRES sinais:*
 *
 *     silencio (tudo 0) ........ o que sobra sem sinal nenhum
 *     tudo a 0,5 ............... o caso do print
 *     montanha ................. um sinal com forma
 *
 * ***A curva do silencio diz o que e' o NUCLEO:*** *se ela for plana ate' um
 * raio e cair, e' o piso; se for uma gaussiana, e' o halo.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, casos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    const porRaio = new Array(lado / 2).fill(0);
    let tinta = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        const i = (y * lado + x) * 4;
        if (px[i + 3] <= 32) continue;
        tinta++;
        const d = Math.floor(Math.hypot(x - cx, y - cy));
        if (d < porRaio.length) porRaio[d]++;
      }
    }

    // *a circunferencia de cada raio, para normalizar*
    const normalizado = porRaio.map((n, d) => (d > 0 ? n / (2 * Math.PI * d) : 0));

    // *procurar o raio onde a tinta comeca a cair abaixo de 10 %*
    const maxN = Math.max(...normalizado);
    let raioDoNucleo = 0;
    for (let d = 0; d < normalizado.length; d++) {
      if (normalizado[d] > maxN * 0.10) raioDoNucleo = d;
    }

    r.push({
      nome: caso.nome,
      tinta,
      porRaio: porRaio.filter((_, d) => d % 12 === 0),
      normalizado: normalizado.map((v) => Math.round(v * 1000) / 1000),
      raioDoNucleo,
      maxNormalizado: Math.round(maxN * 1000) / 1000,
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
  console.log(' PORQUE O NUCLEO DO ANEL ESTA CHEIO');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const casos = [
    { nome: 'SILENCIO', alturas: Array.from({ length: N }, () => 0) },
    { nome: 'tudo 0,5', alturas: Array.from({ length: N }, () => 0.5) },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  for (const x of v) {
    console.log('\n  ' + x.nome.toUpperCase());
    console.log('    tinta ............ ' + x.tinta + ' px');
    console.log('    nucleo com tinta . ate\' raio ' + x.raioDoNucleo + ' px');
    console.log('    ocupacao maxima .. ' + (x.maxNormalizado * 100).toFixed(1) + ' % de cada anel');
    console.log('    a curva (a cada 12 px):');
    let linha = '      ';
    for (let k = 0; k < x.porRaio.length; k++) {
      const v2 = Math.min(9, Math.round(x.porRaio[k] / 40));
      linha += v2 > 0 ? String(v2) : '.';
    }
    console.log(linha + '   (cada digito = 40 px de tinta num anel de 1 px)');
  }

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));

  const silencio = v[0], cheio = v[1];
  console.log('\n  em SILENCIO ha\' ' + silencio.tinta + ' px de tinta ate\' raio '
    + silencio.raioDoNucleo);
  console.log('  com tudo a 0,5 ha\' ' + cheio.tinta + ' px ate\' raio ' + cheio.raioDoNucleo);

  if (silencio.raioDoNucleo > 20) {
    console.log('\n  >>> EM SILENCIO JA\' HA\' UM NUCLEO DE ' + silencio.raioDoNucleo + ' px.');
    console.log('      *Isso e\' o piso + o halo — *nao o sinal.*');
  } else {
    console.log('\n  >>> Em silencio nao ha\' nucleo: *o interior cheio vem do SINAL.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
