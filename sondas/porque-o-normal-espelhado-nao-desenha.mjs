#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda de DIAGNOSTICO
 * file: sondas/porque-o-normal-espelhado-nao-desenha.mjs
 *
 * ===========================================================================
 * A PERGUNTA
 * ===========================================================================
 * MEDIDO em `sondas/analise-visual-de-agora.mjs`:
 *
 *     normal|barras|espelhado   tinta   3325   vazio 98.6%   <- quase nada
 *     normal|barras|continuo    tinta  28873   vazio 87.5%   <- 8.7x mais
 *
 * *O PNG do espelhado mostra **um traco horizontal** e duas fatias nas
 * bordas. As barras do meio nao aparecem.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA MEDE
 * ===========================================================================
 * Instrumenta o `ctx` e, para CADA barra do `lineTo` vertical, mede:
 *
 *   - o `x` (a coluna)
 *   - o `y` de partida e de chegada
 *   - o COMPRIMENTO do traco, em pixels
 *
 * **Se o comprimento for menor que a largura da barra, a barra e' um PONTO —
 * e nao se ve.** E' a hipotese do `minHeight` que o `swiftify` documenta no
 * `SpectrumStyle.h` («minHeight 3»).
 *
 * E compara com o `continuo`, que funciona, para localizar a diferenca.
 */

import path from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));

const FUNCAO = `
async (parametros) => {
  const { forma, continuo, lado, alturas, desenharSrc } = parametros;
  const mod = await import(desenharSrc);
  const desenhar = mod.desenhar;

  // -------------------------------------------------------------------
  // O espiao grava os pares (moveTo, lineTo) VERTICAIS
  // -------------------------------------------------------------------
  const tracos = [];
  let pendente = null;

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const real = c.getContext('2d');

  const espiao = new Proxy(real, {
    get(alvo, prop) {
      if (prop === 'moveTo') {
        return (x, y) => { pendente = { x, y }; return alvo.moveTo(x, y); };
      }
      if (prop === 'lineTo') {
        return (x, y) => {
          if (pendente) {
            const dx = Math.abs(x - pendente.x);
            const dy = Math.abs(y - pendente.y);
            // so' tracos verticais (barras) — dx ~ 0
            if (dx < 0.5) {
              tracos.push({
                x: +x.toFixed(1),
                y0: +pendente.y.toFixed(1),
                y1: +y.toFixed(1),
                comp: +dy.toFixed(2),
              });
            }
            pendente = null;
          }
          return alvo.lineTo(x, y);
        };
      }
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(a, p, v) { a[p] = v; return true; },
  });

  try {
    desenhar(espiao, {
      alturas, largura: lado, altura: lado,
      forma, estilo: 'normal', fase: 0, cor: '#2fd45f', tocando: 1, continuo,
      batida: 0.5, bater: 0.4, limpar: true,
    });
  } catch (e) {
    return { erro: String(e && e.message || e) };
  }

  return {
    tracos,
    total: tracos.length,
    // largura de referencia: a que o proprio modulo escolhe
    larguraFita: (() => {
      try {
        const n = alturas.length;
        const passo = lado / n;
        return +(passo * 0.62).toFixed(2);
      } catch { return null; }
    })(),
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

  console.log('='.repeat(78));
  console.log(' POR QUE O normal|espelhado NAO DESENHA AS BARRAS');
  console.log('='.repeat(78));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: 36 }, (_, k) => {
    const p = k / 36;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  for (const continuo of [false, true]) {
    const rot = continuo ? 'continuo' : 'espelhado';
    const expr = `(${FUNCAO})(${JSON.stringify({
      forma: 'barras', continuo, lado: 480, alturas,
      desenharSrc: './src/visualizador-desenho.mjs?bust=' + Date.now(),
    })})`;
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, awaitPromise: true, returnByValue: true, timeout: 30000,
    });
    const v = r.result.value;

    console.log('\n' + '-'.repeat(78));
    console.log(' normal | barras | ' + rot);
    console.log('-'.repeat(78));

    if (v.erro) { console.log('  ERRO: ' + v.erro); continue; }

    console.log('  tracos verticais: ' + v.total);
    console.log('  largura da barra: ' + v.larguraFita + ' px');

    if (!v.total) { console.log('  (nenhuma barra vertical desenhada)'); continue; }

    // estatistica dos comprimentos
    const comps = v.tracos.map(t => t.comp);
    const min = Math.min(...comps), max = Math.max(...comps);
    const media = comps.reduce((a, b) => a + b, 0) / comps.length;

    console.log('\n  comprimento do traco:');
    console.log('    menor  : ' + min.toFixed(2) + ' px');
    console.log('    maior  : ' + max.toFixed(2) + ' px');
    console.log('    media  : ' + media.toFixed(2) + ' px');

    // quantas barras sao PONTOS (comprimento < largura)?
    const pontos = v.tracos.filter(t => t.comp < v.larguraFita);
    console.log('\n  barras menores que a propria largura (viram PONTO): '
      + pontos.length + ' de ' + v.total);

    if (pontos.length) {
      console.log('    amostra:');
      for (const t of pontos.slice(0, 8)) {
        console.log(`      x=${String(t.x).padEnd(7)} y ${t.y0} -> ${t.y1}`
          + `  comp=${t.comp}`);
      }
    }

    // as 6 primeiras e as 6 ultimas, com o comprimento
    console.log('\n  os tracos (x, comp):');
    const amostra = v.tracos.slice(0, 6).concat(v.tracos.slice(-6));
    console.log('    ' + amostra.map(t => `${t.x}:${t.comp}`).join('  '));

    // a faixa de y onde os tracos vivem
    const ys = v.tracos.flatMap(t => [t.y0, t.y1]);
    console.log('\n  faixa de Y: ' + Math.min(...ys).toFixed(1)
      + ' .. ' + Math.max(...ys).toFixed(1)
      + '  (canvas tem ' + 480 + ')');
  }

  console.log('\n' + '='.repeat(78));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
