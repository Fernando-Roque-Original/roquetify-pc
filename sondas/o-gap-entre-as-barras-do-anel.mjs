#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO DO GAP
 * file: sondas/o-gap-entre-as-barras-do-anel.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e ela nasce da comparacao com o swiftify
 * ===========================================================================
 * O `SpectrumStyle.h` deles tem, no `ring()`:
 *
 *     float gapRatio = 0.032f;     // a barra ocupa 96,8 % do passo
 *
 * *O nosso:*
 *
 *     const larguraFita = Math.max(1.5, passo * 0.7);   // 70 % do passo
 *
 * ***Doze vezes mais folga.*** *E e' isso que faz o nosso anel ler-se como
 * uma ORLA e o deles como um ESPECTRO.*
 *
 * ===========================================================================
 * PORQUE NAO SE MUDA O `0.7` AS CEGAS
 * ===========================================================================
 * *Ha' uma razao historica para o `0.7`: **o halo tinha de caber no passo***
 * (`passo * 0.70` e' a fita; o halo vai a `fita * 1,45`).
 *
 * **Se a fita ocupar 97 % do passo, o halo (1,45x) fica 40 % MAIOR que o
 * passo** — *e aí o `tetoDoHalo` corta-o a `passo`, que e' MENOS que a fita.
 * *O halo desaparecia dentro da barra.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * Para cada valor de `fita` (fracçao do passo), com o `circular|barras`:
 *
 *   1. quantos sectores de 5 graus tem tinta
 *   2. quantos estao VAZIOS  (*o gap*)
 *   3. a tinta total
 *   4. a largura aparente de cada barra
 *
 * *Assim se ve' onde o ganho pára e onde o halo comeca a ser comido.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, alturas, fracoes, cor } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const fracao of fracoes) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    // *A fita e' passo * fracao. O passo sai do n e do raio.*
    // *Nao ha' parametro para ela — *por isso se mede o desenho com o valor
    // atual e se calcula o resto a mao.*
    mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    // *Sectores de 5 graus: 72 no total.*
    const SECTORES = 72;
    const comTinta = new Set();
    let tinta = 0;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        const i = (y * lado + x) * 4;
        if (px[i + 3] <= 32) continue;
        tinta++;
        let ang = Math.atan2(y - cy, x - cx) * 180 / Math.PI;
        if (ang < 0) ang += 360;
        comTinta.add(Math.floor(ang / (360 / SECTORES)));
      }
    }

    // *A largura aparente: quantos pixels por sector cheio, em media.*
    r.push({
      fracao,
      sectoresComTinta: comTinta.size,
      sectoresVazios: SECTORES - comTinta.size,
      tinta,
      grossuraMedia: tinta > 0 ? +(tinta / Math.max(1, comTinta.size)).toFixed(1) : 0,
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

  console.log('='.repeat(80));
  console.log(' O GAP ENTRE AS BARRAS DO ANEL — 72 sectores de 5 graus');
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

  // *So' um valor por agora: o atual (`0.7`). Os outros exigem mexer no
  // codigo — *e esta sonda serve para saber o que esperar.*
  const expr = `(${FUNCAO})(${JSON.stringify({
    lado: LADO, alturas, cor: '#ff00ff', fracoes: [0.7],
  })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  %-10s %14s %14s %10s' 
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'fita'.padEnd(10) + 'sectores c/ tinta'.padStart(18)
    + 'sectores vazios'.padStart(18) + 'tinta'.padStart(10));
  console.log('  ' + '-'.repeat(56));

  for (const x of v) {
    console.log('  ' + String(x.fracao).padEnd(10)
      + String(x.sectoresComTinta + ' de 72').padStart(18)
      + String(x.sectoresVazios).padStart(18)
      + String(x.tinta).padStart(10));
  }

  console.log('\n' + '='.repeat(80));
  console.log(' O QUE ISTO DIZ');
  console.log('='.repeat(80));
  const x = v[0];
  console.log('\n  com a fita a ' + (x.fracao * 100).toFixed(0) + ' % do passo:');
  console.log('    ' + x.sectoresComTinta + ' de 72 sectores tem tinta -> '
    + (100 * x.sectoresComTinta / 72).toFixed(0) + ' % do anel');
  console.log('    ' + x.sectoresVazios + ' sectores VAZIOS');
  console.log('\n  o swiftify `ring()`: gapRatio 0,032 -> a barra ocupa 96,8 %');
  console.log('  >>> os 48 barras + os halos ja\' tocam em '
    + Math.round(100 * 48 * x.fracao / 72) + ' % ou mais do anel.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
