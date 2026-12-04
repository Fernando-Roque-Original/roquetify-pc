/**
 * language: JavaScript (ESM) — o `-webkit-app-region: drag` e' o culpado?
 * file: sondas/o-drag-da-barra.mjs
 *
 * ===========================================================================
 * O QUE JA' FALHOU, tudo medido
 * ===========================================================================
 *     o `<dialog>` a cobrir ......... rect `y=50` (abaixo dos 34)          ❌
 *     o `::backdrop` ................ `inset: 34px` + `pointer-events:none` ❌
 *     o `::backdrop` com 4 variantes  *incluindo `display: none`*          ❌
 *     o `inert` ..................... `false`                              ❌
 *     o markup ...................... 6/6 fieldset equilibrados            ❌
 *     o `show()` (nao-modal) ........ *estragou o dialogo*                 ❌
 *     a barra em `popover` .......... ***`["html"]` outra vez***           ❌
 *
 * ***Com o dialogo aberto, a pilha em `(1851,17)` e' sempre `["html"]`; fechado,
 * tem 6 elementos.***
 *
 * ---------------------------------------------------------------------------
 * A UNICA COISA QUE SOBRA: `-webkit-app-region: drag`
 * ---------------------------------------------------------------------------
 * *A `.janela-barra` tem `-webkit-app-region: **drag**`, e os `.janela-botao`
 * tem `no-drag` (`styles.css`).*
 *
 * *`drag` e' uma regiao especial do Chromium/Electron: *ela **nao e' um alvo de
 * eventos DOM** — *o `elementFromPoint` devolve o que esta' **por baixo**.*
 *
 * ***Mas com o dialogo fechado os botoes APARECEM** *(«path», «svg»)* — *porque
 * o `no-drag` dos botoes os devolve ao DOM.*
 *
 * > ### ***«Hipotese: quando a top layer esta' activa, o Chromium **ignora o
 * > ### `no-drag`** e a barra inteira volta a ser regiao de arrasto.»***
 *
 * O que esta sonda faz, **ao vivo, sem rebuild:**
 *   1. abre o dialogo, mede a pilha                    -> `["html"]`
 *   2. poe `-webkit-app-region: no-drag` na BARRA      -> mede outra vez
 *   3. repoe e testa so' nos botoes                    -> mede outra vez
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const PILHA = `(() => {
  const nome = (el) => el.id ? "#" + el.id
    : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
  const mx = document.querySelector("#janela-maximizar");
  const r = mx.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2);
  const cy = Math.round(r.top + r.height / 2);
  const p = document.elementsFromPoint(cx, cy);
  const b = document.querySelector("#janela-barra");
  return {
    dialogo: document.querySelector("dialog[open]")?.id ?? "nenhum",
    pilha: p.slice(0, 5).map((el, i) => i + ". " + nome(el)),
    livre: p[0] === mx || Boolean(p[0] && mx.contains(p[0])),
    appRegionBarra: getComputedStyle(b).getPropertyValue("-webkit-app-region"),
    appRegionBotao: getComputedStyle(mx).getPropertyValue("-webkit-app-region"),
  };
})()`;

const CSSAO = (css) => `(() => {
  let s = document.querySelector("#diag-drag");
  if (!s) { s = document.createElement("style"); s.id = "diag-drag"; document.head.append(s); }
  s.textContent = ${JSON.stringify(css)};
  return ${JSON.stringify(css)}.slice(0, 80);
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O `-webkit-app-region: drag` E O CULPADO?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. limpar', `(() => {
    document.querySelector("#diag-drag")?.remove();
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "ok";
  })()`);
  await espera(700);

  await ev(cdp, '1. abrir as Preferências', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);

  console.log('  ── A · como está (drag na barra, no-drag nos botões) ──');
  await ev(cdp, 'pilha', PILHA);

  console.log('\n  ── B · `no-drag` na BARRA INTEIRA ──');
  await ev(cdp, 'aplicar', CSSAO('#janela-barra { -webkit-app-region: no-drag !important; }'));
  await espera(700);
  await ev(cdp, 'pilha', PILHA);

  await ev(cdp, 'limpar css', `(() => { document.querySelector("#diag-drag")?.remove(); return "ok"; })()`);
  await espera(600);

  console.log('\n  ── C · `no-drag` EXPLÍCITO nos botões ──');
  await ev(cdp, 'aplicar', CSSAO('.janela-botao, #janela-barra button { -webkit-app-region: no-drag !important; }'));
  await espera(700);
  await ev(cdp, 'pilha', PILHA);

  await ev(cdp, 'limpar css', `(() => { document.querySelector("#diag-drag")?.remove(); return "ok"; })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
