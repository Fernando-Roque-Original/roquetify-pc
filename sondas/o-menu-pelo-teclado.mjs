/**
 * language: JavaScript (ESM) — o menu abre por TECLADO, e as setas andam dentro
 * file: sondas/o-menu-pelo-teclado.mjs
 *
 * ===========================================================================
 * O DEFEITO QUE A AUDITORIA ACHOU
 * ===========================================================================
 * ***«Para teclado, o `Enter` no botao `⋯` abre-e-fecha no MESMO gesto.»***
 *
 * *O `abrirOMenuDeContexto` mostra o menu e da' o foco ao 1.o item* *— *mas o
 * `click` que o abriu continua a borbulhar ate' ao `document`, *o `closeTrackMenu`
 * ve um alvo fora do menu, e fecha tudo.*
 *
 * O que esta sonda prova, com teclado a serio:
 *   1. `Enter` no botao `⋯` **abre** o menu *(e ele fica aberto)*
 *   2. as **setas** movem o foco entre os itens
 *   3. o **`Home`** e o **`End`** vao aos extremos
 *   4. e o **`Esc`** fecha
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 340 ? t.slice(0, 340) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const O_ESTADO = `(() => {
  const m = document.querySelector("#track-context-menu");
  const activo = document.activeElement;
  return {
    menuAberto: m ? !m.hidden : null,
    itens: m && !m.hidden ? [...m.querySelectorAll('[role="menuitem"]')].length : 0,
    focado: activo ? ((activo.textContent || "").trim().slice(0, 30) || activo.tagName) : null,
    focadoNoMenu: Boolean(m && activo && m.contains(activo)),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' O MENU PELO TECLADO');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2600);
  await ev(cdp, 'fechar o menu, se aberto', `(() => { const m = document.querySelector("#track-context-menu"); if (m) m.hidden = true; return "ok"; })()`);

  // ---- 1. o botao «...» recebe o foco e o Enter abre ----
  console.log('  1. ENTER NO BOTAO «⋯»');
  await ev(cdp, 'focar o botao', `(() => {
    const b = document.querySelector(".track-more");
    if (!b) return "sem botao .track-more";
    b.focus();
    return { focado: document.activeElement === b, aria: b.getAttribute("aria-label") };
  })()`);
  await espera(400);

  await ev(cdp, 'ENTER (o teste do defeito)', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = document.querySelector(".track-more");
    if (!b) return "sem botao";
    // *o Enter num <button> dispara um clique — o mesmo caminho do teclado*
    b.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
    b.click();
    await esperar(500);
    const m = document.querySelector("#track-context-menu");
    return { menuAberto: m ? !m.hidden : null };
  })()`);
  await espera(500);
  const depoisDoEnter = await ev(cdp, 'o estado', O_ESTADO);
  void depoisDoEnter;

  // ---- 2. as setas ----
  if (depoisDoEnter?.menuAberto) {
    console.log('\n  2. AS SETAS');
    await ev(cdp, 'ArrowDown', `(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true })); return "ok"; })()`);
    await espera(300);
    await ev(cdp, 'depois do ArrowDown', O_ESTADO);
    await ev(cdp, 'End', `(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "End", bubbles: true })); return "ok"; })()`);
    await espera(300);
    await ev(cdp, 'depois do End', O_ESTADO);
    await ev(cdp, 'Home', `(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Home", bubbles: true })); return "ok"; })()`);
    await espera(300);
    await ev(cdp, 'depois do Home', O_ESTADO);

    // ---- 3. o Esc fecha ----
    console.log('\n  3. O ESC');
    await ev(cdp, 'Escape', `(() => { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return "ok"; })()`);
    await espera(500);
    await ev(cdp, 'depois do Escape', O_ESTADO);
  } else {
    console.log('\n  *** O MENU NAO ABRIU — o defeito persiste ***');
  }

  // ---- 4. e o rato continua a funcionar? ----
  console.log('\n  4. O RATO CONTINUA A FUNCIONAR');
  await ev(cdp, 'clique fora fecha', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = document.querySelector(".track-more");
    b?.click();
    await esperar(400);
    const abriu = !document.querySelector("#track-context-menu")?.hidden;
    document.body.click();
    await esperar(300);
    return { abriu, fechouComCliqueFora: Boolean(document.querySelector("#track-context-menu")?.hidden) };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
