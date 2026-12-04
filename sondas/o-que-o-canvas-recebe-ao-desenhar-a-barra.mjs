#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda do ESPIAO das barras
 * file: sondas/o-que-o-canvas-recebe-ao-desenhar-a-barra.mjs
 *
 * ===========================================================================
 * O FATO QUE NAO FECHA
 * ===========================================================================
 *     `larguraFita` ...... `21,58 px`
 *     o raio da amostra .. `117 px`
 *     logo o arco ........ `2 * asin(21,58/2 / 117)` = **`10,6` graus**
 *
 * ***Medido no desenho: `0,6` graus.*** *Dezassete vezes menos.*
 *
 * ---------------------------------------------------------------------------
 * E O CODIGO DAS BARRAS ESTA' CERTO
 * ---------------------------------------------------------------------------
 *     L3544: `ctx.globalAlpha = 1;`
 *     L3545: `ctx.strokeStyle = corDaBarraDoAnel(...);`
 *     L3546: `ctx.lineWidth = larguraFita;`      <- `21,58`, sem tecto
 *     L3547: `tracarBarra();`
 *     L3548: `ctx.stroke();`
 *
 * **Nenhum tecto, nenhuma divisao, nenhum factor escondido.**
 *
 * > ### ***"Se o codigo diz `21,58` e o desenho diz `0,6` graus, entao uma das
 * > ### duas medidas esta' a medir outra coisa."***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — espia o `ctx`, sem supor
 * ===========================================================================
 * Envolve o `ctx` num `Proxy` e **regista o `lineWidth` de cada `stroke()`**,
 * *junto com o `globalAlpha` e o `strokeStyle`.*
 *
 * **E conta quantos `stroke` o `circular` faz por quadro:** *deviam ser `n * (camadas + 1)` = `48 * 3 = 144`.*
 */
const FUNCAO = `
async (parametros) => {
  const { lado, alturas, cor, n } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const real = c.getContext('2d', { willReadFrequently: true });

  // =====================================================================
  // O ESPIAO — captura o estado em cada stroke()
  // =====================================================================
  const tracos = [];
  const espiao = new Proxy(real, {
    get(alvo, prop) {
      if (prop === 'stroke') {
        return () => {
          tracos.push({
            lineWidth: +alvo.lineWidth.toFixed(2),
            alpha: +alvo.globalAlpha.toFixed(3),
            cor: String(alvo.strokeStyle).slice(0, 24),
          });
          return alvo.stroke();
        };
      }
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) { alvo[prop] = val; return true; },
  });

  mod.desenhar(espiao, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'circular', fase: 0, cor,
    tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
  });

  // *Agrupar por lineWidth — a assinatura dos tracos.*
  const porLargura = new Map();
  for (const t of tracos) {
    const k = t.lineWidth + '@' + t.alpha;
    porLargura.set(k, (porLargura.get(k) || 0) + 1);
  }

  const g = mod.geometriaDoAnel(lado, lado, n);

  return {
    totalDeStrokes: tracos.length,
    esperado: n * 3,
    porLargura: [...porLargura.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12),
    geometria: {
      larguraBarra: +g.larguraBarra.toFixed(2),
      passo: +g.passo.toFixed(2),
      r0: +g.r0.toFixed(2),
      curso: +g.curso.toFixed(2),
    },
    primeiros: tracos.slice(0, 9),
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
  const LADO = 480, N = 48;

  console.log('='.repeat(80));
  console.log(' O QUE O CANVAS RECEBE AO DESENHAR A BARRA — o espiao no ctx');
  console.log('='.repeat(80));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, i) => 0.25 + 0.65 * Math.abs(Math.sin(i * 0.7)));

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, alturas, cor: '#ff00ff', n: N })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + (v && v.erro)); return; }

  console.log('\n  --- a geometria ---');
  for (const [k, x] of Object.entries(v.geometria)) {
    console.log('    ' + k.padEnd(16) + String(x).padStart(9));
  }

  console.log('\n  --- os tracos que chegaram ao canvas ---');
  console.log('    total de `stroke()` .. ' + v.totalDeStrokes
    + '  (esperado ' + v.esperado + ': ' + N + ' barras x 3 tracos)');

  console.log('\n    %-22s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('    ' + 'lineWidth @ alpha'.padEnd(22) + 'vezes'.padStart(8));
  console.log('    ' + '-'.repeat(32));
  for (const [k, c] of v.porLargura) {
    console.log('    ' + String(k).padEnd(22) + String(c).padStart(8));
  }

  console.log('\n  --- os 9 primeiros ---');
  for (const t of v.primeiros) {
    console.log('    lineWidth ' + String(t.lineWidth).padStart(7)
      + '  alpha ' + String(t.alpha).padStart(5)
      + '  ' + t.cor);
  }

  console.log('\n' + '='.repeat(80));
  console.log(' LEITURA');
  console.log('='.repeat(80));
  const nucleo = v.porLargura.find(([k]) => k.endsWith('@1'));
  if (nucleo) {
    const [k] = nucleo;
    const lw = parseFloat(k);
    const arco = 2 * Math.asin(Math.min(1, lw / 2 / v.geometria.r0) ) * 180 / Math.PI;
    console.log('\n  o traco do NUCLEO ... `lineWidth` ' + lw + ' @ alpha 1');
    console.log('  devia dar um arco de .. ' + (lw / (2 * Math.PI * v.geometria.r0) * 360).toFixed(1)
      + ' graus no raio ' + v.geometria.r0);
    console.log('\n  >>> e a sonda mediu 0,6 graus. *Diferenca de '
      + Math.round((lw / (2 * Math.PI * v.geometria.r0) * 360) / 0.6) + 'x.*');
  } else {
    console.log('\n  >>> NAO ha\' nenhum traco com alpha 1 — *o nucleo da barra nao desenha.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
