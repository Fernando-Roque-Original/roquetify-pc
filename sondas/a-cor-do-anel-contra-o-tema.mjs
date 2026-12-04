#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO DA COR
 * file: sondas/a-cor-do-anel-contra-o-tema.mjs
 *
 * ===========================================================================
 * O DEFEITO APONTADO PELO OPERADOR
 * ===========================================================================
 * > ### ***«nossas cores tem que respeitar aos temas — *esse já é um erro do
 * > ### `circular` com barras que não estão seguindo a cor do tema»***
 *
 * **A causa, lida no codigo** (`visualizador-desenho.mjs`):
 *
 *     const MATIZES_DO_ANEL = { SALTO: 120, ... }
 *     const matiz = semente + SALTO * progress;    // semente = matiz do --brand
 *
 * *`120°` e' **um terco da roda de cor**.* *A conta, a mao:*
 *
 *     tema magenta (300) .. 300 -> 0   -> 60    (*magenta, VERMELHO, AMARELO*)
 *     tema azul    (210) .. 210 -> 270 -> 330   (*azul, pURPURA, rosa*)
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * Para cada um de 8 temas:
 *
 *   1. desenha o `circular|barras` com aquele tema
 *   2. le', em cada coluna, a **matiz** da tinta
 *   3. calcula a **distancia angular** ao `--brand` daquele tema
 *   4. devolve o **maximo** e a **media**
 *
 * ***O criterio: nenhuma barra a mais de `34°` do tema.***
 * *Hoje espera-se `120°` — *que e' a traicao medida.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

// *Oito temas, com o `--brand` que o app usa. Cores puras: a matiz le-se sem ambiguidade.*
const TEMAS = [
  { nome: 'magenta', cor: '#ff00ff' },
  { nome: 'azul', cor: '#0080ff' },
  { nome: 'verde', cor: '#00c46a' },
  { nome: 'laranja', cor: '#ff7a00' },
  { nome: 'vermelho', cor: '#ff0033' },
  { nome: 'ciano', cor: '#00e5ff' },
  { nome: 'roxo', cor: '#7a00ff' },
  { nome: 'amarelo', cor: '#ffd200' },
];

const FUNCAO = `
async (parametros) => {
  const { lado, alturas, desenharSrc, cor } = parametros;
  const mod = await import(desenharSrc);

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

  // *A matiz de cada pixel com tinta, agrupada por ANGULO.*
  const matizesPorAngulo = new Map();
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const i = (y * lado + x) * 4;
      const a = px[i + 3];
      if (a <= 64) continue;
      const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
      const max = Math.max(r, g, b), min = Math.min(r, g, b);
      const d = max - min;
      // *so' a tinta SATURADA: pixels quase cinzentos nao tem matiz legivel*
      if (d < 0.18) continue;
      let h;
      if (max === r) h = ((g - b) / d) % 6;
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h = ((h * 60) % 360 + 360) % 360;

      let ang = Math.round((Math.atan2(y - cy, x - cx) * 180) / Math.PI);
      if (ang < 0) ang += 360;
      if (ang >= 360) ang -= 360;
      const chave = Math.floor(ang / 10) * 10;   // *36 sectores de 10 graus*
      if (!matizesPorAngulo.has(chave)) matizesPorAngulo.set(chave, []);
      matizesPorAngulo.get(chave).push(h);
    }
  }

  // *A matiz MEDIA de cada sector — e a distancia ao tema.*
  const temas = [];
  for (const [ang, lista] of matizesPorAngulo) {
    // *media CIRCULAR de matizes: somar senos e cosenos, nao graus*
    let sx = 0, sy = 0;
    for (const h of lista) {
      sx += Math.cos((h * Math.PI) / 180);
      sy += Math.sin((h * Math.PI) / 180);
    }
    const media = ((Math.atan2(sy / lista.length, sx / lista.length) * 180) / Math.PI + 360) % 360;
    temas.push({ ang, matiz: +media.toFixed(1), n: lista.length });
  }

  return { sectores: temas };
}
`;

function matizDeHex(hex) {
  const h = hex.replace('#', '');
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const d = max - min;
  if (d === 0) return 0;
  let x;
  if (max === r) x = ((g - b) / d) % 6;
  else if (max === g) x = (b - r) / d + 2;
  else x = (r - g) / d + 4;
  return ((x * 60) % 360 + 360) % 360;
}

function distancia(a, b) {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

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

  console.log('='.repeat(84));
  console.log(' A COR DO ANEL CONTRA O TEMA — a distancia angular, em graus');
  console.log('='.repeat(84));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  console.log('\n  %-12s %8s %10s %10s %10s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'tema'.padEnd(12) + 'matiz'.padStart(8)
    + 'dist.max'.padStart(11) + 'dist.media'.padStart(12) + 'sectores'.padStart(11));
  console.log('  ' + '-'.repeat(60));

  let piorGeral = 0;
  const linhas = [];

  for (const tema of TEMAS) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      lado: LADO, alturas, cor: tema.cor,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
    });
    const v = r.result.value;
    if (!v || v.erro) { console.log(`  ${tema.nome}: ERRO ${v && v.erro}`); continue; }

    const h0 = matizDeHex(tema.cor);
    const dists = v.sectores.map((s) => distancia(s.matiz, h0));
    const max = Math.max(...dists);
    const media = dists.reduce((a, b) => a + b, 0) / dists.length;
    if (max > piorGeral) piorGeral = max;

    console.log('  ' + tema.nome.padEnd(12)
      + String(Math.round(h0)).padStart(8)
      + String(Math.round(max)).padStart(11)
      + String(Math.round(media)).padStart(12)
      + String(v.sectores.length).padStart(11)
      + (max > 34 ? '  <<< FORA DO TEMA' : ''));

    linhas.push({ tema: tema.nome, max, media, sectores: v.sectores.length });
  }

  console.log('\n' + '='.repeat(84));
  console.log(' VEREDITO');
  console.log('='.repeat(84));
  console.log('  pior distancia ao tema ... ' + Math.round(piorGeral) + '°');
  console.log('  criterio do plano ........ 34°');

  if (piorGeral > 34) {
    console.log('\n  >>> FALHA: o anel sae da familia de cor do tema.');
    console.log('      *Cura: `MATIZES_DO_ANEL.SALTO` de 120 para 34.*');
  } else {
    console.log('\n  >>> PASSA: todas as barras ficam dentro de 34° do tema.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
