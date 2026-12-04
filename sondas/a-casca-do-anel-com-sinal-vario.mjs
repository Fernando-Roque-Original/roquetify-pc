#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda da VARIACAO DO RAIO
 * file: sondas/a-casca-do-anel-com-sinal-vario.mjs
 *
 * ===========================================================================
 * O QUE O SWIFTIFY DIZ, e o que nos fazemos
 * ===========================================================================
 * `SpectrumStyle.h`, `ring()`:
 *
 *     float baseLevel   = 0.02f;    // a barra em REPOUSO
 *     float levelScale  = 1.12f;    // quanto cresce com o sinal
 *     float minimumHeight = 2;      // e o minimo ABSOLUTO, em px
 *
 * *O nosso:*
 *
 *     export const PISO_DO_RAIO = 0.35;    // 35 % do raio, SEMPRE
 *
 * ***O `0.02` deles e' `0.35` nosso — dezassete vezes maior.***
 *
 * ===========================================================================
 * PORQUE ISSO SE VE
 * ===========================================================================
 * *Com um sinal que varia de `0` a `1`, a barra deles vai de `2 %` a `114 %`
 * — *uma amplitude de `112 %`.*
 *
 * *A nossa vai de `35 %` a `35 % + v * 9` — mas o `v` e' limitado a `1` pelo
 * `meio * 0.045` do tecto.*
 *
 * **A pergunta desta sonda: quanto do raio a barra percorre, de facto?**
 *
 * *Se ela percorrer pouco, o anel le-se como uma orla com um pisca-pisca.*
 * *Se percorrer muito, le-se como um espectro.*
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, cor, n, casos } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());
  const r = [];

  for (const caso of casos) {
    const c = document.createElement('canvas');
    c.width = lado; c.height = lado;
    const ctx = c.getContext('2d', { willReadFrequently: true });

    mod.desenhar(ctx, {
      alturas: caso.alturas, largura: lado, altura: lado,
      forma: 'barras', estilo: 'circular', fase: 0, cor,
      tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    });

    const img = ctx.getImageData(0, 0, lado, lado);
    const px = img.data;
    const cx = lado / 2, cy = lado / 2;

    // *Para cada um dos n raios, a distancia MAXIMA com tinta.*
    const raios = [];
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 - Math.PI / 2;
      const dx = Math.cos(a), dy = Math.sin(a);
      let maxR = 0;
      for (let d = 1; d < lado / 2; d++) {
        const x = Math.round(cx + dx * d);
        const y = Math.round(cy + dy * d);
        if (x < 0 || y < 0 || x >= lado || y >= lado) break;
        const i = (y * lado + x) * 4;
        if (px[i + 3] > 32) maxR = d;
      }
      raios.push(maxR);
    }

    const meio = lado / 2;
    r.push({
      nome: caso.nome,
      raioMin: Math.min(...raios),
      raioMax: Math.max(...raios),
      // *em fraccao do meio do canvas*
      minRel: +(Math.min(...raios) / meio).toFixed(3),
      maxRel: +(Math.max(...raios) / meio).toFixed(3),
      // *quanto da altura a barra percorre: a AMPLITUDE do desenho*
      amplitude: +((Math.max(...raios) - Math.min(...raios)) / meio).toFixed(3),
      raios,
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

  console.log('='.repeat(82));
  console.log(' A CASCA DO ANEL COM SINAIS DIFERENTES — quanta altura a barra percorre');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const fazer = (nome, fn) => ({
    nome,
    alturas: Array.from({ length: N }, (_, k) => Math.max(0, Math.min(1, fn(k / N)))),
  });

  const casos = [
    // *silêncio: tudo a zero*
    fazer('silencio', () => 0),
    // *um pico só*
    fazer('um pico', (p) => Math.exp(-Math.pow(p / 0.08, 2))),
    // *a montanha das sondas*
    fazer('montanha', (p) => Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))),
    // *tudo a meio*
    fazer('tudo 0.5', () => 0.5),
    // *tudo cheio*
    fazer('tudo 1.0', () => 1.0),
  ];

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', n: N, casos })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  %-14s %10s %10s %12s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'sinal'.padEnd(14) + 'raio min'.padStart(10)
    + 'raio max'.padStart(10) + 'amplitude'.padStart(12));
  console.log('  ' + '-'.repeat(50));

  for (const x of v) {
    console.log('  ' + x.nome.padEnd(14)
      + String((x.minRel * 100).toFixed(0) + ' %').padStart(10)
      + String((x.maxRel * 100).toFixed(0) + ' %').padStart(10)
      + String((x.amplitude * 100).toFixed(0) + ' %').padStart(12));
  }

  console.log('\n' + '='.repeat(82));
  console.log(' A COMPARACAO');
  console.log('='.repeat(82));
  const silencio = v.find((x) => x.nome === 'silencio');
  const cheio = v.find((x) => x.nome === 'tudo 1.0');
  const umPico = v.find((x) => x.nome === 'um pico');

  console.log('\n  swiftify `ring()`:');
  console.log('    em repouso ....... baseLevel 0,02 -> a barra quase desaparece');
  console.log('    no maximo ......... levelScale 1,12 -> quase o dobro do raio');
  console.log('    amplitude ......... ' + Math.round((1.12 - 0.02) * 100) + ' % do raio');
  console.log();
  console.log('  nos:');
  console.log('    em silencio ...... ' + (silencio.minRel * 100).toFixed(0) + ' % do meio');
  console.log('    com um pico ...... ' + (umPico.maxRel * 100).toFixed(0) + ' % (amplitude '
    + (umPico.amplitude * 100).toFixed(0) + ' %)');
  console.log('    com tudo cheio ... ' + (cheio.maxRel * 100).toFixed(0) + ' % (amplitude '
    + (cheio.amplitude * 100).toFixed(0) + ' %)');
  console.log();
  console.log('  >>> o swiftify vai de 2 % a 114 % do raio — *112 pontos de percurso.*');
  console.log('  >>> nos vamos de ' + (silencio.minRel * 100).toFixed(0) + ' % a '
    + (cheio.maxRel * 100).toFixed(0) + ' % — *'
    + ((cheio.maxRel - silencio.minRel) * 100).toFixed(0) + ' pontos.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
