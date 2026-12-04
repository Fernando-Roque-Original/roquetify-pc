/**
 * language: JavaScript (ESM) — o rodape NAO se move. *Quem rola, entao?*
 * file: sondas/quem-rola-o-rodape.mjs
 *
 * ===========================================================================
 * A CONTRADICAO QUE FALTA DESLINDAR
 * ===========================================================================
 * ***MEDIDO em vinte posicoes de scroll (`scrollTop` de 0 a 2480):***
 *
 *     scroll 0 .... rodape.topo 556  fundo 639
 *     scroll 2480 . rodape.topo 556  fundo 639   <- ***NAO SE MOVEU***
 *
 * ***Mas o print do TOPO mostra o rodape a MEIO do dialogo, com «Ocean» e
 * «Haze» por baixo dele.***
 *
 * > ### ***«Se o rodape nao se move quando o scroll vai de 0 a 2480, ele nao
 * > ### esta' a ser rolado — *logo nao e' filho do que rola.»***
 *
 * O que esta sonda faz:
 *   1. **quem tem `scrollTop > 0`** depois de eu mandar rolar o `#source-dialog`
 *   2. se o `#source-dialog` rola **de facto** (antes/depois)
 *   3. **o pai de cada elemento da cadeia** — *e se algum tem `overflow`*
 *   4. o `position` computado do rodape **e do pai dele**
 *   5. e o **offsetTop/offsetParent** do rodape (a posicao no fluxo)
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas.find((p) => (p.url || '').includes('41730')) || paginas[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1000 ? t.slice(0, 1000) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' O RODAPE NAO SE MOVE — quem rola, entao?');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const b = document.querySelector("#source-settings");
    if (b) b.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true };
    }
    return { aberto: false };
  })()`);
  await espera(1500);

  await ev(cdp, '1. ANTES de rolar', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ra = acoes[acoes.length - 1];
    const rd = d.getBoundingClientRect(), rr = ra.getBoundingClientRect();
    return {
      dialogoScrollTop: d.scrollTop,
      dialogoMax: d.scrollHeight - d.clientHeight,
      rodapeY: Math.round(rr.top),
      rodapeOffsetTop: ra.offsetTop,
      rodapeOffsetParent: ra.offsetParent ? (ra.offsetParent.id || ra.offsetParent.tagName) : null,
      formOffsetTop: form.offsetTop,
    };
  })()`);

  await ev(cdp, '2. mandar rolar 1200', `(() => {
    const d = document.querySelector("#source-dialog");
    d.scrollTop = 1200;
    return { pedi: 1200, ficou: d.scrollTop };
  })()`);
  await espera(600);

  await ev(cdp, '3. DEPOIS de rolar', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ra = acoes[acoes.length - 1];
    const rd = d.getBoundingClientRect(), rr = ra.getBoundingClientRect();
    return {
      dialogoScrollTop: d.scrollTop,
      rodapeY: Math.round(rr.top),
      rodapeOffsetTop: ra.offsetTop,
      formY: Math.round(form.getBoundingClientRect().top),
      dialogoY: Math.round(rd.top),
    };
  })()`);

  await ev(cdp, '4. QUEM TEM scrollTop > 0', `(() => {
    const d = document.querySelector("#source-dialog");
    const todos = [...d.querySelectorAll("*")];
    const roladores = todos.filter((el) => el.scrollTop > 0)
      .map((el) => ({ quem: el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""), scrollTop: Math.round(el.scrollTop), scrollH: el.scrollHeight, clientH: el.clientHeight }));
    return { dialogoScrollTop: d.scrollTop, quemRola: roladores };
  })()`);

  await ev(cdp, '5. a cadeia do rodape', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ra = acoes[acoes.length - 1];
    const out = [];
    let el = ra;
    for (let i = 0; i < 5 && el; i++) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out.push({
        nivel: i,
        quem: el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
        y: Math.round(r.top),
        h: Math.round(r.height),
        position: cs.position,
        overflowY: cs.overflowY,
        scrollTop: Math.round(el.scrollTop),
        display: cs.display,
      });
      el = el.parentElement;
    }
    return out;
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
