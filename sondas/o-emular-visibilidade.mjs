/**
 * language: JavaScript (ESM) — as emulacoes do CDP dao visibilidade?
 * file: sondas/o-emular-visibilidade.mjs
 *
 * ===========================================================================
 * O QUE JA' FALHOU
 * ===========================================================================
 *     arrancar com `-WindowStyle Normal` ... *funciona, e depois a janela
 *                                            esconde-se sozinha*
 *     `Page.bringToFront` ................. ** deu `foco: true` e
 *                                            `hidden: true` na mesma **
 *
 * ***Nenhuma via me tira a janela do estado oculto.***
 *
 * ===========================================================================
 * O QUE AINDA NAO FOI TENTADO — as EMULACOES
 * ===========================================================================
 * *O protocolo DevTools tem comandos que **fingem** o ambiente:*
 *
 *     `Emulation.setFocusEmulationEnabled`  .. *a pagina passa a achar-se focada*
 *     `Emulation.setVisibleSize` ............ *da' um tamanho visivel*
 *     `Page.setWebLifecycleState("active")` . *acorda a pagina*
 *
 * ***Se alguma delas levantar o `rAF`, as sondas deixam de depender da janela.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — tenta cada uma, e mede o `rAF` depois
 * ===========================================================================
 * *Depois de cada tentativa: le^ o `hidden` e conta os `rAF` em `600 ms`.*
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

const LER = `(() => ({ hidden: document.hidden, foco: document.hasFocus() }))()`;

const CONTAR = `(async () => {
  const o = globalThis.requestAnimationFrame;
  let n = 0;
  globalThis.requestAnimationFrame = function (cb) { n++; return o.call(globalThis, cb); };
  await new Promise((ok) => setTimeout(ok, 600));
  globalThis.requestAnimationFrame = o;
  return n;
})()`;

async function medir(cdp, rotulo) {
  const l = await cdp.enviar('Runtime.evaluate', { expression: LER, returnByValue: true });
  const r = await cdp.enviar('Runtime.evaluate', {
    expression: CONTAR, awaitPromise: true, returnByValue: true, timeout: 15000,
  });
  const v = l.result.value || {};
  console.log('  ' + rotulo.padEnd(34)
    + ' hidden=' + String(v.hidden).padEnd(6)
    + ' rAF=' + r.result.value);
  return { hidden: v.hidden, raf: r.result.value };
}

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(76));
  console.log(' AS EMULACOES DO CDP DAO VISIBILIDADE?');
  console.log('='.repeat(76));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');

  const resultados = [];
  resultados.push(['(sem emulacao)', await medir(cdp, '(sem emulacao)')]);

  // ---- 1. o foco emulado ----
  try {
    await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
    console.log('  Emulation.setFocusEmulationEnabled .. OK');
    resultados.push(['setFocusEmulation', await medir(cdp, 'setFocusEmulation')]);
  } catch (e) {
    console.log('  setFocusEmulationEnabled .. FALHOU: ' + String(e && e.message).slice(0, 70));
  }

  // ---- 2. um tamanho visivel ----
  try {
    await cdp.enviar('Emulation.setVisibleSize', { width: 1280, height: 800 });
    console.log('  Emulation.setVisibleSize ........... OK');
    resultados.push(['setVisibleSize', await medir(cdp, 'setVisibleSize')]);
  } catch (e) {
    console.log('  setVisibleSize .. FALHOU: ' + String(e && e.message).slice(0, 70));
  }

  // ---- 3. o estado de ciclo de vida ----
  try {
    await cdp.enviar('Page.setWebLifecycleState', { state: 'active' });
    console.log('  Page.setWebLifecycleState(active) .. OK');
    resultados.push(['lifecycle active', await medir(cdp, 'lifecycle active')]);
  } catch (e) {
    console.log('  setWebLifecycleState .. FALHOU: ' + String(e && e.message).slice(0, 70));
  }

  // ---- 4. as tres juntas, mais um bringToFront ----
  try {
    await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
    await cdp.enviar('Emulation.setVisibleSize', { width: 1280, height: 800 });
    await cdp.enviar('Page.setWebLifecycleState', { state: 'active' });
    await cdp.enviar('Page.bringToFront');
    console.log('  as tres + bringToFront ............. OK');
    resultados.push(['todas + bringToFront', await medir(cdp, 'todas + bringToFront')]);
  } catch (e) {
    console.log('  as tres .. FALHOU: ' + String(e && e.message).slice(0, 70));
  }

  console.log('\n' + '='.repeat(76));
  const bom = resultados.find(([, r]) => r.raf > 0);
  if (bom) {
    console.log('\n  >>> RESOLVIDO com: ** ' + bom[0] + ' **');
    console.log('      *O `rAF` dispara (' + bom[1].raf + ' em 600 ms) e o `hidden` e '
      + bom[1].hidden + '.*');
  } else {
    console.log('\n  >>> NENHUMA EMULACAO LEVANTA O `rAF`.');
    console.log('      *A unica via e\' a janela estar VISIVEL de verdade.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
