/**
 * language: JavaScript (ESM) — o que a sidebar VE quando desenha
 * file: sondas/o-que-a-sidebar-ve.mjs
 *
 * ===========================================================================
 * O ENIGMA
 * ===========================================================================
 *   o ARMAZEM ....... «Sonda instantes»   ← gravou
 *   o h1 da pagina ... «Sonda instantes»   ← o `renderPlaylist` correu
 *   a SIDEBAR ........ «Minha playlist»    ← e o `renderSidebarPlaylists` nao viu
 *
 * *O `aplicarNomeDaPlaylist` chama os dois.* *Logo, ou a `renderSidebarPlaylists`
 * **nao corre**, ou **corre e le^ outro dado**.
 *
 * ***Nao adivinho: instrumento.*** *Envolvo a `renderSidebarPlaylists` num
 * `Proxy` que grava o que ela desenha, e leio a consola do CDP.*
 *
 * *E o truque esta' em **nao** chamar a funcao de fora: o `app.js` e' um modulo
 * ES, e as funcoes dele **nao estao em `globalThis`.*** *Entao instrumento o
 * **DOM**: um `MutationObserver` na `.sidebar-favorites` ve^ **quando** ela muda
 * e **para o que**.*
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
  const consola = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.consoleAPICalled') {
      const texto = (m.params.args || []).map((a) => String(a.value ?? a.description ?? '')).join(' ');
      if (texto.startsWith('[side]')) consola.push(texto);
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
  return { ws, enviar, alvo, consola };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(28)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(28)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 160)}`);
    return null;
  }
  console.log(`  ${etiqueta.padEnd(28)} ${JSON.stringify(r.result?.value)}`);
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const NOME = 'Sonda ve';

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(84));
  console.log(' O QUE A SIDEBAR VE QUANDO DESENHA');
  console.log('='.repeat(84) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  const id = await ev(cdp, 'o id',
    'document.querySelector(".sidebar-favorites > *[data-tipo=playlist]")?.dataset?.id ?? null');
  if (!id) { console.log('  sem playlist'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  // *1. o observador, ANTES de mexer em nada*
  await ev(cdp, 'instalar o observador', `(() => {
    const caixa = document.querySelector(".sidebar-favorites");
    if (!caixa) return "sem caixa";
    window.__visto = [];
    const ver = () => {
      const nomes = [...caixa.querySelectorAll(":scope > *")]
        .map((el) => (el.querySelector("strong") || {}).textContent || "?");
      window.__visto.push(nomes.join(" | "));
    };
    window.__obs = new MutationObserver(ver);
    window.__obs.observe(caixa, { childList: true, subtree: true, characterData: true });
    ver();
    return "instalado — agora: " + window.__visto[0];
  })()`);

  // *2. o menu e o dialogo*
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

  // *3. submeter e ver o que o observador apanhou*
  await ev(cdp, 'submeter', '(() => { document.querySelector("#playlist-rename-dialog form").requestSubmit(); return "submeti"; })()');
  await espera(1500);

  const visto = await ev(cdp, 'o que o observador viu', 'window.__visto');
  const agora = await ev(cdp, 'a sidebar agora',
    `document.querySelector(".sidebar-favorites > *[data-id=\\"${id}\\"] strong")?.textContent ?? null`);
  await ev(cdp, 'o armazem',
    `(JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === ${JSON.stringify(id)}) || {}).nome ?? null`);

  console.log('\n  a sequencia do que a sidebar MOSTROU:');
  (visto || []).forEach((s, i) => console.log(`    ${i}. ${s}`));

  // *mantem o título do documento para ver se o #180 aparece*
  await ev(cdp, 'limpar o observador', '(() => { window.__obs?.disconnect(); return "ok"; })()');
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
