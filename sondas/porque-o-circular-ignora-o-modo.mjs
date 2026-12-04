#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-o-circular-ignora-o-modo.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * MEDIDO em `sondas/analise-visual-de-agora.mjs`:
 *
 *     circular|barras|espelhado  hash c0cab71c
 *     circular|barras|continuo   hash c0cab71c   <- O MESMO
 *     circular|onda|espelhado    hash 9e575476
 *     circular|onda|continuo     hash 9e575476   <- O MESMO
 *
 * **O `circular` e' o estilo PADRAO do app.** O botao de modo existe, o usuario
 * clica, e nada muda.
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 * Nao desenha: **instrumenta o `ctx`** e conta as chamadas. Compara
 * espelhado x continuo e responde:
 *
 *   - o `continuo` chega ao ramo circular? (quantas chamadas mudam)
 *   - quais coordenadas sao diferentes?
 *   - o problema e' o dado nao chegar, ou chegar e nao ser usado?
 *
 * Esta e' a distincao do `#192` do projeto: *"uma correcao que nao chega ao
 * ponto de chamada nao e' correcao"* — e *"uma funcao que nao aceita o dado
 * nao pode reagir a ele"*. Sao dois defeitos diferentes, e a cura difere.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { estilo, forma, continuo, lado, alturas, desenharSrc } = parametros;
  const mod = await import(desenharSrc);
  const desenhar = mod.desenhar;

  // -------------------------------------------------------------------
  // O ctx ESPIAO — grava toda chamada que recebe numeros
  // -------------------------------------------------------------------
  const chamadas = [];
  const nomes = ['moveTo','lineTo','arc','arcTo','bezierCurveTo',
                 'quadraticCurveTo','rect','fill','stroke','closePath',
                 'fillRect','strokeRect','save','restore','clip'];

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const real = c.getContext('2d');

  const espiao = new Proxy(real, {
    get(alvo, prop) {
      const v = alvo[prop];
      if (typeof v === 'function' && nomes.includes(prop)) {
        return (...args) => {
          chamadas.push([prop, args.map(a =>
            typeof a === 'number' ? +a.toFixed(2) : (a == null ? null : '?'))]);
          return v.apply(alvo, args);
        };
      }
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, valor) {
      alvo[prop] = valor;
      return true;
    },
  });

  try {
    desenhar(espiao, {
      alturas, largura: lado, altura: lado,
      forma, estilo, fase: 0, cor: '#2fd45f', tocando: 1, continuo,
      batida: 0.5, bater: 0.4, limpar: true,
    });
  } catch (e) {
    return { erro: String(e && e.message || e), chamadas };
  }

  return { chamadas, total: chamadas.length };
}
`;

function resumo(chamadas) {
  const por = {};
  for (const [n] of chamadas) por[n] = (por[n] || 0) + 1;
  return por;
}

function diferenca(a, b) {
  // comparar chamada a chamada, na ordem
  const n = Math.max(a.length, b.length);
  const difs = [];
  for (let i = 0; i < n; i++) {
    const x = JSON.stringify(a[i] ?? null);
    const y = JSON.stringify(b[i] ?? null);
    if (x !== y) difs.push({ i, espelhado: a[i] ?? null, continuo: b[i] ?? null });
  }
  return difs;
}

async function conectar(porta) {
  const base = `http://127.0.0.1:${porta}`;
  const lista = await fetch(`${base}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  if (!pag.length) throw new Error('sem pagina');
  const alvo = pag.find(p => (p.url || '').includes('4173')) || pag[0];

  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });

  let seq = 0;
  const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const { ok, erro } = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) erro(new Error(JSON.stringify(m.error)));
      else ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar, alvo };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' POR QUE O CIRCULAR IGNORA O MODO');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: 36 }, (_, k) => {
    const p = k / 36;
    return Math.max(0.04, Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2)));
  });

  const casos = [['circular', 'barras'], ['circular', 'onda']];

  for (const [estilo, forma] of casos) {
    console.log('\n' + '-'.repeat(76));
    console.log(' ' + estilo + ' | ' + forma);
    console.log('-'.repeat(76));

    const res = {};
    for (const continuo of [false, true]) {
      const expr = `(${FUNCAO})(${JSON.stringify({
        estilo, forma, continuo, lado: 480, alturas,
        desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
      })})`;
      const r = await cdp.enviar('Runtime.evaluate', {
        expression: expr, awaitPromise: true, returnByValue: true,
        timeout: 30000,
      });
      res[continuo ? 'continuo' : 'espelhado'] = r.result.value;
    }

    const A = res.espelhado, B = res.continuo;
    if (A.erro || B.erro) {
      console.log('  ERRO: ' + (A.erro || B.erro));
      continue;
    }

    console.log('\n  chamadas ao ctx:');
    console.log('    espelhado : ' + A.total);
    console.log('    continuo  : ' + B.total);

    const difs = diferenca(A.chamadas, B.chamadas);
    console.log('\n  chamadas DIFERENTES entre os dois modos: ' + difs.length);

    if (difs.length === 0) {
      console.log('\n  >>> O `continuo` NAO MUDA NADA neste ramo.');
      console.log('      Nenhuma coordenada difere. O modo chega a funcao');
      console.log('      (o parametro existe) mas o ramo `' + estilo + '`');
      console.log('      nao o consulta.');
    } else {
      console.log('\n  primeiras 10 diferencas:');
      for (const d of difs.slice(0, 10)) {
        console.log('    #' + d.i);
        console.log('      espelhado: ' + JSON.stringify(d.espelhado));
        console.log('      continuo : ' + JSON.stringify(d.continuo));
      }
    }

    // quantas por tipo
    const pa = resumo(A.chamadas), pb = resumo(B.chamadas);
    console.log('\n  distribuicao:');
    for (const k of new Set([...Object.keys(pa), ...Object.keys(pb)])) {
      const x = pa[k] || 0, y = pb[k] || 0;
      const marca = x !== y ? '  <- MUDA' : '';
      console.log(`    ${k.padEnd(18)} esp=${String(x).padEnd(5)} cont=${String(y).padEnd(5)}${marca}`);
    }
  }

  console.log('\n' + '='.repeat(76));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
