#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/a-faixa-visivel-do-normal.mjs
 *
 * ===========================================================================
 * A CONTRADICAO QUE ESTA SONDA RESOLVE
 * ===========================================================================
 * Duas medidas do MESMO desenho (`normal|barras|espelhado`) discordam:
 *
 *   `a-distribuicao-do-comprimento.mjs`  mediana do traco = ** 90,3 px **
 *   o PNG (`normal-barras-espelhado.png`)  as colunas do meio = ** 4 px **
 *
 * *Nenhuma das duas esta' errada:* elas medem coisas diferentes.
 *
 *   a sonda .... conta o `lineTo` — **a intencao**
 *   o PNG ...... conta o pixel — **o que sobreviveu ao desenho**
 *
 * **A diferenca e' o `ctx.clip()`.** Estava escrito na L1749:
 *
 *     if (!circular && ...) {
 *       fora.rect(0, 0, largura, altura);
 *       fora.addPath(new Path2D(caminhoDaCapa(...)));
 *       ctx.clip(fora, 'evenodd');     // canvas MENOS o disco
 *     }
 *
 * ***O `normal` desenha so' FORA do disco*** — *de proposito, para o efeito
 * nao cobrir a capa.*
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * **Se o `continuo` nasce no CHAO (fora do disco) e aparece, e o `espelhado`
 * nasce no EIXO (dentro do disco) e some — o eixo esta' dentro do recorte.**
 *
 * Esta sonda mede, em pixels:
 *   1. onde a tinta do `continuo` vive (a faixa de Y)
 *   2. onde a tinta do `espelhado` vive
 *   3. onde o DISCO esta' (o recorte) — medido desenhando um rect cheio com
 *      o mesmo clip
 *
 * *Assim a correcao deixa de ser um palpite.*
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { modo, lado, alturas, desenharSrc, cor } = parametros;
  const mod = await import(desenharSrc);
  const desenhar = mod.desenhar;

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  try {
    desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'normal', fase: 0, cor,
      tocando: 1, continuo: modo === 'continuo',
      batida: 0.5, bater: 0.4, limpar: true,
    });
  } catch (e) {
    return { erro: String(e && e.message || e) };
  }

  // ler os pixels
  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;

  // por coluna: a faixa de Y com tinta
  const colunas = [];
  for (let x = 0; x < lado; x++) {
    let y0 = -1, y1 = -1, n = 0;
    for (let y = 0; y < lado; y++) {
      const i = (y * lado + x) * 4;
      if (px[i + 3] > 32) {
        if (y0 < 0) y0 = y;
        y1 = y;
        n++;
      }
    }
    colunas.push({ x, y0, y1, n });
  }

  return {
    colunas,
    png: c.toDataURL('image/png'),
  };
}
`;

const FUNCAO_DISCO = `
async (parametros) => {
  const { lado, desenharSrc } = parametros;
  const mod = await import(desenharSrc);

  // O caminho da capa — o mesmo que o clip usa.
  // Tentamos no modulo do desenho e, depois, no visualizador.mjs.
  let caminhoDaCapa = mod.caminhoDaCapa;
  if (!caminhoDaCapa) {
    const v = await import('./src/visualizador.mjs?bust=' + Date.now());
    caminhoDaCapa = v.caminhoDaCapa;
  }
  if (typeof caminhoDaCapa !== 'function') {
    return { erro: 'caminhoDaCapa nao encontrado' };
  }

  const { path } = caminhoDaCapa(lado, lado, 0);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // pintar TUDO, com o MESMO clip do normal
  const fora = new Path2D();
  fora.rect(0, 0, lado, lado);
  fora.addPath(new Path2D(path));
  ctx.save();
  ctx.clip(fora, 'evenodd');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, lado, lado);
  ctx.restore();

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;

  // a coluna central: onde o disco comeca e acaba em Y
  const cx = Math.floor(lado / 2);
  let y0 = -1, y1 = -1;
  const pintado = [];
  for (let y = 0; y < lado; y++) {
    const i = (y * lado + cx) * 4;
    const tem = px[i + 3] > 32;
    pintado.push(tem ? 1 : 0);
    if (tem) { if (y0 < 0) y0 = y; y1 = y; }
  }

  // o miolo (nao pintado) na coluna central
  let mioloIni = -1, mioloFim = -1;
  for (let y = 1; y < lado - 1; y++) {
    if (!pintado[y] && pintado[y - 1]) mioloIni = y;
    if (!pintado[y] && pintado[y + 1] && mioloIni >= 0 && mioloFim < 0) mioloFim = y;
  }

  return { y0, y1, mioloIni, mioloFim, temPath: true };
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
  const LADO = 480, N = 36;

  console.log('='.repeat(78));
  console.log(' A FAIXA VISIVEL DO normal — o recorte do disco');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  // ---------------------------------------------------------------------
  // 1. o disco (o recorte)
  // ---------------------------------------------------------------------
  console.log('\n[1] O RECORTE DO DISCO');
  const rd = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO_DISCO})(${JSON.stringify({ lado: LADO })})`,
    awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const disco = rd.result.value;
  if (disco.erro) {
    console.log('  ERRO: ' + disco.erro);
  } else {
    console.log('  coluna central (x=' + (LADO / 2) + '):');
    console.log('    tinta (fora do disco) de y=' + disco.y0 + ' a y=' + disco.y1);
    console.log('    o MIOLO nao pintado    de y=' + disco.mioloIni
      + ' a y=' + disco.mioloFim);
    console.log('    -> o disco ocupa o centro de y=' + disco.mioloIni
      + ' a ' + disco.mioloFim);
  }

  // ---------------------------------------------------------------------
  // 2. os dois modos
  // ---------------------------------------------------------------------
  for (const modo of ['espelhado', 'continuo']) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      modo, lado: LADO, alturas, cor: '#2fd45f',
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;

    console.log('\n[2] ' + modo.toUpperCase());
    if (v.erro) { console.log('  ERRO: ' + v.erro); continue; }

    const comTinta = v.colunas.filter(c => c.n > 0);
    console.log('  colunas com tinta: ' + comTinta.length + ' de ' + LADO);

    // a coluna central e duas de amostra
    for (const x of [6, 120, 240, 360, 473]) {
      const c = v.colunas[x];
      if (!c) continue;
      console.log(`    x=${String(x).padEnd(4)} pixels=${String(c.n).padEnd(4)}`
        + (c.n ? ` y ${c.y0}..${c.y1}` : ' (vazia)'));
    }

    // a media de pixels por coluna NAO-vazia
    const med = comTinta.reduce((a, c) => a + c.n, 0) / Math.max(1, comTinta.length);
    console.log('  media de pixels por coluna com tinta: ' + med.toFixed(1));

    // quantas colunas tem tinta FORA do miolo do disco
    if (!disco.erro) {
      const foraDoMiolo = comTinta.filter(c => {
        const ys = [];
        if (c.y0 >= 0 && c.y0 < disco.mioloIni) ys.push(1);
        if (c.y1 > disco.mioloFim) ys.push(1);
        return ys.length > 0;
      }).length;
      console.log('  colunas com tinta FORA do miolo do disco: ' + foraDoMiolo);
    }
  }

  console.log('\n' + '='.repeat(78));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
