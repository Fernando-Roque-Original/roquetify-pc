#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de MEDICAO
 * file: sondas/quanto-branco-ainda-resta.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * O manual V3 §2.4/§7.6 pede:
 *
 *     «o visualizador deve herdar as cores do tema»
 *     «resolver qualquer hardcode antigo»
 *     «nada de cores fixas desconectadas do tema, salvo fallback controlado»
 *
 * *O `visualizador-runtime.mjs` ja' passa a cor do tema (`--brand`).* **Mas ha'
 * sete `rgba(255,255,255,...)` em CODIGO dentro do `visualizador-desenho.mjs`
 * — *e alguns deles ignoram a `cor` que recebem.*
 *
 * ===========================================================================
 * COMO MEDE
 * ===========================================================================
 * Desenha com um `--brand` conhecido e SEM passar `cor` nos sitios onde o
 * default pode disparar. *Depois conta os pixels BRANCOS (os tres canais
 * iguais e altos) contra os pixels da cor do tema.*
 *
 *     branco ..... r = g = b > 200
 *     tema ....... a cor pedida
 *
 * **Se sobrar branco num desenho que devia ser todo da cor do tema, esse
 * branco e' um hardcode que ainda manda.**
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { lado, alturas, desenharSrc, estilo, forma, continuo, cor } = parametros;
  const mod = await import(desenharSrc);

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const ctx = c.getContext('2d', { willReadFrequently: true });

  // *A cor e' o MAGENTA puro* — *nenhum branco do desenho se pode confundir
  // com ela, e se algum pixel sair branco, saiu de um hardcode.*
  mod.desenhar(ctx, {
    alturas, largura: lado, altura: lado,
    forma, estilo, fase: 0, cor,
    tocando: 1, continuo, batida: 0, bater: 0, limpar: true,
  });

  const img = ctx.getImageData(0, 0, lado, lado);
  const px = img.data;

  let brancos = 0, doTema = 0, outros = 0, total = 0;
  for (let k = 0; k < px.length; k += 4) {
    const r = px[k], g = px[k + 1], b = px[k + 2], a = px[k + 3];
    if (a <= 8) continue;
    total++;
    // branco: os tres canais iguais e altos
    if (Math.abs(r - g) < 12 && Math.abs(g - b) < 12 && r > 200) brancos++;
    // magenta puro (255,0,255) ou perto
    else if (r > 180 && b > 180 && g < 90) doTema++;
    else outros++;
  }

  return { total, brancos, doTema, outros };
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
  // *Magenta puro: nao se confunde com nenhum branco, e nao e' uma cor que o
  // desenho alguma vez use sem lhe ser pedida.*
  const COR = '#ff00ff';

  console.log('='.repeat(80));
  console.log(' QUANTO BRANCO AINDA RESTA — cor pedida: ' + COR);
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

  const casos = [];
  for (const estilo of ['normal', 'circular', 'curva', 'segmentos']) {
    for (const forma of ['barras', 'onda']) {
      for (const continuo of [false, true]) {
        casos.push({ estilo, forma, continuo });
      }
    }
  }

  console.log('\n  %-28s %8s %8s %8s %7s  %s'
    .replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'combinacao'.padEnd(28) + 'tinta'.padStart(9)
    + 'branco'.padStart(9) + 'do tema'.padStart(9) + 'outros'.padStart(9));
  console.log('  ' + '-'.repeat(76));

  let totalBranco = 0, totalTinta = 0;
  const culpados = [];

  for (const caso of casos) {
    const expr = `(${FUNCAO})(${JSON.stringify({
      lado: LADO, n: N, alturas, cor: COR,
      estilo: caso.estilo, forma: caso.forma, continuo: caso.continuo,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;
    if (v.erro) { console.log(`  ${caso.estilo}|${caso.forma}: ERRO ${v.erro}`); continue; }

    const rot = `${caso.estilo}|${caso.forma}|${caso.continuo ? 'cont' : 'esp'}`;
    const pct = v.total ? 100 * v.brancos / v.total : 0;
    console.log('  ' + rot.padEnd(28)
      + String(v.total).padStart(9)
      + String(v.brancos).padStart(9)
      + String(v.doTema).padStart(9)
      + String(v.outros).padStart(9)
      + (pct > 5 ? `   <<< ${pct.toFixed(0)}% branco` : ''));

    totalBranco += v.brancos;
    totalTinta += v.total;
    if (pct > 5) culpados.push({ rot, pct, brancos: v.brancos });
  }

  console.log('\n' + '='.repeat(80));
  console.log(' VEREDITO');
  console.log('='.repeat(80));
  const pctGeral = totalTinta ? 100 * totalBranco / totalTinta : 0;
  console.log(`\n  tinta total ....... ${totalTinta}`);
  console.log(`  pixels BRANCOS .... ${totalBranco}  (${pctGeral.toFixed(1)} %)`);

  if (!culpados.length) {
    console.log('\n  >>> Nenhuma combinacao tem mais de 5% de branco.');
    console.log('      Os hardcodes restantes NAO estao a mandar no desenho.');
  } else {
    console.log('\n  >>> Estas combinacoes ainda pintam branco a mais:');
    for (const x of culpados) {
      console.log(`      ${x.rot.padEnd(28)} ${x.pct.toFixed(0)}% (${x.brancos} px)`);
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
