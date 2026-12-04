/**
 * language: JavaScript (ESM) — o `pointer-events` chegou ao `::backdrop`?
 * file: sondas/o-pointer-events-do-backdrop.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' MEDIDO E CERTO
 * ===========================================================================
 *     a janela ......... 1920 x 1032
 *     o #source-dialog .. y=50 · h=966 · fundo=1016   ***dentro da janela***
 *     o max-height ...... 966px  (`calc(100dvh - 34 - 32)`)  ✅ aplicado
 *     a barra ........... y=0 · h=34
 *
 * ***Logo o `<dialog>` NAO cobre a barra.*** *E a pilha em `(1851, 17)` continua a
 * ter **um elemento so': `html`** — *enquanto com o dialogo fechado tem cinco.*
 *
 * ---------------------------------------------------------------------------
 * O QUE FALTA VERIFICAR: o `::backdrop` esta' MESMO a receber as minhas regras?
 * ---------------------------------------------------------------------------
 * *O `inset` e o `pointer-events` do `::backdrop` sao **pseudo-elementos**, e o
 * `getComputedStyle(el, "::backdrop")` pode devolver valores **por resolver** ou
 * nao reflectir o que o motor aplica.*
 *
 * O que esta sonda faz:
 *   1. le^ `getComputedStyle(d, "::backdrop")` **completo** (pointer-events, inset, background)
 *   2. e compara **quatro variantes** — *mexendo ao vivo no CSS, sem rebuild:*
 *        a) como esta'
 *        b) `::backdrop { display: none }`
 *        c) `::backdrop { pointer-events: none }`  (ja' esta', mas forçado)
 *        d) `::backdrop { inset: 34px 0 0 0 }` (ja' esta')
 *      *Depois de cada uma, mede a pilha no botao maximizar.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 1200 ? t.slice(0, 1200) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *A pilha no centro do maximizar.* */
const PILHA = `(() => {
  const nome = (el) => el.id ? "#" + el.id
    : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
  const mx = document.querySelector("#janela-maximizar");
  if (!mx) return "sem botao";
  const r = mx.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2);
  const cy = Math.round(r.top + r.height / 2);
  const p = document.elementsFromPoint(cx, cy);
  return { ponto: { x: cx, y: cy }, pilha: p.map((el, i) => i + ". " + nome(el)) };
})()`;

/** *Poe um pedaco de CSS ao vivo (sem rebuild).* */
const PUXAR = (css) => `(() => {
  let s = document.querySelector("#diag-backdrop");
  if (!s) { s = document.createElement("style"); s.id = "diag-backdrop"; document.head.append(s); }
  s.textContent = ${JSON.stringify(css)};
  return ${JSON.stringify(css)}.slice(0, 70);
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O `::backdrop` — chegou a receber as minhas regras?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2200);

  await ev(cdp, '1. o ::backdrop computado', `(() => {
    const d = document.querySelector("#source-dialog");
    const bd = getComputedStyle(d, "::backdrop");
    return {
      display: bd.display, pointerEvents: bd.pointerEvents, inset: bd.inset,
      top: bd.top, background: bd.backgroundColor, position: bd.position,
      zIndex: bd.zIndex, visibility: bd.visibility,
    };
  })()`);

  console.log('\n  ── a) COMO ESTÁ ──');
  await ev(cdp, 'a pilha', PILHA);

  for (const [nome, css] of [
    ['b) backdrop display:none', '#source-dialog::backdrop { display: none !important; }'],
    ['c) backdrop pointer-events:none (forçado)', '#source-dialog::backdrop { pointer-events: none !important; }'],
    ['d) backdrop inset 34px (forçado)', '#source-dialog::backdrop { inset: 34px 0 0 0 !important; pointer-events: none !important; }'],
  ]) {
    console.log(`\n  ── ${nome} ──`);
    await ev(cdp, 'aplicar', PUXAR(css));
    await espera(700);
    await ev(cdp, 'a pilha', PILHA);
  }

  console.log('\n  ── e limpar ──');
  await ev(cdp, 'limpar', `(() => { document.querySelector("#diag-backdrop")?.remove(); return "ok"; })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
