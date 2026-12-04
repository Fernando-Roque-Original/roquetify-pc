#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/de-onde-vem-a-tinta-no-chao.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * MEDIDO em `curva|barras|continuo` (`480x480`):
 *
 *     a BASE da tinta e' `y = 384` em quase todas as colunas
 *     e salta para `y = 472` em `x = 210, 240, 260, 280`
 *
 * *O `yDaBase` do `continuo` e' `baseY = altura − 8 = 472`.*
 * **Entao `384` nao e' a base do desenho — e' outra coisa.** *E `472` sim.*
 *
 * ***Quem desenha em `384`, e por que so' em quatro colunas?***
 *
 * ===========================================================================
 * COMO
 * ===========================================================================
 * Instrumenta o `ctx` e separa as chamadas por OPERACAO (`fill` / `stroke`),
 * guardando a bounding box de cada uma. *Assim se ve' quantos preenchimentos
 * existem e onde cada um vive em Y.*
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { continuo, lado, alturas, desenharSrc } = parametros;
  const mod = await import(desenharSrc);
  const desenhar = mod.desenhar;

  const ops = [];
  const trilha = [];

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const real = c.getContext('2d');

  const box = () => {
    const ys = trilha.map((p) => p.y).filter((y) => typeof y === 'number');
    const xs = trilha.map((p) => p.x).filter((x) => typeof x === 'number');
    return {
      x0: xs.length ? +Math.min(...xs).toFixed(1) : null,
      x1: xs.length ? +Math.max(...xs).toFixed(1) : null,
      y0: ys.length ? +Math.min(...ys).toFixed(1) : null,
      y1: ys.length ? +Math.max(...ys).toFixed(1) : null,
      n: trilha.length,
    };
  };

  const espiao = new Proxy(real, {
    get(alvo, prop) {
      if (prop === 'moveTo') return (x, y) => { trilha.push({ x, y }); return alvo.moveTo(x, y); };
      if (prop === 'lineTo') return (x, y) => { trilha.push({ x, y }); return alvo.lineTo(x, y); };
      if (prop === 'bezierCurveTo') return (a, b, cx, cy, x, y) => {
        trilha.push({ x, y });
        return alvo.bezierCurveTo(a, b, cx, cy, x, y);
      };
      if (prop === 'closePath') return () => { trilha.push({ x: null, y: null }); return alvo.closePath(); };
      if (prop === 'fill') return () => {
        const r = { op: 'fill', fillStyle: String(alvo.fillStyle).slice(0, 30), globalAlpha: alvo.globalAlpha, box: box() };
        ops.push(r);
        trilha.length = 0;
        return alvo.fill();
      };
      if (prop === 'stroke') return () => {
        const r = { op: 'stroke', lineWidth: alvo.lineWidth, globalAlpha: alvo.globalAlpha, box: box() };
        ops.push(r);
        trilha.length = 0;
        return alvo.stroke();
      };
      const v = alvo[prop];
      return typeof v === 'function' ? v.bind(alvo) : v;
    },
    set(a, p, v) { a[p] = v; return true; },
  });

  try {
    desenhar(espiao, {
      alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'curva', fase: 0, cor: '#2fd45f',
      tocando: 1, continuo, batida: 0.5, bater: 0.4, limpar: true,
    });
  } catch (e) {
    return { erro: String(e && e.message || e) };
  }

  return { ops };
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

  console.log('='.repeat(76));
  console.log(' DE ONDE VEM A TINTA NO CHAO — curva | barras');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  for (const continuo of [false, true]) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      continuo, lado: LADO, alturas,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;

    console.log('\n' + '-'.repeat(76));
    console.log(' curva | barras | ' + (continuo ? 'continuo' : 'espelhado'));
    console.log('-'.repeat(76));

    if (v.erro) { console.log('  ERRO: ' + v.erro); continue; }

    for (const op of v.ops) {
      const b = op.box;
      if (!b || b.n === 0) {
        console.log(`  ${op.op.padEnd(7)} (vazio)`);
        continue;
      }
      const extra = op.op === 'fill'
        ? `  fillStyle=${op.fillStyle}`
        : `  lw=${op.lineWidth}`;
      console.log(`  ${op.op.padEnd(7)} pontos=${String(b.n).padEnd(5)}`
        + ` x ${String(b.x0).padStart(5)}..${String(b.x1).padStart(5)}`
        + `  y ${String(b.y0).padStart(5)}..${String(b.y1).padStart(5)}`
        + `  alpha=${op.globalAlpha}${extra}`);
    }
  }

  console.log('\n' + '='.repeat(76));
  console.log(' O QUE PROCURAR: um `fill` ou `stroke` que chegue a y=472 (o chao).');
  console.log('='.repeat(76));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
