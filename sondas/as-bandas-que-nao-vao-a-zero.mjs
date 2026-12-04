#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda das BANDAS MORTAS
 * file: sondas/as-bandas-que-nao-vao-a-zero.mjs
 *
 * ===========================================================================
 * O QUE O PRINT DO OPERADOR MOSTROU
 * ===========================================================================
 * `VITRINE-a-correr-circular.png`: **dois arcos de barras**, um de cada lado do
 * topo — *e o resto do circulo VAZIO.*
 *
 * *E o painel dizia:*
 *
 *     espectro: 33 de 48 bandas vivas · max=119
 *
 * ***Faltam 15. E o arco que falta tem o tamanho de 15 barras.***
 *
 * ===========================================================================
 * A HIPOTESE
 * ===========================================================================
 * *Uma banda a `0` desenha uma barra de **comprimento zero** — e uma barra de
 * comprimento zero **nao pinta nada**.*
 *
 * ***Mas uma barra de comprimento zero deveria pintar o PISO da barra***
 * (*o `m.amplitude` minimo, que o codigo ja' garante com `Math.max(m.amplitude, ...)`*).
 *
 * *Se nao pinta, e' porque o `temSinal` e' falso e o comprimento e' `0` mesmo:*
 *
 *     const temSinal = circular ? bruto > 0 : ...
 *     const comprimento = circular ? (temSinal ? ... : 0) : ...
 *
 * > ### ***"Uma banda muda nao e' um sector vazio: e' um sector que diz
 * > ### «aqui nao ha' som». *Se desaparece, o anel mente sobre a musica.»***
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * Desenha o `circular|barras` com sinais que tem **zeros em sitios conhecidos**:
 *
 *     (a) 48 bandas todas a 0,5     -> 48 barras
 *     (b) as 12 ultimas a ZERO      -> deveriam ser 36 barras (ou 48 curtas)
 *     (c) 24 a 0,5 e 24 a 0         -> 24 barras
 *
 * *E conta os sectores com tinta nos 360 graus, e os VAZIOS.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, casos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = { piso: mod.PISO_DO_RAIO, casos: [] };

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

    const g = mod.geometriaDoAnel(lado, lado, caso.alturas.length);
    const raio = g.r0 + g.curso * 0.5;

    // *360 graus, 1 por grau.*
    const vazios = [];
    let comTinta = 0;
    for (let grau = 0; grau < 360; grau++) {
      const a = (grau * Math.PI) / 180 - Math.PI / 2;
      const x = Math.round(cx + Math.cos(a) * raio);
      const y = Math.round(cy + Math.sin(a) * raio);
      const alfa = (x >= 0 && y >= 0 && x < lado && y < lado)
        ? px[(y * lado + x) * 4 + 3] : 0;
      if (alfa > 32) comTinta++; else vazios.push(grau);
    }

    // *agrupar os vazios em arcos contiguos*
    const arcos = [];
    let ini = null, ant = null;
    for (const g2 of vazios) {
      if (ini === null) { ini = g2; ant = g2; continue; }
      if (g2 === ant + 1) { ant = g2; continue; }
      arcos.push({ de: ini, ate: ant });
      ini = g2; ant = g2;
    }
    if (ini !== null) arcos.push({ de: ini, ate: ant });

    r.casos.push({
      nome: caso.nome,
      n: caso.alturas.length,
      zeros: caso.alturas.filter((x) => x === 0).length,
      grausComTinta: comTinta,
      grausVazios: vazios.length,
      arcosVazios: arcos.length,
      maiorArcoVazio: arcos.length
        ? Math.max(...arcos.map((x) => x.ate - x.de + 1)) : 0,
    });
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

  console.log('='.repeat(82));
  console.log(' AS BANDAS QUE NAO VAO A ZERO — o que acontece a uma banda muda');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const cheias = Array.from({ length: N }, () => 0.5);
  const ultimasZero = Array.from({ length: N }, (_, k) => (k >= N - 12 ? 0 : 0.5));
  const metadeZero = Array.from({ length: N }, (_, k) => (k >= N / 2 ? 0 : 0.5));

  const casos = [
    { nome: 'todas a 0,5', alturas: cheias },
    { nome: '12 ultimas a ZERO', alturas: ultimasZero },
    { nome: '24 ultimas a ZERO', alturas: metadeZero },
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  piso: ' + v.piso);
  console.log('\n  %-22s %5s %5s %8s %8s %7s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'caso'.padEnd(22) + 'n'.padStart(5) + 'zeros'.padStart(6)
    + 'comTinta'.padStart(9) + 'vazios'.padStart(8) + 'arcos'.padStart(7));
  console.log('  ' + '-'.repeat(60));

  for (const x of v.casos) {
    console.log('  ' + x.nome.padEnd(22)
      + String(x.n).padStart(5)
      + String(x.zeros).padStart(6)
      + String(x.grausComTinta + '°').padStart(9)
      + String(x.grausVazios + '°').padStart(8)
      + String(x.arcosVazios).padStart(7));
  }

  console.log('\n' + '='.repeat(82));
  console.log(' VEREDITO');
  console.log('='.repeat(82));

  const a = v.casos[0];
  const b = v.casos[1];
  console.log('\n  com as 48 bandas a 0,5 ....... ' + a.grausComTinta + '° de 360° com tinta');
  console.log('  com 12 bandas a ZERO ......... ' + b.grausComTinta + '° de 360° com tinta');

  if (b.grausComTinta < a.grausComTinta * 0.95) {
    console.log('\n  >>> AS BANDAS MUDAS DESAPARECEM DO ANEL.');
    console.log('      *' + (a.grausComTinta - b.grausComTinta) + '° de anel desaparecem quando');
    console.log('      12 bandas vao a zero — *um sector inteiro apaga-se.*');
    console.log('\n  ***E e isso que o print do operador mostra: dois arcos,');
    console.log('  e um vazio no meio.***');
  } else {
    console.log('\n  >>> As bandas mudas continuam a desenhar o piso.');
    console.log('      *O vazio do print tem outra causa.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
