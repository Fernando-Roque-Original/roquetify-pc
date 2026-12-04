/**
 * language: JavaScript (ESM) — o cru: o que o evaluate devolve?
 * file: sondas/o-renomear-cru.mjs
 */

async function conectar(porta) {
  const lista = await fetch('http://127.0.0.1:' + porta + '/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  // *1. uma expressao trivial — a pagina responde?*
  const t = await cdp.enviar('Runtime.evaluate', {
    expression: '1 + 1', returnByValue: true, awaitPromise: true, timeout: 10000,
  }).catch((e) => ({ __erro: e.message }));
  console.log('  trivia 1+1 .......... ' + JSON.stringify(t.result ? t.result.value : t));

  // *2. um IIFE corrente*
  const a = await cdp.enviar('Runtime.evaluate', {
    expression: '(() => ({ marca: "correu" }))()', returnByValue: true, awaitPromise: true, timeout: 10000,
  }).catch((e) => ({ __erro: e.message }));
  console.log('  o IIFE .............. ' + JSON.stringify(a.result ? a.result.value : a));

  // *3. o que os blocos da sonda tem, na verdade*
  const b = await cdp.enviar('Runtime.evaluate', {
    expression: '(async () => ({ marca: "async correu" }))()', returnByValue: true, awaitPromise: true, timeout: 10000,
  }).catch((e) => ({ __erro: e.message }));
  console.log('  o async IIFE ........ ' + JSON.stringify(b.result ? b.result.value : b));
  if (b.exceptionDetails) console.log('  excepcao: ' + String(b.exceptionDetails.exception?.description || '').slice(0, 200));

  // *4. e a sonda real, sem awaitPromise (para ver se pendura)*
  const c = await cdp.enviar('Runtime.evaluate', {
    expression: '(() => { const out = { ok: true }; return out; })()', returnByValue: true, timeout: 10000,
  }).catch((e) => ({ __erro: e.message }));
  console.log('  sem awaitPromise .... ' + JSON.stringify(c.result ? c.result.value : c));

  try { cdp.ws.close(); } catch (e) { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
