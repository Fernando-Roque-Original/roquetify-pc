/**
 * language: JavaScript (ESM) — o app.js arranca? a consola diz o que falhou
 * file: sondas/o-app-arranca.mjs
 *
 * ===========================================================================
 * O SINTOMA
 * ===========================================================================
 * *Depois de eu remover a guarda `typeof arteParaItem === "function"`, a Home
 * ficou com **0 cartoes** — *e o `Runtime.exceptionThrown` nao apanhou nada
 * porque o espião estava a ser lido **antes** do desenho.*
 *
 * *Um erro **no arranque do modulo** aparece como `Runtime.exceptionThrown` ou
 * como erro de `Log` — *mas so' se alguem estiver a ouvir na altura certa.*
 *
 * O QUE ESTA FAZ
 * ==============
 *   1. liga `Runtime.enable` e `Log.enable`
 *   2. **recarrega**
 *   3. espera 8 s, a ouvir
 *   4. e diz: o modulo arrancou? a Home desenhou? ha erro?
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  const achados = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      achados.push({
        tipo: 'EXCECAO',
        texto: String(d?.exception?.description || d?.text || '').split('\n').slice(0, 3).join(' | ').slice(0, 320),
        url: String(d?.url || '').slice(-60),
        linha: d?.lineNumber,
      });
    }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      achados.push({ tipo: 'CONSOLE', texto: (m.params.args || []).map((a) => a.value ?? a.description ?? '').join(' ').slice(0, 260) });
    }
    if (m.method === 'Log.entryAdded') {
      const e = m.params.entry;
      if (e.level === 'error') achados.push({ tipo: 'LOG', texto: String(e.text || '').slice(0, 260), url: String(e.url || '').slice(-50) });
    }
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, achados };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 300 ? t.slice(0, 300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Log.enable').catch(() => {});
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O app.js ARRANCA? — com a consola a ouvir desde o reload');
  console.log('='.repeat(98) + '\n');

  cdp.achados.length = 0;
  await ev(cdp, 'recarregar', 'location.hash = "#/home"; location.reload(); "ok"');
  await espera(8000);

  // ---- o estado da pagina ----
  await ev(cdp, 'a pagina', `({
    hash: location.hash,
    cartoes: document.querySelectorAll("[data-item-id]").length,
    artFallbacks: document.querySelectorAll(".art-fallback").length,
    imgs: document.querySelectorAll("img").length,
    mainTemTexto: Boolean((document.querySelector("main") || {}).innerText?.trim()),
    tamanhoDoTextoNoMain: ((document.querySelector("main") || {}).innerText || "").length,
  })`);

  // ---- as seccoes que existem ----
  await ev(cdp, 'as seccoes desenhadas', `(() => {
    const h = [...document.querySelectorAll("h1, h2, h3")].map((x) => x.textContent.trim().slice(0, 32));
    return { titulos: h.slice(0, 14) };
  })`);

  // ---- e a consola ----
  console.log('\n  --- o que a consola disse ---');
  if (!cdp.achados.length) console.log('    (nada)');
  for (const a of cdp.achados.slice(0, 12)) {
    console.log(`    [${a.tipo}] ${a.texto}`);
    if (a.url) console.log(`              em ${a.url}:${a.linha}`);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
