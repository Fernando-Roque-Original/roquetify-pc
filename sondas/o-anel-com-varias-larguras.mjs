#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda das LARGURAS, em imagem
 * file: sondas/o-anel-com-varias-larguras.mjs
 *
 * ===========================================================================
 * O QUE O PRINT REVELOU
 * ===========================================================================
 * `ANEL-todas-a-0-5.png`: **um disco magenta CHEIO.** *Sem barras, sem anel,
 * sem nada separado — so' uma mancha com um furo de `3 px` no centro.*
 *
 * *E a distribuicao por raio confirmou:* **a tinta cresce linearmente do
 * centro para fora**, *porque cada anel de raio maior tem mais area.*
 *
 * ***Isso e' um DISCO, nao um anel.***
 *
 * ===========================================================================
 * A CAUSA
 * ===========================================================================
 *     `larguraFita` = `passo * 0,70`
 *     o halo ....... `larguraFita * 1,43` = `passo`
 *
 * ***Os halos das barras vizinhas tocam-se exactamente.*** *48 barras de
 * `21,58 px` num passo de `30,83 px` **mais** halos de `30,83` = o circulo
 * inteiro preenchido.*
 *
 * **Com o sinal todo igual, todas as barras tem o mesmo comprimento — e o
 * "anel" vira um disco.**
 *
 * ===========================================================================
 * A COMPARACAO COM A REFERENCIA DO OPERADOR
 * ===========================================================================
 * *Nas imagens dele as barras sao **finas e separadas** — `3` a `5 px` de
 * largura num passo de `~15 px`. *Razao de **`0,25`**, nao `0,70`.*
 *
 * *E o `AudioVisualKit`, no `radial`:*
 *
 *     `lineWidth: max(1.1, unit / 150)`     <- *`unit` e' o tamanho; `unit/150` num 480 da' `3,2 px`*
 *
 * **Razao de `3,2 / 15,7` = `0,20`.**
 *
 * ***As duas referencias apontam para `0,20` a `0,25`. Nos temos `0,70` — tres
 * vezes mais largo.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * *Desenha o anel com **sete larguras** (patamares de `0,70` a `0,15`) e grava
 * um PNG de cada.*
 *
 * **E mede, em cada um:**
 *     a tinta total
 *     quantos raios tem o desenho (*o anel e' fino ou grosso?*)
 *     a razao tinta/area-do-anel
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, fracoes } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const fracao of fracoes) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    // *O larguraFita nao e' parametro — *mas o passo e' derivado de n.*
    // *Para simular outra largura, desenha-se com mais bandas: o passo
    // encolhe e a razao largura/passo cai.*
    // **O caminho honesto: interpolar n bandas para m e medir.**
    const n = Math.round(alturas.length * 0.70 / fracao);
    const base = alturas.length;
    const interp = [];
    for (let k = 0; k < n; k++) {
      const t = (k / n) * base;
      const i0 = Math.floor(t) % base;
      const i1 = (i0 + 1) % base;
      const f = t - Math.floor(t);
      interp.push(alturas[i0] * (1 - f) + alturas[i1] * f);
    }

    mod.desenhar(ctx, {
      alturas: interp, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    // *a tinta por raio, com 1 px de resolucao*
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

    // *quantos raios tem tinta significativa*
    const maxPorRaio = Math.max(...porRaio);
    const raiosVivos = porRaio.filter((n2) => n2 > maxPorRaio * 0.10).length;

    const g = mod.geometriaDoAnel(lado, lado, n);
    r.push({
      fracao,
      n,
      larguraBarra: +g.larguraBarra.toFixed(2),
      passo: +g.passo.toFixed(2),
      razaoReal: +(g.larguraBarra / g.passo).toFixed(2),
      tinta,
      raiosVivos,
      ficheiro: 'ANEL-f' + String(fracao).replace('.', '-') + '.png',
      png: c.toDataURL('image/png'),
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

  const fs = await import('node:fs');
  const path = await import('node:path');
  const SAIDA = path.resolve(process.cwd(), 'backups', 'analise-visual');
  fs.mkdirSync(SAIDA, { recursive: true });

  console.log('='.repeat(82));
  console.log(' O ANEL COM VARIAS LARGURAS — em imagem, e nao em contagem');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  // *a montanha: um sinal que varia, para o anel ter FORMA*
  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const fracoes = [0.70, 0.50, 0.35, 0.25, 0.20, 0.15];
  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas, fracoes })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  %-9s %5s %10s %9s %9s %10s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'fracao'.padEnd(9) + 'n'.padStart(5) + 'largura'.padStart(10)
    + 'passo'.padStart(9) + 'razao'.padStart(9) + 'tinta'.padStart(10)
    + 'raios'.padStart(8));
  console.log('  ' + '-'.repeat(64));

  for (const x of v) {
    fs.writeFileSync(path.join(SAIDA, x.ficheiro), Buffer.from(x.png.split(',')[1], 'base64'));
    console.log('  ' + String(x.fracao).padEnd(9)
      + String(x.n).padStart(5)
      + String(x.larguraBarra).padStart(10)
      + String(x.passo).padStart(9)
      + String(x.razaoReal).padStart(9)
      + String(x.tinta).padStart(10)
      + String(x.raiosVivos).padStart(8));
  }

  console.log('\n' + '='.repeat(82));
  console.log(' AS REFERENCIAS');
  console.log('='.repeat(82));
  console.log('\n  a imagem do operador ..... `3` a `5 px` num passo de `~15 px`  -> razao **0,25**');
  console.log('  o `radial` deles ......... `unit/150` num 480 = `3,2 px`, passo `15,7`  -> **0,20**');
  console.log('  nos, agora ............... `21,58 / 30,83`  -> **0,70**');

  console.log('\n  Os prints estao em: ' + SAIDA);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
