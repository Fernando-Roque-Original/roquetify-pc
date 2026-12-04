/**
 * language: JavaScript (ESM) — a visibilidade da pagina
 * file: sondas/a-visibilidade.mjs
 *
 * *Uma pergunta so': **a pagina esta' visivel?***
 *
 * *O `requestAnimationFrame` **suspende** quando o documento esta' `hidden` ou
 * a janela minimizada — *e o Electron foi arrancado com `-WindowStyle
 * Minimized` em todas as rondas desta sessao.*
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
  const r = {
    visibilidade: document.visibilityState,
    hidden: document.hidden,
    foco: document.hasFocus(),
    inner: innerWidth + 'x' + innerHeight,
    outer: outerWidth + 'x' + outerHeight,
  };
  // *e contar o rAF em 1 s*
  const rafOriginal = globalThis.requestAnimationFrame;
  let pedidos = 0;
  globalThis.requestAnimationFrame = function (cb) {
    pedidos++;
    return rafOriginal.call(globalThis, cb);
  };
  await new Promise((ok) => setTimeout(ok, 1000));
  globalThis.requestAnimationFrame = rafOriginal;
  r.rafEm1s = pedidos;

  // *e um rAF MANUAL, para ver se ele dispara*
  const disparou = await new Promise((ok) => {
    let vivo = true;
    setTimeout(() => { if (vivo) ok(false); }, 500);
    globalThis.requestAnimationFrame(() => { vivo = false; ok(true); });
  });
  r.umRafDispara = disparou;
  return r;
})()`;

async function main() {
  const i = process.argv.indexOf('--cdp');
  const porta = i >= 0 ? process.argv[i + 1] : '9333';

  console.log('='.repeat(70));
  console.log(' A VISIBILIDADE DA PAGINA');
  console.log('='.repeat(70));

  const cdp = await conectar(porta);
  console.log('\n  pagina: ' + (cdp.alvo.url || '?').slice(0, 55));
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, awaitPromise: true, returnByValue: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) { console.log('\n  [sem resultado]'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  console.log('\n  document.visibilityState .. ' + v.visibilidade);
  console.log('  document.hidden .......... ' + v.hidden);
  console.log('  document.hasFocus() ...... ' + v.foco);
  console.log('  a janela ................. ' + v.inner + '  (outer ' + v.outer + ')');
  console.log('');
  console.log('  requestAnimationFrame em 1 s .. ' + v.rafEm1s);
  console.log('  um rAF manual dispara ......... ' + v.umRafDispara);

  console.log('\n' + '='.repeat(70));
  if (v.hidden === true) {
    console.log('\n  >>> A PAGINA ESTA HIDDEN.');
    console.log('      ***O `requestAnimationFrame` esta SUSPENSO — *e a marca no');
    console.log('      canvas sobrevive porque nada redesenha.***');
    console.log('');
    console.log('      *Todas as medicoes «na vitrine» desta sessao leram um quadro');
    console.log('      congelado. **A janela estava minimizada.***');
  } else if (!v.umRafDispara) {
    console.log('\n  >>> A pagina diz visivel, mas um `rAF` MANUAL nao dispara.');
    console.log('      *A janela esta minimizada ou oculta — *o Electron arrancou');
    console.log('      com `-WindowStyle Minimized`.*');
  } else {
    console.log('\n  >>> A pagina esta visivel e o `rAF` dispara.');
    console.log('      *Logo o laco parado vem de outra coisa.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => {
  console.error('[erro] ' + (e && e.stack || e));
  process.exit(1);
});
