/**
 * language: JavaScript (ESM) — o renomear, passo a passo, sem esconder erros
 * file: sondas/o-renomear-passo-a-passo.mjs
 *
 * ***A sonda anterior devolvia `{}` e eu nao sabia por que^.***
 *
 * *Esta faz o contrario: **um passo por chamada**, e cada um devolve
 * `{ ok, erro }`. Se um falhar, sei **qual** e **por que^* — *e nao ha' um
 * `IIFE` gigante onde a excepcao se perde.*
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

/** *Avalia e **diz sempre** o que aconteceu.* */
async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) {
    console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${String(e.message || e).slice(0, 90)}`);
    return null;
  }
  if (r.exceptionDetails) {
    const d = String(r.exceptionDetails.exception?.description || r.exceptionDetails.text || '').slice(0, 220);
    console.log(`  ${etiqueta.padEnd(34)} *** EXCEPCAO: ${d}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(34)} ${JSON.stringify(v)}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 1200));

  console.log('='.repeat(84));
  console.log(' RENOMEAR UMA PLAYLIST — passo a passo');
  console.log('='.repeat(84) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"');
  await new Promise((ok) => setTimeout(ok, 1500));
  await ev(cdp, 'o hash', 'location.hash');
  await ev(cdp, 'quantas na sidebar', 'document.querySelectorAll(".sidebar-favorites > *").length');

  const id = await ev(cdp,
    'o id da 1.a playlist',
    'document.querySelector(".sidebar-favorites > *[data-tipo=playlist]")?.dataset?.id ?? null');
  if (!id) { console.log('\n  sem playlist solta — *abortar*'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  await ev(cdp, 'o nome no armazem (antes)',
    `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === ${JSON.stringify(id)}) || {}).nome ?? null`);

  // ---- 1. abrir o menu de contexto
  await ev(cdp, 'disparar o contextmenu', `(() => {
    const el = document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"]");
    if (!el) return "sem linha";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    return "ok";
  })()`);
  await new Promise((ok) => setTimeout(ok, 500));

  await ev(cdp, 'os itens do menu',
    '[...document.querySelectorAll("#track-context-menu [role=menuitem]")].map((b) => b.textContent)');

  // ---- 2. clicar em «Renomear playlist»
  await ev(cdp, 'clicar em Renomear', `(() => {
    const b = [...document.querySelectorAll("#track-context-menu [role=menuitem]")]
      .find((x) => /renomear playlist/i.test(x.textContent || ""));
    if (!b) return "sem item";
    b.click();
    return "cliquei";
  })()`);
  await new Promise((ok) => setTimeout(ok, 1800));

  await ev(cdp, 'o hash depois', 'location.hash');
  await ev(cdp, 'o dialogo abriu?', 'Boolean(document.querySelector("#playlist-rename-dialog")?.open)');
  await ev(cdp, 'o valor do campo', 'document.querySelector("#playlist-rename-input")?.value ?? null');

  // ---- 3. escrever e submeter
  await ev(cdp, 'escrever no campo', `(() => {
    const c = document.querySelector("#playlist-rename-input");
    if (!c) return "sem campo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "Nome da sonda passo a passo");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    return c.value;
  })()`);
  await new Promise((ok) => setTimeout(ok, 200));

  await ev(cdp, 'submeter', `(() => {
    const d = document.querySelector("#playlist-rename-dialog");
    const f = d?.querySelector("form");
    if (!f) return "sem form";
    f.requestSubmit();
    return "submeti";
  })()`);
  await new Promise((ok) => setTimeout(ok, 1200));

  await ev(cdp, 'o dialogo fechou?', '!document.querySelector("#playlist-rename-dialog")?.open');

  // ---- 4. A PROVA: o armazenamento
  await ev(cdp, 'o nome no armazem (depois)',
    `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === ${JSON.stringify(id)}) || {}).nome ?? null`);
  await ev(cdp, 'o nome na sidebar',
    `document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"] strong")?.textContent ?? null`);

  // ---- 5. limpar pelo id
  await ev(cdp, 'restaurar o nome', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const p = l.find((x) => x.id === ${JSON.stringify(id)});
    if (!p) return "sem playlist";
    const era = p.nome;
    p.nome = "Minha playlist";
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    return "era «" + era + "»";
  })()`);

  console.log('\n' + '='.repeat(84));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
