/**
 * language: JavaScript (ESM) — a PASTA renomeia e repinta? (passo a passo)
 * file: sondas/o-renomear-pasta-passo-a-passo.mjs
 *
 * ***A playlist grava e a sidebar nao repinta.*** *Mas o `aplicarNomeDaPlaylist`
 * **ja'** chama `renderSidebarPlaylists()`.* *Logo, ou o handler do app **nao
 * corre**, ou corre **e algo o desfaz logo a seguir** — *e ha' DOIS handlers no
 * mesmo `submit`: o do app no `<form>`, e o meu no `<dialog>` (`pedirTextoSimples`).*
 *
 * *Esta sonda mede a **PASTA**, que e' o caso onde os dois apontam para sitios
 * diferentes.* *Se a pasta falhar, o defeito e' a corrida entre os handlers;*
 * *se a pasta funcionar, o da playlist e' outra coisa.*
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

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) {
    console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${String(e.message || e).slice(0, 80)}`);
    return null;
  }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXCEPCAO: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  console.log(`  ${etiqueta.padEnd(36)} ${JSON.stringify(r.result?.value)}`);
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(84));
  console.log(' RENOMEAR UMA PASTA — passo a passo');
  console.log('='.repeat(84) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  // *1. criar uma pasta de teste pelo menu de uma playlist*
  const idPl = await ev(cdp, 'o id de uma playlist',
    'document.querySelector(".sidebar-favorites > *[data-tipo=playlist]")?.dataset?.id ?? null');
  if (!idPl) { console.log('  sem playlist'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  await ev(cdp, 'abrir o menu dela', `(() => {
    const el = document.querySelector(".sidebar-favorites > *[data-id=\\"${idPl}\\"]");
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    return "ok";
  })()`);
  await espera(500);
  await ev(cdp, 'clicar em Criar pasta', `(() => {
    const b = [...document.querySelectorAll("#track-context-menu [role=menuitem]")]
      .find((x) => /criar pasta/i.test(x.textContent || ""));
    if (!b) return "sem item";
    b.click();
    return "cliquei";
  })()`);
  await espera(700);

  await ev(cdp, 'o dialogo abriu?', 'Boolean(document.querySelector("#playlist-rename-dialog")?.open)');
  await ev(cdp, 'escrever «Antes»', `(() => {
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "Antes");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    return c.value;
  })()`);
  await espera(150);
  await ev(cdp, 'submeter', '(() => { const f = document.querySelector("#playlist-rename-dialog form"); f.requestSubmit(); return "submeti"; })()');
  await espera(900);

  const idPasta = await ev(cdp, 'o id da pasta criada',
    '(JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").pastas || [])[0]?.id ?? null');
  await ev(cdp, 'o nome dela no armazem',
    `((JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").pastas || []).find((p) => p.id === ${JSON.stringify(idPasta)}) || {}).nome ?? null`);
  await ev(cdp, 'o nome dela na sidebar',
    'document.querySelector(".sidebar-pasta strong")?.textContent ?? null');

  // *2. renomear PELO MENU da pasta*
  await ev(cdp, 'abrir o menu da pasta', `(() => {
    const el = document.querySelector(".sidebar-pasta");
    if (!el) return "sem pasta";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    return "ok";
  })()`);
  await espera(500);
  await ev(cdp, 'os itens do menu da pasta',
    '[...document.querySelectorAll("#track-context-menu [role=menuitem]")].map((b) => b.textContent)');
  await ev(cdp, 'clicar em Renomear pasta', `(() => {
    const b = [...document.querySelectorAll("#track-context-menu [role=menuitem]")]
      .find((x) => /renomear pasta/i.test(x.textContent || ""));
    if (!b) return "sem item";
    b.click();
    return "cliquei";
  })()`);
  await espera(700);

  await ev(cdp, 'o dialogo abriu?', 'Boolean(document.querySelector("#playlist-rename-dialog")?.open)');
  await ev(cdp, 'o titulo do dialogo', '(document.querySelector("#playlist-rename-dialog-title") || {}).textContent ?? null');
  await ev(cdp, 'o valor do campo', 'document.querySelector("#playlist-rename-input")?.value ?? null');

  await ev(cdp, 'escrever «Depois»', `(() => {
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "Depois");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    return c.value;
  })()`);
  await espera(150);
  await ev(cdp, 'submeter', '(() => { const f = document.querySelector("#playlist-rename-dialog form"); f.requestSubmit(); return "submeti"; })()');
  await espera(1200);

  await ev(cdp, 'o dialogo fechou?', '!document.querySelector("#playlist-rename-dialog")?.open');
  await ev(cdp, 'o nome no ARMAZEM',
    `((JSON.parse(localStorage.getItem("roquetify:pastas") || "{}").pastas || []).find((p) => p.id === ${JSON.stringify(idPasta)}) || {}).nome ?? null`);
  await ev(cdp, 'o nome na SIDEBAR', 'document.querySelector(".sidebar-pasta strong")?.textContent ?? null');

  // *3. limpar pelo id*
  await ev(cdp, 'limpar (pelo id)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = (d.pastas || []).filter((p) => ${JSON.stringify(idPasta)} === p.id).map((p) => p.id);
    if (!ids.length) return "nada";
    const pl = (d.pastas || []).filter((p) => ids.includes(p.id)).flatMap((p) => p.playlists_internas || []);
    d.pastas = (d.pastas || []).filter((p) => !ids.includes(p.id));
    const ordem = [];
    for (const i of (d.ordem || [])) {
      if (ids.includes(i.id)) { for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x }); continue; }
      ordem.push(i);
    }
    for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x });
    d.ordem = ordem;
    localStorage.setItem("roquetify:pastas", JSON.stringify(d));
    return "apaguei " + ids.join(",");
  })()`);

  console.log('\n' + '='.repeat(84));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
