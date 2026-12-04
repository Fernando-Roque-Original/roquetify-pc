/**
 * language: JavaScript (ESM) — o `requestAnimationFrame` e chamado?
 * file: sondas/o-raf-corre.mjs
 *
 * ===========================================================================
 * O QUE SE SABE, e o que nao se sabe
 * ===========================================================================
 * *MEDIDO:* todas as guardas do `deveRodar` passam por fora —
 *
 *     `pref.ligado === true`
 *     `pref.disco !== 'capa'`
 *     `estaVisivel() === true`
 *     `estaTocando() === true`
 *     `movimentoReduzido === false`
 *
 * ***E o canvas nao limpa: a marca que eu pus ficou la' 1,5 s.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — conta as chamadas, nao as condicoes
 * ===========================================================================
 * *Substitui o `requestAnimationFrame` global por um contador, espera `1,5 s`,
 * e repoe.*
 *
 *     **se contar `0`** .... *o `deveRodar()` recusa, e a guarda e' outra*
 *     **se contar `~45`** .. *o laco corre, e o `clearRect` e' que nao acontece*
 *
 * ***E conta TAMBEM os `clearRect` — substituindo o metodo no prototipo.***
 *
 * *Assim separa-se «o laco pede quadros» de «os quadros limpam a tela».*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pend.has(m.id)) {
      const p = pend.get(m.id);
      pend.delete(m.id);
      if (m.error) p.erro(new Error(JSON.stringify(m.error))); else p.ok(m.result);
    }
  };
  const enviar = (method, params) => new Promise((ok, erro) => {
    const id = ++seq;
    pend.set(id, { ok, erro });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
  return { ws, enviar, alvo };
}

const EXPR = `(async () => {
  const r = {};
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

  // ============ 1. contar os requestAnimationFrame ============
  const rafOriginal = globalThis.requestAnimationFrame;
  let pedidos = 0;
  globalThis.requestAnimationFrame = function (cb) {
    pedidos++;
    return rafOriginal.call(globalThis, cb);
  };

  // ============ 2. contar os clearRect ============
  const proto = globalThis.CanvasRenderingContext2D?.prototype;
  let limpezas = 0;
  const clearOriginal = proto?.clearRect;
  if (proto && clearOriginal) {
    proto.clearRect = function (...a) {
      limpezas++;
      return clearOriginal.apply(this, a);
    };
  }

  await esperar(1500);

  globalThis.requestAnimationFrame = rafOriginal;
  if (proto && clearOriginal) proto.clearRect = clearOriginal;

  r.rafEm1500ms = pedidos;
  r.clearRectEm1500ms = limpezas;

  // ============ 3. a marca sobrevive? ============
  const c = document.querySelector('#vitrine-visualizador');
  if (c) {
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(6, 6, 24, 24);
    const contarVerde = () => {
      const img = ctx.getImageData(0, 0, 40, 40);
      let n = 0;
      for (let k = 0; k < img.data.length; k += 4) {
        if (img.data[k + 1] > 200 && img.data[k] < 80 && img.data[k + 2] < 80) n++;
      }
      return n;
    };
    r.marcaNoInicio = contarVerde();
    await esperar(1200);
    r.marcaDepois = contarVerde();
    r.marcaSobreviveu = r.marcaDepois > r.marcaNoInicio * 0.5;
  }

  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' O `requestAnimationFrame` CORRE? — a medida directa');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 40000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('\n  [erro] ' + JSON.stringify(v).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  os `requestAnimationFrame` em 1,5 s .. ' + v.rafEm1500ms
    + '   (esperado ~90 a 60 Hz, ~45 a 30 Hz)');
  console.log('  os `clearRect` em 1,5 s ............. ' + v.clearRectEm1500ms);
  console.log('');
  console.log('  a marca no inicio ................... ' + v.marcaNoInicio + ' px verdes');
  console.log('  a marca 1,2 s depois ................ ' + v.marcaDepois + ' px verdes');
  console.log('  a marca sobreviveu .................. ' + (v.marcaSobreviveu ? 'SIM' : 'NAO'));

  console.log('\n' + '='.repeat(76));
  console.log(' A LEITURA');
  console.log('='.repeat(76));

  if (v.rafEm1500ms === 0) {
    console.log('\n  >>> O LACO NAO PEDE QUADROS. *O `deveRodar()` recusa.*');
    console.log('      *E as guardas que medi por fora passam todas...*');
    console.log('      ***Logo o `p()` que o laco le^ nao e\' o mesmo que eu leio.***');
  } else if (v.clearRectEm1500ms === 0) {
    console.log('\n  >>> O LACO PEDE QUADROS (' + v.rafEm1500ms + ') MAS NAO LIMPA O CANVAS.');
    console.log('      *O `umQuadro` sai antes do `clearRect` — *e a unica saida antes');
    console.log('      dele e\' a guarda `if (!alvo?.ctx || !f?.analisador) return null;`*');
    console.log('      ***Ou seja: o `tela()` ou o `fonte()` devolvem `null` dentro do laco.***');
  } else {
    console.log('\n  >>> O LACO CORRE E LIMPA (' + v.rafEm1500ms + ' pedidos, '
      + v.clearRectEm1500ms + ' limpezas).');
    console.log('      *Logo o desenho acontece — *e a marca devia ter desaparecido.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
