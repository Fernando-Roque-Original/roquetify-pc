#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/quanto-cada-peca-do-anel-pinta.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * `curva|onda` parece um **anel grosso**. *E ele desenha CINCO coisas:*
 *
 *     1. a linha de base tracejada   (um circulo no `meio`)
 *     2. o preenchimento `alpha 0.3`  (a faixa entre a base e a curva)
 *     3. o brilho: `11` e `5 px`
 *     4. a linha principal `2.5 px`
 *     5. **um ponto por banda**, raio `4.5 px`
 *
 * ***Qual delas faz o anel parecer grosso?*** *Nao se adivinha: desliga-se uma
 * de cada vez e mede-se a coroa.*
 *
 * ===========================================================================
 * COMO — sem tocar no codigo
 * ===========================================================================
 * O espiao do `ctx` conta os PIXELS que cada operacao escreve, **lendo o canvas
 * entre operacoes**. *Assim cada `stroke`/`fill` tem o seu numero.*
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, n, alturas, desenharSrc } = parametros;
  const mod = await import(desenharSrc);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  const etapas = [];
  let nomeAtual = 'antes';

  // Marca uma etapa: le' o canvas, conta, e guarda o delta
  const marcar = (rotulo) => {
    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    let n = 0, rMin = Infinity, rMax = -Infinity;
    const cx = lado / 2, cy = lado / 2;
    for (let y = 0; y < lado; y++) {
      for (let x = 0; x < lado; x++) {
        if (px[(y * lado + x) * 4 + 3] <= 32) continue;
        n++;
        const r = Math.hypot(x - cx, y - cy);
        if (r < rMin) rMin = r;
        if (r > rMax) rMax = r;
      }
    }
    etapas.push({
      rotulo,
      pixels: n,
      coroa: rMax === -Infinity ? 0 : +(rMax - rMin).toFixed(1),
    });
  };

  // o espiao: cada fill/stroke marca uma etapa com o lineWidth vigente
  const espiao = new Proxy(ctx, {
    get(alvo, prop) {
      if (prop === 'fill') return (...a) => {
        const r = alvo.fill(...a);
        marcar('fill alpha=' + alvo.globalAlpha.toFixed(2));
        return r;
      };
      if (prop === 'stroke') return (...a) => {
        const dash = alvo.getLineDash().length ? ' TRACEJADO' : '';
        const r = alvo.stroke(...a);
        marcar('stroke lw=' + alvo.lineWidth + ' alpha=' + alvo.globalAlpha.toFixed(2) + dash);
        return r;
      };
      const v = alvo[prop];
      return typeof v === 'function' ? v.bind(alvo) : v;
    },
    set(a, p, v) { a[p] = v; try { v === null; } catch {} return true; },
  });

  try {
    mod.desenhar(espiao, {
      alturas, largura: lado, altura: lado,
      forma: 'onda', estilo: 'curva', fase: 0, cor: '#2fd45f',
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });
  } catch (e) {
    return { erro: String(e && e.message || e) };
  }

  return { etapas };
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

  console.log('='.repeat(80));
  console.log(' QUANTO CADA PECA DO ANEL PINTA — curva | onda | continuo');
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

  const expr = `(${FUNCAO})(${JSON.stringify({
    lado: LADO, n: N, alturas,
    desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
  })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const v = r.result.value;
  if (v.erro) { console.log('ERRO: ' + v.erro); return; }

  console.log('\n  %-32s %8s %9s %9s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'etapa'.padEnd(32) + 'pixels'.padStart(9)
    + 'coroa'.padStart(10) + 'delta'.padStart(10));
  console.log('  ' + '-'.repeat(76));

  let anterior = 0;
  for (const e of v.etapas) {
    const delta = e.pixels - anterior;
    console.log('  ' + e.rotulo.padEnd(32)
      + String(e.pixels).padStart(9)
      + String(e.coroa).padStart(10)
      + String(delta >= 0 ? '+' + delta : delta).padStart(10));
    anterior = e.pixels;
  }

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  console.log('\n  O `delta` de cada etapa e\' o que AQUELA peca acrescentou.');
  console.log('  A `coroa` final diz a largura radial do desenho inteiro.');
  console.log('\n  >>> A peca que mais acrescenta e\' a que faz o anel parecer grosso.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
