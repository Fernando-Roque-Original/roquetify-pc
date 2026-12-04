#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO
 * file: sondas/os-numeros-do-anel-da-curva.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * `curva|onda` desenha um **anel grosso com uma protuberancia** — *nao uma
 * curva.* *E o manual V3 diz:*
 *
 *     «a curva nao pode parecer um simples risco solto atras do disco»
 *     «cada estilo precisa de geometria propria»
 *
 * *A suspeita, lida no codigo (`desenharCurvaEmAnel`, L~390):*
 *
 *     `const topo   = raioCanvas - 8;`
 *     `const fora   = max(2, topo - meio);`
 *     `const dentro = max(2, meio - raioCapa - 2);`
 *     `const amp    = min(fora, dentro);`      <- ** o MENOR manda **
 *
 * *Se `dentro` for muito menor que `fora`, a amplitude fica esmagada — *e o
 * anel inteiro grosso e' so' o traco.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * Os numeros que a funcao calcula, e depois os PIXELS que ela pinta:
 *
 *   1. `meio`, `topo`, `raioCapa`, `fora`, `dentro`, `amp` — em 3 tamanhos
 *   2. o raio MINIMO e MAXIMO com tinta (a coroa) — *se `max − min` for
 *      proximo de `amp`, a curva usa a amplitude toda*
 *   3. quantas faixas radiais distintas tem tinta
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

  let desenhadas = 0;
  try {
    desenhadas = mod.desenhar(ctx, {
      alturas, largura: lado, altura: lado,
      forma: 'onda', estilo: 'curva', fase: 0, cor: '#2fd45f',
      tocando: 1, continuo, batida: 0, bater: 0, limpar: true,
    }) || 0;
  } catch (e) {
    return { erro: String(e && e.message || e) };
  }

  // os pixels
  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;
  const cx = lado / 2, cy = lado / 2;

  // a coroa: raio minimo e maximo COM tinta
  let rMin = Infinity, rMax = -Infinity;
  const raios = new Set();
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      if (px[(y * lado + x) * 4 + 3] <= 32) continue;
      const r = Math.hypot(x - cx, y - cy);
      if (r < rMin) rMin = r;
      if (r > rMax) rMax = r;
      raios.add(Math.round(r));
    }
  }

  return {
    desenhadas,
    raioMin: rMin === Infinity ? null : +rMin.toFixed(1),
    raioMax: rMax === -Infinity ? null : +rMax.toFixed(1),
    coroas: raios.size,
  };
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
  const N = 36;

  console.log('='.repeat(78));
  console.log(' OS NUMEROS DO ANEL DA CURVA — curva | onda');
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

  for (const lado of [351, 480, 600]) {
    const raioCanvas = lado / 2;
    const raioCapa = lado * 0.4095;

    // a conta que a funcao faz (reproduzida aqui para comparar)
    // `meioEfetivoDoAnel` nao e' trivial; medimos o que ela DEVOLVE pintando.
    console.log('\n' + '-'.repeat(78));
    console.log(' canvas ' + lado + 'x' + lado);
    console.log('-'.repeat(78));
    console.log(`  raioCanvas ......... ${raioCanvas}`);
    console.log(`  raioCapa ........... ${raioCapa.toFixed(1)}`);
    console.log(`  topo (raioCanvas-8)  ${raioCanvas - 8}`);

    for (const continuo of [false, true]) {
      const expr = `(${FUNCAO})(${JSON.stringify({
        lado, n: N, alturas, continuo,
        desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
      })})`;
      const r = await cdp.enviar('Runtime.evaluate', {
        expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
      });
      const v = r.result.value;
      const rot = continuo ? 'continuo' : 'espelhado';

      if (v.erro) { console.log(`  ${rot}: ERRO ${v.erro}`); continue; }

      const espessura = v.raioMax - v.raioMin;
      console.log(`\n  ${rot}:`);
      console.log(`    a tinta vive no raio ... ${v.raioMin} .. ${v.raioMax}`);
      console.log(`    a COROA (max-min) ...... ${espessura.toFixed(1)} px`);
      console.log(`    faixas radiais com tinta ${v.coroas}`);

      // o espaco disponivel entre a capa e a borda
      const espaco = (raioCanvas - 8) - raioCapa;
      console.log(`    espaco capa->borda ..... ${espaco.toFixed(1)} px`);
      console.log(`    a coroa usa ............ ${(100 * espessura / espaco).toFixed(1)} % dele`);
    }
  }

  console.log('\n' + '='.repeat(78));
  console.log(' LEITURA');
  console.log('='.repeat(78));
  console.log(`
  *Se a COROA for estreita e o espaco capa->borda for grande, a amplitude
  esta' esmagada* — *e o anel le'-se como um traco grosso, nao como curva.*

  > ### ***"Um anel que ocupa 20% do espaco que tem nao e' um anel fino:
  > ### e' um anel que nao usa o que tem."***
`);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
