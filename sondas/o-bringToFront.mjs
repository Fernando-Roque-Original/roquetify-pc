/**
 * language: JavaScript (ESM) — trazer a pagina para a frente pelo CDP
 * file: sondas/o-bringToFront.mjs
 *
 * ===========================================================================
 * O PROBLEMA
 * ===========================================================================
 * *A janela do Electron esconde-se sozinha — *`document.hidden` volta a `true`
 * quando ela perde o foco.*
 *
 * ***E todas as sondas da vitrine dependem do `requestAnimationFrame`, que
 * suspende com a pagina oculta.***
 *
 * ===========================================================================
 * A VIA — `Page.bringToFront`
 * ===========================================================================
 * *O protocolo DevTools tem um comando que traz a pagina para a frente:*
 *
 *     `Page.bringToFront`
 *
 * ***Nao precisa de rato, nem de janela em foco:*** *o browser trata disso.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 *   1. le^ `document.hidden` ANTES
 *   2. chama `Page.bringToFront`
 *   3. espera `600 ms` e le^ outra vez
 *   4. conta os `requestAnimationFrame` em `1 s`
 *
 * ***Se o `hidden` passar a `false` e o `rAF` disparar, o problema esta'
 * resolvido para todas as sondas.***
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

const LER = `(() => ({ hidden: document.hidden, visibilidade: document.visibilityState, foco: document.hasFocus() }))()`;

const CONTAR = `(async () => {
  const rafOriginal = globalThis.requestAnimationFrame;
  let n = 0;
  globalThis.requestAnimationFrame = function (cb) { n++; return rafOriginal.call(globalThis, cb); };
  await new Promise((ok) => setTimeout(ok, 1000));
  globalThis.requestAnimationFrame = rafOriginal;
  return n;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(74));
  console.log(' O `Page.bringToFront` RESOLVE?');
  console.log('='.repeat(74));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');

  const antes = await cdp.enviar('Runtime.evaluate', { expression: LER, returnByValue: true });
  console.log('\n  ANTES: ' + JSON.stringify(antes.result.value));

  let erroBring = null;
  try {
    await cdp.enviar('Page.bringToFront');
    console.log('  Page.bringToFront .. OK');
  } catch (e) {
    erroBring = String(e && e.message);
    console.log('  Page.bringToFront .. FALHOU: ' + erroBring);
  }

  await new Promise((ok) => setTimeout(ok, 700));

  const depois = await cdp.enviar('Runtime.evaluate', { expression: LER, returnByValue: true });
  console.log('  DEPOIS: ' + JSON.stringify(depois.result.value));

  const raf = await cdp.enviar('Runtime.evaluate', {
    expression: CONTAR, awaitPromise: true, returnByValue: true, timeout: 20000,
  });
  const n = raf.result.value;
  console.log('  requestAnimationFrame em 1 s .. ' + n);

  console.log('\n' + '='.repeat(74));
  const v = depois.result.value;
  if (v && v.hidden === false && n > 0) {
    console.log('\n  >>> RESOLVIDO: a pagina veio para a frente e o `rAF` dispara.');
    console.log('      *As sondas podem medir — *e o `bringToFront` entra em cada uma,*');
    console.log('      *antes da leitura.*');
  } else if (v && v.hidden === false) {
    console.log('\n  >>> A pagina veio para a frente, mas o `rAF` continua a 0.');
  } else {
    console.log('\n  >>> NAO resolveu: a pagina continua oculta.');
    console.log('      *O `Page.bringToFront` nao forca o foco numa janela minimizada');
    console.log('      ou atras de outra.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
