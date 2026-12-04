#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-o-anel-ignora-o-modo.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * Depois de remover o preenchimento, `curva|onda|espelhado` e
 * `curva|onda|continuo` passaram a dar o **MESMO hash** (`ac2f98f0`).
 *
 * *A formula do raio e' diferente nos dois modos:*
 *
 *     `espelhado` ... `meio + t * amp`
 *     `continuo` .... `(meio − amp) + (t+1)/2 * (topo − (meio − amp))`
 *
 * ***Entao por que a mesma imagem?***
 *
 * ===========================================================================
 * A HIPOTESE
 * ===========================================================================
 * *Se `topo` for proximo de `meio + amp`, as duas formulas dao QUASE o mesmo
 * raio para todo `t`.*
 *
 *     `espelhado` em `t=+1` .. `meio + amp`
 *     `continuo`  em `t=+1` .. `topo`
 *
 * *Logo, se `topo ≈ meio + amp`, os dois desenham a MESMA faixa.*
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, n, alturas, desenharSrc, continuo } = parametros;
  const mod = await import(desenharSrc);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // =====================================================================
  // MEDIR O RAIO PELO CANVAS — nao por heuristica de stroke
  // =====================================================================
  // A primeira versao tentou gravar os lineTo "no 3.o stroke" e deu
  // "sem pontos": a heuristica estava errada.
  //
  // O canvas nao mente: para cada ANGULO, o raio de tinta mais distante
  // do centro E' o raio da curva naquele angulo. E' o que o olho ve'.
  // =====================================================================
  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma: 'onda', estilo: 'curva', fase: 0, cor: '#2fd45f',
    tocando: 1, continuo, batida: 0, bater: 0, limpar: true,
  });

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;

  // para cada um de 360 angulos, o raio MAXIMO com tinta
  const raios = new Array(360).fill(null);
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      if (px[(y * lado + x) * 4 + 3] <= 64) continue;
      const dx = x - cx, dy = y - cy;
      const r = Math.hypot(dx, dy);
      let a = Math.round((Math.atan2(dy, dx) * 180) / Math.PI);
      if (a < 0) a += 360;
      if (a >= 360) a -= 360;
      if (raios[a] === null || r > raios[a]) raios[a] = +r.toFixed(2);
    }
  }

  return { raios };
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
  console.log(' PORQUE O ANEL DA CURVA IGNORA O MODO');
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
      lado: LADO, n: N, alturas, continuo,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    res[continuo ? 'continuo' : 'espelhado'] = r.result.value;
  }

  for (const modo of ['espelhado', 'continuo']) {
    const raios = res[modo].raios;
    if (!raios || !raios.length) { console.log(`\n  ${modo}: sem pontos`); continue; }
    const min = Math.min(...raios), max = Math.max(...raios);
    console.log(`\n  ${modo}:`);
    console.log(`    pontos ......... ${raios.length}`);
    console.log(`    raio min ....... ${min}`);
    console.log(`    raio max ....... ${max}`);
    console.log(`    AMPLITUDE ...... ${(max - min).toFixed(2)} px`);
    console.log(`    amostra ........ ${raios.slice(0, 10).join(', ')}`);
  }

  // a comparacao ponto a ponto
  const e = res.espelhado.raios || [];
  const c2 = res.continuo.raios || [];
  const n = Math.min(e.length, c2.length);
  let iguais = 0, maxDif = 0;
  for (let k = 0; k < n; k++) {
    const d = Math.abs(e[k] - c2[k]);
    if (d < 0.5) iguais++;
    if (d > maxDif) maxDif = d;
  }
  console.log('\n' + '-'.repeat(78));
  console.log(' A COMPARACAO, ponto a ponto (os mesmos ' + n + ' pontos)');
  console.log('-'.repeat(78));
  console.log('  raios praticamente iguais (<0,5 px): ' + iguais + ' de ' + n
    + '  (' + (100 * iguais / Math.max(1, n)).toFixed(0) + '%)');
  console.log('  maior diferenca encontrada .......: ' + maxDif.toFixed(2) + ' px');

  console.log('\n' + '='.repeat(78));
  if (iguais / Math.max(1, n) > 0.9) {
    console.log(' >>> Os dois modos desenham QUASE O MESMO ANEL.');
    console.log('     A formula difere; o RESULTADO nao.');
  } else {
    console.log(' >>> Os modos desenham aneis diferentes.');
    console.log('     O hash igual veio de outra coisa.');
  }
  console.log('='.repeat(78));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
