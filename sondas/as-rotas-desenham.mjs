/**
 * language: JavaScript (ESM) — que rotas desenham, e que rotas estao vazias
 * file: sondas/as-rotas-desenham.mjs
 *
 * ===========================================================================
 * O QUE SE DESCOBRIU, e e' urgente
 * ===========================================================================
 * *`#/home` com **0 cartoes** e **303 caracteres** no `<main>` — *a Home nao
 * desenhou.* *E **sem erro nenhum** na consola.*
 *
 * ***Todas as medicoes de capas que eu fiz hoje foram numa Home **que ja'
 * estava desenhada**.* *Nunca testei o desenho do zero.*
 *
 * O QUE ESTA SONDA FAZ
 * ====================
 * *Percorre as rotas e, para cada uma, mede o **texto do `<main>`** e os
 * **itens desenhados** — *tres numeros que dizem, sem ambiguidade, se a rota
 * desenhou ou nao.*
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
  const erros = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      erros.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 220));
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
  return { ws, enviar, alvo, erros };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const main = document.querySelector("main");
  return {
    hash: location.hash,
    textoNoMain: (main?.innerText || "").trim().length,
    cartoes: document.querySelectorAll("[data-item-id]").length,
    iniciais: document.querySelectorAll(".art-fallback").length,
    imgs: document.querySelectorAll("img").length,
    seccoes: [...document.querySelectorAll("h1, h2, h3")].map((h) => h.textContent.trim().slice(0, 26)).slice(0, 8),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' QUE ROTAS DESENHAM?');
  console.log('='.repeat(98) + '\n');

  // *1. recarregar a partir da home*
  cdp.erros.length = 0;
  await ev(cdp, '', 'location.hash = "#/home"; location.reload(); "ok"');
  await espera(7000);
  const home0 = await ev(cdp, 'Home (apos reload)', MEDIR);
  console.log('  Home (reload) ....... ' + JSON.stringify(home0));

  // *2. as outras rotas, pela barra lateral*
  for (const [hash, nome] of [['#/library', 'Biblioteca'], ['#/history', 'Recentes'], ['#/home', 'Home (2.a)']]) {
    await ev(cdp, `ir para ${nome}`, `location.hash = ${JSON.stringify(hash)}; "ok"`);
    await espera(3000);
    const m = await ev(cdp, nome, MEDIR);
    console.log(`  ${nome.padEnd(20)} ${JSON.stringify(m)}`);
  }

  // *3. o que e' que o app exporta? o modulo arrancou?*
  await ev(cdp, 'o modulo arrancou?', `(async () => {
    try {
      const m = await import("./src/app.js?v=199");
      return { exporta: Object.keys(m).slice(0, 8), temArteParaItem: typeof m.arteParaItem };
    } catch (e) { return { erro: e.message.slice(0, 140) }; }
  })()`);

  console.log('\n  --- excepcoes durante as rotas ---');
  if (!cdp.erros.length) console.log('    (nada)');
  for (const e of cdp.erros.slice(0, 8)) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
