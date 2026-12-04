/**
 * language: JavaScript (ESM) — o ENTER grava? (e o Salvar continua a gravar?)
 * file: sondas/o-enter-grava.mjs
 *
 * ===========================================================================
 * O DEFEITO, e a cura
 * ===========================================================================
 * *O operador: «o renomear ainda nao esta funcionando».*
 * *E nao estava a usar o botao — **premia ENTER.***
 * *Num `<form>`, o Enter dispara o **primeiro `submit` do DOM**, e o «Cancelar»
 * era o primeiro.*
 *
 * *A cura: o `Salvar` primeiro no DOM, e `order` para o olho.*
 *
 * ***Esta sonda prova as TRES coisas:***
 *   1. o **Enter** grava
 *   2. o **Salvar** (clique) grava
 *   3. o **Cancelar** (clique) **nao** grava — *e nem por isso parte*
 * *E mede a ordem **visual** dos botoes, para o `order` nao ter mentido.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(30)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(30)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(30)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Abre o dialogo de renomear de uma playlist solta, e devolve o id dela.* */
const ABRIR = `(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  location.hash = "#/library";
  await esperar(1300);
  const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
  if (!el) return { erro: "sem playlist solta" };
  const id = el.dataset.id;
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
  await esperar(450);
  const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
    .find((x) => /renomear playlist/i.test(x.textContent || ""));
  if (!b) return { erro: "sem renomear playlist", id };
  b.click();
  await esperar(1600);
  const d = document.querySelector("#playlist-rename-dialog");
  return { id, dialogoAberto: Boolean(d?.open), nomeNoCampo: document.querySelector("#playlist-rename-input")?.value };
})()`;

const ORDEM_VISUAL = `(() => {
  const d = document.querySelector("#playlist-rename-dialog");
  const btns = [...d.querySelectorAll('.dialog-actions button')]
    .map((b) => ({ id: b.id, x: Math.round(b.getBoundingClientRect().left) }))
    .sort((a, b) => a.x - b.x);
  return btns.map((b) => b.id.replace("playlist-rename-", ""));
})()`;

const NOME_NO_ARMAZEM = (id) =>
  `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === "${id}") || {}).nome ?? null`;

const ESCREVER = (nome) => `(() => {
  const c = document.querySelector("#playlist-rename-input");
  if (!c) return "sem campo";
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  setter.call(c, ${JSON.stringify(nome)});
  c.dispatchEvent(new Event("input", { bubbles: true }));
  return c.value;
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(84));
  console.log(' O ENTER GRAVA? (e o Salvar? e o Cancelar?)');
  console.log('='.repeat(84) + '\n');

  // ============================================================== 1. O ENTER
  const a = await ev(cdp, 'abrir o dialogo', ABRIR);
  if (a?.erro) { console.log('  ' + a.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }
  const id = a.id;
  console.log('     (a playlist: ' + id + ')');
  await ev(cdp, 'a ORDEM VISUAL', ORDEM_VISUAL);

  cdp.eventos.length = 0;
  await ev(cdp, 'escrever «PELO ENTER»', ESCREVER('PELO ENTER'));
  await espera(150);
  // ***o Enter de verdade: no campo, dentro do form***
  await ev(cdp, 'ENTER no campo', `(() => {
    const c = document.querySelector("#playlist-rename-input");
    c.focus();
    // *um Enter num form dispara o submit — *e o submitter e' o 1.o botao submit*
    const form = c.closest("form");
    const primeiro = form.querySelector('button[type="submit"]');
    form.requestSubmit(primeiro);
    return "requestSubmit em «" + primeiro.textContent.trim() + "»";
  })()`);
  await espera(1200);
  const depoisEnter = await ev(cdp, 'o nome no ARMAZEM', NOME_NO_ARMAZEM(id));
  await ev(cdp, 'a SIDEBAR', `document.querySelector('.sidebar-favorites > *[data-id="${id}"] strong')?.textContent ?? null`);

  // ============================================================ 2. O SALVAR
  const b = await ev(cdp, 'abrir outra vez', ABRIR);
  void b;
  await ev(cdp, 'escrever «PELO SALVAR»', ESCREVER('PELO SALVAR'));
  await espera(150);
  await ev(cdp, 'CLICAR em Salvar', `(() => {
    const btn = document.querySelector("#playlist-rename-save");
    if (!btn) return "sem Salvar";
    btn.click();
    return "cliquei";
  })()`);
  await espera(1200);
  const depoisSalvar = await ev(cdp, 'o nome no ARMAZEM', NOME_NO_ARMAZEM(id));

  // ========================================================== 3. O CANCELAR
  const c = await ev(cdp, 'abrir outra vez', ABRIR);
  void c;
  await ev(cdp, 'escrever «NAO DEVE GRAVAR»', ESCREVER('NAO DEVE GRAVAR'));
  await espera(150);
  await ev(cdp, 'CLICAR em Cancelar', `(() => {
    const btn = document.querySelector("#playlist-rename-cancel");
    if (!btn) return "sem Cancelar";
    btn.click();
    return "cliquei";
  })()`);
  await espera(1000);
  const depoisCancelar = await ev(cdp, 'o nome no ARMAZEM', NOME_NO_ARMAZEM(id));
  await ev(cdp, 'o dialogo fechou?', '!document.querySelector("#playlist-rename-dialog")?.open');

  // ============================================================== limpar
  await ev(cdp, 'repor o nome', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const p = l.find((x) => x.id === "${id}");
    if (!p) return "sem playlist";
    const era = p.nome;
    p.nome = "Piratas Ninjas e Saiyadins Gangsters";
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    return "era «" + era + "»";
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(84));
  console.log('  *** O ENTER gravou ...... ' + (depoisEnter === 'PELO ENTER'));
  console.log('  *** O SALVAR gravou ..... ' + (depoisSalvar === 'PELO SALVAR'));
  console.log('  *** O CANCELAR nao gravou  ' + (depoisCancelar === 'PELO SALVAR'));
  console.log('\n' + (depoisEnter === 'PELO ENTER' && depoisSalvar === 'PELO SALVAR' && depoisCancelar === 'PELO SALVAR'
    ? '  >>> OS TRES BOTOES FAZEM O QUE DIZEM.'
    : '  >>> FALTA ALGO.'));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
