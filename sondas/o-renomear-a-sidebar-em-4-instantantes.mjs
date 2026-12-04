/**
 * language: JavaScript (ESM) — a sidebar, lida em QUATRO instantes
 * file: sondas/o-renomear-a-sidebar-em-4-instantantes.mjs
 *
 * ===========================================================================
 * O QUE JA' SE SABE
 * ===========================================================================
 *   pasta ..... grava **e** repinta           ✅
 *   playlist .. grava, e a sidebar **nao**    ✗   (lido 1,2s depois)
 *
 * *E o `aplicarNomeDaPlaylist` (o handler do app) **ja'** chama
 * `renderSidebarPlaylists()` — *e logo a seguir `runRoute()`.*
 *
 * ***Logo a suspeita e': algo REPINTA a sidebar por cima, com o nome velho.***
 *
 * *Esta sonda le^ a sidebar em **quatro** instantes — *0ms, 100ms, 500ms e
 * 1500ms depois do submit* — *e o armazem no fim.* *Se o nome aparecer e depois
 * desaparecer, o culpado e' quem corre **depois**.*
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
    console.log(`  ${etiqueta.padEnd(30)} *** CDP: ${String(e.message || e).slice(0, 80)}`);
    return null;
  }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(30)} *** EXCEPCAO: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  console.log(`  ${etiqueta.padEnd(30)} ${JSON.stringify(r.result?.value)}`);
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NOME = 'Sonda instantes';

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(84));
  console.log(' A SIDEBAR, EM QUATRO INSTANTES');
  console.log('='.repeat(84) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  const id = await ev(cdp, 'o id da playlist',
    'document.querySelector(".sidebar-favorites > *[data-tipo=playlist]")?.dataset?.id ?? null');
  if (!id) { console.log('  sem playlist'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  await ev(cdp, 'o nome de origem',
    `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === ${JSON.stringify(id)}) || {}).nome ?? null`);

  // *abrir o dialogo pelo menu (o caminho do operador)*
  await ev(cdp, 'menu da playlist', `(() => {
    const el = document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"]");
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    return "ok";
  })()`);
  await espera(450);
  await ev(cdp, 'clicar Renomear', `(() => {
    const b = [...document.querySelectorAll("#track-context-menu [role=menuitem]")]
      .find((x) => /renomear playlist/i.test(x.textContent || ""));
    b?.click();
    return b ? "cliquei" : "sem item";
  })()`);
  await espera(1600);
  await ev(cdp, 'o dialogo abriu', 'Boolean(document.querySelector("#playlist-rename-dialog")?.open)');

  // *o nome, ao longo do tempo*
  await ev(cdp, 'escrever', `(() => {
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, ${JSON.stringify(NOME)});
    c.dispatchEvent(new Event("input", { bubbles: true }));
    return c.value;
  })()`);
  await espera(120);

  const lerSidebar = `(() => {
    const el = document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"] strong");
    return el ? el.textContent : null;
  })()`;
  const lerArmazem = `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === ${JSON.stringify(id)}) || {}).nome ?? null`;

  await ev(cdp, 'submeter', '(() => { document.querySelector("#playlist-rename-dialog form").requestSubmit(); return "submeti"; })()');

  await espera(0);
  await ev(cdp, '+0ms   a sidebar', lerSidebar);
  await espera(100);
  await ev(cdp, '+100ms a sidebar', lerSidebar);
  await espera(400);
  await ev(cdp, '+500ms a sidebar', lerSidebar);
  await espera(1000);
  await ev(cdp, '+1500ms a sidebar', lerSidebar);
  await ev(cdp, 'o ARMAZEM', lerArmazem);
  await ev(cdp, 'o hash', 'location.hash');
  await ev(cdp, 'o h1 da pagina', 'document.querySelector(".collection-hero-copy h1")?.textContent ?? document.querySelector("h1")?.textContent ?? null');

  // *limpar*
  await ev(cdp, 'restaurar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const p = l.find((x) => x.id === ${JSON.stringify(id)});
    if (!p) return "sem playlist";
    const era = p.nome;
    p.nome = "Piratas Ninjas e Saiyadins Gangsters";
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    return "era «" + era + "»";
  })()`);

  console.log('\n' + '='.repeat(84));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
