/**
 * language: JavaScript (ESM) — a excepcao que ninguem ouve
 * file: sondas/o-renomear-a-excepcao.mjs
 *
 * ***O `renderSidebarPlaylists()` nao corre depois do rename, e nao ha' erro
 * visivel.*** *Ha' uma excepcao a ser engolida em algum lado.*
 *
 * *O `Runtime.exceptionThrown` do CDP ouve-a — **mesmo que o app a engula**.*
 *
 * *E escuto tambem o `Log.entryAdded` e o `console.error`.*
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
      const d = m.params.exceptionDetails;
      eventos.push({
        tipo: 'EXCEPCAO',
        texto: String(d?.exception?.description || d?.text || '').slice(0, 600),
        linha: d?.lineNumber,
        url: (d?.url || '').split('/').pop(),
      });
    }
    if (m.method === 'Log.entryAdded') {
      const e = m.params.entry;
      eventos.push({ tipo: 'LOG ' + e.level, texto: String(e.text || '').slice(0, 400) });
    }
    if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) {
      const texto = (m.params.args || []).map((a) => String(a.value ?? a.description ?? '')).join(' ');
      eventos.push({ tipo: 'CONSOLE ' + m.params.type, texto: texto.slice(0, 400) });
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 300)}`);
    return null;
  }
  console.log(`  ${etiqueta.padEnd(26)} ${JSON.stringify(r.result?.value)}`);
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NOME = 'Sonda excepcao';

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Log.enable').catch(() => {});
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(84));
  console.log(' A EXCEPCAO QUE NINGUEM OUVE');
  console.log('='.repeat(84) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);
  cdp.eventos.length = 0;   // *so' o que acontece a partir daqui*

  const id = await ev(cdp, 'o id',
    'document.querySelector(".sidebar-favorites > *[data-tipo=playlist]")?.dataset?.id ?? null');
  if (!id) { console.log('  sem playlist'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  await ev(cdp, 'menu', `(() => {
    const el = document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"]");
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    return "ok";
  })()`);
  await espera(450);
  await ev(cdp, 'Renomear', `(() => {
    const b = [...document.querySelectorAll("#track-context-menu [role=menuitem]")]
      .find((x) => /renomear playlist/i.test(x.textContent || ""));
    b?.click();
    return b ? "cliquei" : "sem item";
  })()`);
  await espera(1600);

  await ev(cdp, 'escrever', `(() => {
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, ${JSON.stringify(NOME)});
    c.dispatchEvent(new Event("input", { bubbles: true }));
    return c.value;
  })()`);
  await espera(120);

  console.log('\n  --- a submeter, e a ouvir ---\n');
  cdp.eventos.length = 0;
  await ev(cdp, 'submeter', '(() => { document.querySelector("#playlist-rename-dialog form").requestSubmit(); return "submeti"; })()');
  await espera(1600);

  await ev(cdp, 'o armazem',
    `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === ${JSON.stringify(id)}) || {}).nome ?? null`);
  await ev(cdp, 'a sidebar',
    `document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"] strong")?.textContent ?? null`);

  console.log('\n  --- o que o CDP ouviu (excepcoes, logs, console.error) ---\n');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) {
    console.log(`    [${e.tipo}] ${e.texto.split('\n')[0]}`);
    if (e.texto.includes('\n')) {
      for (const l of e.texto.split('\n').slice(1, 6)) console.log('        ' + l.slice(0, 120));
    }
  }

  await ev(cdp, 'restaurar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const p = l.find((x) => x.id === ${JSON.stringify(id)});
    const era = p?.nome;
    if (p) { p.nome = "Minha playlist"; localStorage.setItem("roquetify:playlists", JSON.stringify(l)); }
    return "era «" + era + "»";
  })()`);

  console.log('\n' + '='.repeat(84));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
