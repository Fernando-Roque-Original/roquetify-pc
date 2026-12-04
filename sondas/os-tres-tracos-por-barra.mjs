#!/usr/bin/env node
/**
 * language: JavaScript (ESM) — sonda dos TRES tracos por barra
 * file: sondas/os-tres-tracos-por-barra.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR DISSE
 * ===========================================================================
 *     barras, aro 261 ... `144` tracos, e TODOS com `lineWidth 8,54`
 *
 * *E a conta diz que deviam ser tres larguras:*
 *
 *     fator 3,6  -> `30,77`   (*o bloom*)
 *     fator 1,45 -> `12,49`   (*o halo*)
 *     solida     ->  `8,61`
 *
 * ***Logo os tres tracos correm — mas os dois do halo chegam ao canvas com a
 * largura da barra solida.***
 *
 * ===========================================================================
 * AS DUAS CAUSAS POSSIVEIS
 * ===========================================================================
 *   (a) **o `Math.min` aperta** — *o `tetoDoHalo` ou o `tetoLocal` valem `1`*
 *   (b) **o `tracarBarra()` nao muda nada entre as iteracoes** — *e o
 *       `lineWidth` que chega ao `stroke` ja' foi reescrito*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — espia os SETE campos, e nao um
 * ===========================================================================
 * *Regista, para cada `stroke`, o `lineWidth`, o `globalAlpha`, o
 * `strokeStyle`, e **quantas vezes o `lineWidth` mudou antes dele**.*
 *
 * *Assim se ve' se o `Math.min` esta' a apertar, ou se o valor nunca la'
 * chegou.
 */
const FUNCAO = `
async (parametros) => {
  const { lado, cor, alturas, ladoDoAro } = parametros;
  const mod = await import('./src/visualizador-desenho.mjs?bust=' + Date.now());

  const c = document.createElement('canvas');
  c.width = lado; c.height = lado;
  const real = c.getContext('2d', { willReadFrequently: true });

  const tracos = [];
  let escritasDeLargura = 0;
  const espiao = new Proxy(real, {
    get(alvo, prop) {
      if (prop === 'stroke') {
        return () => {
          tracos.push({
            lineWidth: +alvo.lineWidth.toFixed(2),
            alpha: +alvo.globalAlpha.toFixed(3),
            escritas: escritasDeLargura,
          });
          escritasDeLargura = 0;
          return alvo.stroke();
        };
      }
      const v = alvo[prop];
      if (typeof v === 'function') return v.bind(alvo);
      return v;
    },
    set(alvo, prop, val) {
      if (prop === 'lineWidth') escritasDeLargura++;
      alvo[prop] = val;
      return true;
    },
  });

  mod.desenhar(espiao, {
    alturas, largura: lado, altura: lado,
    forma: 'barras', estilo: 'circular', fase: 0, cor,
    tocando: 1, continuo: true, batida: 0, bater: 0, limpar: true,
    ladoDoAro,
  });

  // *as larguras distintas, e quantas vezes cada uma*
  const porLargura = new Map();
  for (const t of tracos) {
    const k = t.lineWidth + ' @ a' + t.alpha;
    porLargura.set(k, (porLargura.get(k) || 0) + 1);
  }

  const g = mod.geometriaDoAnel(lado, lado, alturas.length, ladoDoAro);

  return {
    total: tracos.length,
    porLargura: [...porLargura.entries()].sort((a, b) => b[1] - a[1]),
    // *os 6 primeiros, por ordem — o primeiro grupo e' o da barra 0*
    primeiros: tracos.slice(0, 6),
    // *o esperado*
    larguraFita: +g.larguraBarra.toFixed(2),
    passo: +g.passo.toFixed(2),
    tetoDoHaloEsperado: +(g.passo / g.larguraBarra).toFixed(2),
    brilho: mod.BRILHO_DAS_BARRAS ? mod.BRILHO_DAS_BARRAS.map((x) => x) : null,
  };
}
`;

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then(r => r.json());
  const pag = lista.filter(t => t.type === 'page');
  const alvo = pag.find(p => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  const LADO = 475, N = 48;

  console.log('='.repeat(82));
  console.log(' OS TRES TRACOS POR BARRA — o `lineWidth` que chega ao `stroke`');
  console.log('='.repeat(82));

  const cdp = await conectar(porta);
  await cdp.enviar('Runtime.enable');

  const alturas = Array.from({ length: N }, (_, k) => {
    const p = k / N;
    return Math.max(0.04, Math.min(1,
      Math.exp(-Math.pow(p / 0.22, 2))
      + 0.55 * Math.exp(-Math.pow((p - 0.45) / 0.20, 2))
      + 0.28 * Math.exp(-Math.pow((p - 0.78) / 0.18, 2))));
  });

  const expr = `(${FUNCAO})(${JSON.stringify({ lado: LADO, cor: '#ff00ff', alturas, ladoDoAro: 261 })})`;
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: expr, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) { console.log('  [erro] ' + JSON.stringify(v).slice(0, 200)); try { cdp.ws.close(); } catch {} return; }

  console.log('\n  total de `stroke()` ...... ' + v.total + '  (esperado ' + (N * 3) + ')');
  console.log('  larguraFita .............. ' + v.larguraFita);
  console.log('  passo .................... ' + v.passo);
  console.log('  tetoDoHalo (passo/fita) .. ' + v.tetoDoHaloEsperado);
  console.log('  BRILHO_DAS_BARRAS ........ ' + JSON.stringify(v.brilho));

  console.log('\n  --- as larguras que chegaram ao `stroke` ---');
  console.log('  %-22s %8s'.replace(/%-?\\d+s/g, (m) => m));
  console.log('  ' + 'lineWidth @ alpha'.padEnd(22) + 'vezes'.padStart(8));
  console.log('  ' + '-'.repeat(32));
  for (const [k, n] of v.porLargura) {
    console.log('  ' + String(k).padEnd(22) + String(n).padStart(8));
  }

  console.log('\n  --- os 6 primeiros, por ordem (a barra 0 tem 3 tracos) ---');
  for (const t of v.primeiros) {
    console.log('    lineWidth ' + String(t.lineWidth).padStart(7)
      + '  alpha ' + String(t.alpha).padStart(5)
      + '  escritas antes ' + t.escritas);
  }

  console.log('\n' + '='.repeat(82));
  const distintas = v.porLargura.length;
  console.log('  larguras DISTINTAS no canvas: ' + distintas);
  if (distintas === 1) {
    console.log('\n  >>> TODOS os tracos tem a MESMA largura: *o halo nao desenha.*');
  } else {
    console.log('\n  >>> Ha\' ' + distintas + ' larguras: *o halo desenha, com larguras diferentes.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch(e => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
