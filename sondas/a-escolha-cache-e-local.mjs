/**
 * language: JavaScript (ESM) — a escolha cache/local, medida nos dois sitios
 * file: sondas/a-escolha-cache-e-local.mjs
 *
 * ===========================================================================
 * O PEDIDO
 * ===========================================================================
 * *O operador:* ***«nao tem como selecionar se eu quero baixar a musica
 * exclusivamente no cache ou no local, adicionar essa opção… e junto com isso por
 * opcao de abrir a pasta dos downloads locais».***
 *
 * *MEDIDO antes: o `downloadTrack` gravava **sempre os dois**.*
 *
 * O que se mede AGORA, nos dois sitios:
 *   1. o **menu da faixa**: tres modos, com o `✓` no guardado
 *   2. as **Preferencias**: o `<select>`, o aviso da consequencia, e o botao da pasta
 *   3. e a **pasta** que o botao abre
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
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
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
  return { ws, enviar, alvo, eventos };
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
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 420 ? t.slice(0, 420) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A ESCOLHA CACHE / LOCAL, nos dois sitios');
  console.log('='.repeat(98) + '\n');

  // ---- 0. por o modo em «ambos» (a omissao) ----
  await ev(cdp, '0. repor a omissao', `localStorage.setItem("roquetify:download-modo", JSON.stringify("ambos")); localStorage.getItem("roquetify:download-modo")`);

  // ---- 1. AS PREFERENCIAS ----
  console.log('  1. AS PREFERENCIAS');
  await ev(cdp, 'abrir as Preferencias', `(() => {
    document.querySelector("#source-settings")?.click();
    return "ok";
  })()`);
  await espera(1200);

  await ev(cdp, 'o <select> e o botao da pasta', `(() => {
    const sel = document.querySelector("#download-modo");
    const btn = document.querySelector("#downloads-abrir-pasta");
    const nota = document.querySelector("#downloads-pasta-nota");
    if (!sel) return "*** sem o <select> ***";
    return {
      opcoes: [...sel.options].map((o) => ({ valor: o.value, texto: o.textContent.trim().slice(0, 44) })),
      valorActual: sel.value,
      botaoDaPasta: { existe: Boolean(btn), visivel: btn ? !btn.hidden : null, texto: btn ? btn.textContent.trim() : null },
      notaVisivel: nota ? !nota.hidden : null,
    };
  })()`);

  // ---- 2. mudar para «só no local» e ver o aviso ----
  await ev(cdp, 'mudar para «só no local»', `(() => {
    const sel = document.querySelector("#download-modo");
    if (!sel) return "sem select";
    sel.value = "local";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return { valor: sel.value, guardado: localStorage.getItem("roquetify:download-modo"), aviso: (document.querySelector("#download-modo-status")?.textContent || "").slice(0, 90) };
  })()`);

  // ---- 3. o botao da pasta, nas Preferencias ----
  await ev(cdp, 'carregar no botao da pasta', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const btn = document.querySelector("#downloads-abrir-pasta");
    if (!btn || btn.hidden) return "o botao nao esta' visivel";
    btn.click();
    await esperar(1000);
    return { status: (document.querySelector("#download-modo-status")?.textContent || "").slice(0, 110) };
  })()`);

  // ---- 4. repor «ambos» e fechar ----
  await ev(cdp, 'repor «ambos» e fechar', `(() => {
    const sel = document.querySelector("#download-modo");
    if (sel) { sel.value = "ambos"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    document.querySelector("#source-dialog-close")?.click();
    return { guardado: localStorage.getItem("roquetify:download-modo") };
  })()`);
  await espera(600);

  // ---- 5. O MENU DA FAIXA ----
  console.log('\n  2. O MENU DA FAIXA');
  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2200);
  await ev(cdp, 'abrir o menu', `(() => {
    const linha = document.querySelector(".library-row, .track-row, [data-item-id]");
    if (!linha) return "sem faixa";
    const r = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 80), clientY: Math.round(r.top + 12) }));
    return "ok";
  })()`);
  await espera(900);
  await ev(cdp, 'os itens de download', `(() => {
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return "o menu nao abriu";
    const t = [...menu.querySelectorAll('[role="menuitem"]')].map((b) => (b.textContent || "").trim());
    return { deDownload: t.filter((x) => /cache|local|Downloads/i.test(x)), marcado: t.filter((x) => x.startsWith("✓")) };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
