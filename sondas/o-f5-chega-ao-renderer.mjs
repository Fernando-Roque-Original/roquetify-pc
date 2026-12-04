/**
 * language: JavaScript (ESM) — o F5 chega ao renderer? E o handler corre?
 * file: sondas/o-f5-chega-ao-renderer.mjs
 *
 * ===========================================================================
 * O OPERADOR: «f5 nao ta fznd nada»
 * ===========================================================================
 * *Mas eu liguei o handler.* ***Entao ou ele nao corre, ou a tecla nao chega.***
 *
 *   1. o handler existe? *disparo um `F5` e vejo se o `reload` e' chamado*
 *   2. ha' um `beforeunload` a cancelar?
 *   3. o Electron tem um menu que come a tecla? *— nao se mede por CDP*
 *
 * ***Intercepto o `location.reload()` e conto as chamadas.***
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

const TESTAR = `
async () => {
  const out = {};

  // *1. quantos listeners de keydown existem?*
  try {
    const alvos = [window, document];
    out.listeners = alvos.map((a) => {
      if (typeof getEventListeners !== 'function') return 'sem getEventListeners';
      const l = getEventListeners(a).keydown || [];
      return a === window ? 'window: ' + l.length : 'document: ' + l.length;
    });
  } catch (e) { out.listeners = 'erro: ' + e.message; }

  // *2. o handler do F5 corre? Intercepto o reload para nao recarregar a serio*
  const reloadOriginal = Object.getOwnPropertyDescriptor(Location.prototype, 'reload');
  let chamouReload = 0;
  try {
    Object.defineProperty(location, 'reload', {
      configurable: true,
      value: () => { chamouReload++; },
    });
  } catch (e) { out.interceptar = 'erro: ' + e.message; }

  // *disparo um F5 de verdade, no document, como o teclado faria*
  const ev = new KeyboardEvent('keydown', {
    key: 'F5', code: 'F5', keyCode: 116, which: 116, bubbles: true, cancelable: true,
  });
  document.dispatchEvent(ev);
  await new Promise((ok) => setTimeout(ok, 250));
  out.chamouReload = chamouReload;
  out.defaultPrevented = ev.defaultPrevented;

  // *3. ha' beforeunload a cancelar?*
  try {
    const bu = typeof getEventListeners === 'function'
      ? (getEventListeners(window).beforeunload || []).length : 'sem getEventListeners';
    out.beforeunload = bu;
  } catch (e) { out.beforeunload = 'erro'; }

  // *4. o app.js carregou esta versao? Procuro o comentario do handler no fonte*
  try {
    const src = await fetch('./src/app.js?bust=' + Date.now()).then((r) => r.text());
    out.appTemF5 = src.includes('evento.key !== "F5"') || src.includes("evento.key !== 'F5'");
    out.appTamanho = src.length;
  } catch (e) { out.appTemF5 = 'erro: ' + e.message; }

  // *restaurar*
  try {
    if (reloadOriginal) Object.defineProperty(location, 'reload', reloadOriginal);
    else delete location.reload;
  } catch (e) { /* ignora */ }

  return out;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(76));
  console.log(' O F5 CHEGA AO RENDERER? E O HANDLER CORRE?');
  console.log('='.repeat(76) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${TESTAR})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v) {
    console.log('  cru: ' + String(JSON.stringify(r)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  os listeners de keydown ... ' + JSON.stringify(v.listeners));
  console.log('  o F5 chamou o reload ..... ' + v.chamouReload);
  console.log('  o defaultPrevented ....... ' + v.defaultPrevented);
  console.log('  o beforeunload ........... ' + v.beforeunload);
  console.log('  o app.js tem o F5 ........ ' + v.appTemF5 + '  (' + v.appTamanho + ' bytes)');

  console.log('\n' + '='.repeat(76));
  if (v.chamouReload > 0) {
    console.log('  >>> O HANDLER DO F5 CORRE. *O problema esta\' no Electron:');
    console.log('      *a tecla nao chega ao renderer — *um menu a come antes.*');
  } else {
    console.log('  >>> O HANDLER NAO CORRE. *O defeito esta\' no app.js ou na versao carregada.*');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
