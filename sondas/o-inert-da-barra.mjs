/**
 * language: JavaScript (ESM) — o `inert` que o `showModal()` aplica à barra da janela
 * file: sondas/o-inert-da-barra.mjs
 *
 * ===========================================================================
 * ONDE ESTAMOS
 * ===========================================================================
 * ***MEDIDO, com controlo verdadeiro (`sondas/os-botoes-controlo-verdadeiro.mjs`):***
 *
 *     A · dialogo FECHADO ... tapados: ***0 de 4***   «path» · «svg» · «path»
 *     B · dialogo ABERTO .... tapados: ***4 de 4***   ***html*** nos quatro
 *
 * *E ja' se sabe que **nao e'** o `<dialog>` (esta' abaixo da barra) nem o
 * `::backdrop` (`inset: 34px` + `pointer-events: none`).*
 *
 * ---------------------------------------------------------------------------
 * A HIPOTESE QUE SOBRA: `inert`
 * ---------------------------------------------------------------------------
 * *Um `<dialog>` aberto com `showModal()` poe **`inert`** em tudo o que fica fora
 * da top layer.* *`inert` desliga ponteiro, foco e acessibilidade* — *e um elemento
 * `inert` **nao entra no hit-test**, logo `elementFromPoint` devolve o que esta'
 * por baixo (`html`).*
 *
 * O que esta sonda mede, **com o dialogo aberto:**
 *   1. `#janela-barra.inert` e o `inert` de cada botao
 *   2. o atributo `inert` **existe no DOM** ou e' so' herdado?
 *   3. e se **remover** o `inert` da barra faz os botoes voltarem ao hit-test
 *      -> *o que prova a cura antes de eu escrever uma linha de app*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 40000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1200 ? t.slice(0, 1200) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const BOTOES = `(() => {
  const b = document.querySelector("#janela-barra");
  if (!b) return "sem barra";
  return [...b.querySelectorAll("button")].filter((x) => x.getBoundingClientRect().width > 0).map((x) => {
    const r = x.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const quem = document.elementFromPoint(cx, cy);
    return {
      botao: x.id,
      noCentro: quem ? (quem.id ? "#" + quem.id : (typeof quem.className === "string" && quem.className ? "." + quem.className.split(" ")[0] : quem.tagName.toLowerCase())) : "null",
      tapado: Boolean(quem && !(quem === x || x.contains(quem))),
    };
  });
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O `inert` DA BARRA DA JANELA');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '1. abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2000);

  await ev(cdp, '2. o estado do inert', `(() => {
    const b = document.querySelector("#janela-barra");
    if (!b) return "sem barra";
    const mx = document.querySelector("#janela-maximizar");
    const caminho = [];
    for (let el = b; el; el = el.parentElement) {
      caminho.push((el.id ? "#" + el.id : el.tagName.toLowerCase()) + (el.inert ? " ***INERT***" : ""));
      if (el === document.documentElement) break;
    }
    return {
      barraInert: b.inert,
      barraAtributo: b.hasAttribute("inert"),
      maximizarInert: mx?.inert ?? null,
      maximizarClosestInert: mx?.closest("[inert]")?.id ?? null,
      cadeia: caminho,
      dialogoAberto: document.querySelectorAll("dialog[open]").length,
    };
  })()`);

  console.log('\n  ── e se eu REMOVER o `inert` da barra? ──');
  await ev(cdp, '3. remover o inert', `(() => {
    const b = document.querySelector("#janela-barra");
    b.inert = false;
    b.removeAttribute("inert");
    return { inert: b.inert, atributo: b.hasAttribute("inert") };
  })()`);
  await espera(600);
  await ev(cdp, '4. os botões', BOTOES);

  console.log('\n  ── volta a abrir (o Chromium re-aplica?) ──');
  await ev(cdp, '5. fechar e reabrir', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "fechado";
  })()`);
  await espera(700);
  await ev(cdp, '   abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2000);
  await ev(cdp, '6. o inert de novo', `(() => {
    const b = document.querySelector("#janela-barra");
    return { barraInert: b.inert, atributo: b.hasAttribute("inert") };
  })()`);
  await ev(cdp, '7. os botões', BOTOES);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
