/**
 * language: JavaScript (ESM) — quem apanha o clique no botão MAXIMIZAR
 * file: sondas/quem-apanha-o-maximizar.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * ***«se o app tiver minimizado com a aba Preferências aberta voce nao consegue
 * maximizar; tem de fechar a aba Preferências».***
 *
 * ---------------------------------------------------------------------------
 * A HIPOTESE (B): O `::backdrop` DO MODAL COBRE A BARRA DA JANELA
 * ---------------------------------------------------------------------------
 * *Um `<dialog>` aberto com `showModal()` entra na **top layer** do CSS — *que
 * fica **acima de todo** o conteúdo, inclusive da `#janela-barra` (a barra
 * desenhada pelo proprio app, a `z-index: 200`).*
 *
 * ***Logo o clique no botao de maximizar cai no `dialog` / no `::backdrop`*** *—
 * *e o botao nunca recebe o evento.*
 *
 * O que esta sonda mede, **com o dialogo ABERTO:**
 *   1. o rect e o `z-index` da `#janela-barra` e dos seus botoes
 *   2. `elementFromPoint` **no centro de cada botao** (minimizar · maximizar · fechar)
 *      -> *se devolver o `dialog` ou `body`, o botao esta' tapado*
 *   3. e repete **com o dialogo fechado** — *o controlo*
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1300 ? t.slice(0, 1300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Os botões da barra da janela e o que está no centro de cada um.* */
const BOTOES = `(() => {
  const barra = document.querySelector("#janela-barra");
  if (!barra) return "sem #janela-barra";
  const cs = getComputedStyle(barra);
  const rb = barra.getBoundingClientRect();
  const botoes = [...barra.querySelectorAll("button")].map((b) => {
    const r = b.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const quem = document.elementFromPoint(cx, cy);
    const nome = quem ? (quem.id ? "#" + quem.id : (typeof quem.className === "string" && quem.className ? "." + quem.className.split(" ")[0] : quem.tagName.toLowerCase())) : null;
    return {
      botao: b.id || b.getAttribute("aria-label") || b.title || "(sem nome)",
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      noCentro: nome,
      tapado: Boolean(quem && !(quem === b || b.contains(quem))),
    };
  });
  return {
    barra: { x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height), z: cs.zIndex, position: cs.position },
    dialogoAberto: document.querySelectorAll("dialog[open]").length,
    botoes,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' QUEM APANHA O CLIQUE NO MAXIMIZAR');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => { document.querySelectorAll("dialog[open]").forEach((x) => x.close()); return "ok"; })()`);
  await espera(700);

  console.log('  ── CONTROLO: com o diálogo FECHADO ──');
  await ev(cdp, 'os botões', BOTOES);

  console.log('\n  ── com as Preferências ABERTAS ──');
  await ev(cdp, 'abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2000);
  await ev(cdp, 'os botões', BOTOES);

  console.log('\n  ── ... e a top layer ──');
  await ev(cdp, 'a top layer', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    const cs = getComputedStyle(d);
    const dlg = [...document.querySelectorAll("dialog")].map((x) => ({
      id: x.id, open: x.open, modal: x.matches(":modal"),
    }));
    return {
      dialogo: { open: d.open, modal: d.matches(":modal"), z: cs.zIndex, position: cs.position },
      todosOsDialogos: dlg,
      barraExiste: Boolean(document.querySelector("#janela-barra")),
      barraZ: document.querySelector("#janela-barra") ? getComputedStyle(document.querySelector("#janela-barra")).zIndex : null,
    };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
