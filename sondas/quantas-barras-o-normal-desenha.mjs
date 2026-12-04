#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/quantas-barras-o-normal-desenha.mjs
 *
 * ===========================================================================
 * A PERGUNTA EXATA
 * ===========================================================================
 * `normal|barras|espelhado` pinta 3325 px. O PNG mostra um traco horizontal
 * e duas colunas nas bordas. **As barras do meio nao existem.**
 *
 * Ja' medi:
 *   - 252 chamadas de `lineTo` vertical
 *   - apenas DOIS valores de `x`: 6.7 e 473.3
 *   - comprimento medio 49 px (nao sao pontos)
 *
 * *Entao o `x` e' que nao varia.* **Esta sonda raspou o `i`.**
 *
 * ===========================================================================
 * COMO
 * ===========================================================================
 * O `x = i * passo + passo / 2` e' calculado DENTRO de `tracarBarra`. *Nao ha'
 * como ver o `i` de fora* — mas ha' como INVERTER a conta:
 *
 *     `i = (x - passo / 2) / passo`
 *
 * *Com `passo = largura / n`, cada `x` medido da' o `i` que o produziu.*
 * **Se todos os `x` derem `i` inteiro em `{0, n-1}`, o laco desenha so' as
 * pontas.**
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { continuo, lado, n, alturas, desenharSrc } = parametros;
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
          tracos.push({ x: +x.toFixed(3), y0: pendente.y, y1: y });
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

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';
  const LADO = 480, N = 36;

  console.log('='.repeat(78));
  console.log(' QUANTAS COLUNAS O normal|barras REALMENTE DESENHA');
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

  const passo = LADO / N;

  for (const continuo of [false, true]) {
    const rot = continuo ? 'continuo' : 'espelhado';
    const expr = `(${FUNCAO})(${JSON.stringify({
      continuo, lado: LADO, n: N, alturas,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;

    console.log('\n' + '-'.repeat(78));
    console.log(' normal | barras | ' + rot + '   (passo esperado = ' + passo.toFixed(3) + ')');
    console.log('-'.repeat(78));

    const tracos = v.tracos || [];
    // agrupa por x
    const porX = new Map();
    for (const t of tracos) {
      porX.set(t.x, (porX.get(t.x) || 0) + 1);
    }
    const xs = [...porX.keys()].sort((a, b) => a - b);

    console.log('  tracos totais    : ' + tracos.length);
    console.log('  colunas distintas: ' + xs.length + '  (esperado: ' + N + ')');
    console.log('  x minimo         : ' + (xs[0] ?? '?'));
    console.log('  x maximo         : ' + (xs[xs.length - 1] ?? '?'));

    // inverte a formula: i = (x - passo/2) / passo
    console.log('\n  os `i` reconstruidos de cada coluna:');
    for (const x of xs.slice(0, 14)) {
      const ii = (x - passo / 2) / passo;
      console.log(`    x=${String(x).padEnd(9)} -> i=${ii.toFixed(3)}`
        + `   (${porX.get(x)} traco(s))`);
    }
    if (xs.length > 14) console.log('    ... e mais ' + (xs.length - 14) + ' coluna(s)');

    // o veredito
    const indices = xs.map(x => Math.round((x - passo / 2) / passo));
    const distintos = new Set(indices);
    console.log('\n  indices inteiros distintos: ' + distintos.size);
    if (distintos.size < N) {
      const faltam = [];
      for (let k = 0; k < N; k++) if (!distintos.has(k)) faltam.push(k);
      console.log('  **FALTAM as barras**: ' + faltam.length + ' de ' + N);
      console.log('     ' + faltam.join(', '));
    } else {
      console.log('  todas as ' + N + ' barras foram desenhadas');
    }
  }

  console.log('\n' + '='.repeat(78));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
