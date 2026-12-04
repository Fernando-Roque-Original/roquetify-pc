/**
 * language: JavaScript (ESM) — a PILHA COMPLETA no centro do botão maximizar
 * file: sondas/a-pilha-no-maximizar.mjs
 *
 * ===========================================================================
 * O QUE FICA DESCARTADO, com medicao
 * ===========================================================================
 *     o `<dialog>` a cobrir ...... rect `y=50` (abaixo dos 34 da barra)     ❌
 *     o `::backdrop` ............. `inset: 34px` + `pointer-events: none`  ❌
 *     o `inert` .................. `false`, e remover nao muda nada        ❌
 *
 * *E os botoes continuam `html` com o dialogo aberto, `path`/`svg` com ele fechado.*
 *
 * ---------------------------------------------------------------------------
 * O QUE FALTA: A PILHA **TODA**, NAO SO' O TOPO
 * ---------------------------------------------------------------------------
 * *Todas as sondas usaram `elementsFromPoint(x, y)[0]` — *so' o **topo**.*
 * *`html` no topo quer dizer que **nada** esta' naquele ponto* — *mas a pilha pode
 * ter mais elementos, e um deles explica o bloqueio.*
 *
 * O que esta sonda faz, **com o dialogo aberto:**
 *   1. `elementsFromPoint` **completo** (todos) no centro de cada botao
 *   2. o rect do `#source-dialog`, da `#janela-barra` e do `body`
 *   3. `elementFromPoint(x, 5)` — *o topo absoluto da janela*
 *   4. e repete tudo **com o dialogo fechado** — *a comparacao*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1500 ? t.slice(0, 1500) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const PILHA = `(() => {
  const nome = (el) => el.id ? "#" + el.id
    : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
  const barra = document.querySelector("#janela-barra");
  const dlg = document.querySelector("#source-dialog");
  const rd = dlg ? dlg.getBoundingClientRect() : null;
  const rb = barra ? barra.getBoundingClientRect() : null;
  const mx = document.querySelector("#janela-maximizar");
  if (!mx) return "sem maximizar";
  const r = mx.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2);
  const cy = Math.round(r.top + r.height / 2);
  const pilha = document.elementsFromPoint(cx, cy);
  return {
    dialogoAberto: document.querySelectorAll("dialog[open]").length,
    dialogo: rd ? { y: Math.round(rd.top), h: Math.round(rd.height) } : null,
    barra: rb ? { y: Math.round(rb.top), h: Math.round(rb.height) } : null,
    ponto: { x: cx, y: cy },
    pilha: pilha.map((el, i) => i + ". " + nome(el)),
    noTopoNoY5: (() => { const e = document.elementFromPoint(cx, 5); return e ? nome(e) : "null"; })(),
    naBarraNoX20Y5: (() => { const e = document.elementFromPoint(20, 5); return e ? nome(e) : "null"; })(),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A PILHA COMPLETA NO BOTÃO MAXIMIZAR');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '1. fechar', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    const d = document.querySelector("#source-dialog");
    return { open: d?.open, abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(900);
  console.log('  ── A · FECHADO ──');
  await ev(cdp, 'a pilha', PILHA);

  await ev(cdp, '2. abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);
  console.log('\n  ── B · ABERTO ──');
  await ev(cdp, 'a pilha', PILHA);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
