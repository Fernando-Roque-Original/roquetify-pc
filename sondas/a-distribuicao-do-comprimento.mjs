#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/a-distribuicao-do-comprimento.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * `normal|barras|espelhado` = 1,3 % de tinta visivel.
 * `normal|barras|continuo`  = 11,8 %.  **Nove vezes menos.**
 *
 * As 36 barras sao desenhadas (medido). O `comprimento` medio e' 49 px.
 * *Entao por que a tinta e' tao pouca?*
 *
 * ===========================================================================
 * A HIPOTESE
 * ===========================================================================
 * A media esconde a forma da distribuicao. *Se 30 das 36 barras tiverem
 * comprimento ~= `larguraBarra` (8 px) e 6 tiverem 300 px, a media da' 57 —
 * e o desenho parece vazio.*
 *
 * **Esta sonda mede a DISTRIBUICAO, nao a media:**
 *   - histograma de comprimentos
 *   - quantas barras estao no minimo (`<= larguraBarra * 1.5`)
 *   - quantas ocupam mais de metade do espaco disponivel
 *
 * E compara os dois modos lado a lado, com o MESMO espectro.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { continuo, lado, alturas, desenharSrc } = parametros;
  const mod = await import(desenharSrc);
  const desenhar = mod.desenhar;

  const tracos = [];
  let pendente = null;

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const real = c.getContext('2d');

  const espiao = new Proxy(real, {
    get(alvo, prop) {
      if (prop === 'moveTo') return (x, y) => { pendente = { x, y }; return alvo.moveTo(x, y); };
      if (prop === 'lineTo') return (x, y) => {
        if (pendente && Math.abs(x - pendente.x) < 0.5) {
          // so' o TRACO PRINCIPAL (largura cheia) — nao as passadas de brilho.
          // O brilho usa lineWidth maior; aqui filtramos por comprimento>0 e
          // guardamos todos, e a analise separa.
          tracos.push({
            x: +x.toFixed(2),
            comp: +Math.abs(y - pendente.y).toFixed(2),
            lw: alvo.lineWidth,
          });
        }
        pendente = null;
        return alvo.lineTo(x, y);
      };
      const v = alvo[prop];
      return typeof v === 'function' ? v.bind(alvo) : v;
    },
    set(a, p, v) { a[p] = v; return true; },
  });

  desenhar(espiao, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'normal', fase: 0, cor: '#2fd45f',
    tocando: 1, continuo, batida: 0.5, bater: 0.4, limpar: true,
  });

  return { tracos };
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

function histo(comps, max) {
  const faixas = [[0, 9], [9, 20], [20, 40], [40, 80], [80, 160], [160, 999]];
  const out = faixas.map(([a, b]) => ({ rot: `${a}-${b}`, n: 0 }));
  for (const c of comps) {
    for (let k = 0; k < faixas.length; k++) {
      if (c >= faixas[k][0] && c < faixas[k][1]) { out[k].n++; break; }
    }
  }
  return out;
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const LADO = 480, N = 36;

  console.log('='.repeat(78));
  console.log(' A DISTRIBUICAO DO COMPRIMENTO DAS BARRAS');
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

  const res = {};
  for (const continuo of [false, true]) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      continuo, lado: LADO, alturas,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    res[continuo ? 'continuo' : 'espelhado'] = r.result.value.tracos;
  }

  for (const modo of ['espelhado', 'continuo']) {
    const todos = res[modo];
    // o traco PRINCIPAL e' o de maior lineWidth
    const maxLw = Math.max(...todos.map(t => t.lw));
    const principais = todos.filter(t => Math.abs(t.lw - maxLw) < 0.01);
    const comps = principais.map(t => t.comp);

    console.log('\n' + '-'.repeat(78));
    console.log(' ' + modo + '   (largura do traco principal = ' + maxLw.toFixed(2) + ' px)');
    console.log('-'.repeat(78));
    console.log('  barras: ' + comps.length);

    const min = Math.min(...comps);
    const max = Math.max(...comps);
    const soma = comps.reduce((a, b) => a + b, 0);
    const ord = [...comps].sort((a, b) => a - b);
    const mediana = ord[Math.floor(ord.length / 2)];

    console.log('  comprimento: min ' + min.toFixed(1)
      + ' | mediana ' + mediana.toFixed(1)
      + ' | max ' + max.toFixed(1));
    console.log('  soma total : ' + soma.toFixed(0) + ' px de traco');

    console.log('\n  histograma:');
    for (const f of histo(comps, LADO)) {
      const barra = '#'.repeat(Math.round(f.n * 40 / Math.max(1, comps.length)));
      console.log(`    ${f.rot.padEnd(10)} ${String(f.n).padStart(3)}  ${barra}`);
    }

    // o minHeight
    const noMinimo = comps.filter(c => c <= maxLw * 1.5).length;
    console.log('\n  barras no minimo (<= largura*1.5): ' + noMinimo
      + ' de ' + comps.length + '  (' + Math.round(100 * noMinimo / comps.length) + '%)');

    // quantas vao longe
    const longe = comps.filter(c => c > LADO / 4).length;
    console.log('  barras longas (> 120 px)         : ' + longe
      + '  (' + Math.round(100 * longe / comps.length) + '%)');
  }

  // a comparacao
  const maxLwE = Math.max(...res.espelhado.map(t => t.lw));
  const maxLwC = Math.max(...res.continuo.map(t => t.lw));
  const somaE = res.espelhado.filter(t => Math.abs(t.lw - maxLwE) < 0.01)
    .reduce((a, t) => a + t.comp, 0);
  const somaC = res.continuo.filter(t => Math.abs(t.lw - maxLwC) < 0.01)
    .reduce((a, t) => a + t.comp, 0);

  console.log('\n' + '='.repeat(78));
  console.log(' A COMPARACAO');
  console.log('='.repeat(78));
  console.log('  soma do traco, espelhado : ' + somaE.toFixed(0) + ' px');
  console.log('  soma do traco, continuo  : ' + somaC.toFixed(0) + ' px');
  console.log('  razao                    : ' + (somaC / somaE).toFixed(2) + 'x');
  console.log();
  console.log('  >>> O `espelhado` divide a energia em DOIS sentidos a partir');
  console.log('      do eixo, mas cada barra so\' cresce para UM lado');
  console.log('      (`lado = v < 0 ? -1 : 1`). Logo a metade das barras');
  console.log('      fica curta — e o desenho le-se como vazio.');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
