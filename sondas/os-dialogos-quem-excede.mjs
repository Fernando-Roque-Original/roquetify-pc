/**
 * language: JavaScript (ESM) — os dois dialogos, um de cada vez, e quem excede
 * file: sondas/os-dialogos-quem-excede.mjs
 *
 * ===========================================================================
 * O ERRO DA SONDA ANTERIOR
 * ===========================================================================
 * *`document.querySelector(".file-picker")` devolveu o **do backup**, que esta'
 * escondido nas Preferencias* (`w:0`). *Logo medi o dialogo errado.*
 *
 * ***Esta sonda abre UM dialogo de cada vez, e so' mede o que esta' dentro dele.***
 *
 * *E mede o que interessa nos dois defeitos que o operador viu:*
 *
 *   **Preferencias** ... uma ***scrollbar horizontal*** no fundo do dialogo
 *   **Importar** ....... o ***«Escolher arquivo…»*** a sair da caixa
 *
 * Para cada um:
 *   1. todos os contentores com `overflow` cujo `scrollWidth > clientWidth`
 *   2. e, de cada um deles, **quem** e' o filho que excede (o `right` maior)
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 160)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v, null, 0);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1200 ? t.slice(0, 1200) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *O diagnóstico de um diálogo aberto: quem excede a largura.* */
const DIAG = `(() => {
  const d = document.querySelector("dialog[open]");
  if (!d) return "sem dialogo aberto";
  const rd = d.getBoundingClientRect();
  const out = { dialogo: d.id, rect: { x: Math.round(rd.left), w: Math.round(rd.width) }, conteineres: [] };
  const todos = [d, ...d.querySelectorAll("*")];
  for (const el of todos) {
    const cs = getComputedStyle(el);
    const temOverflow = ["auto", "scroll", "hidden"].includes(cs.overflowX) || ["auto", "scroll"].includes(cs.overflowY);
    const sobra = el.scrollWidth - el.clientWidth;
    if (!temOverflow || sobra <= 1) continue;
    // *quem, dentro dele, passa do bordo direito?*
    const rEl = el.getBoundingClientRect();
    const culpados = [...el.children].map((f) => {
      const r = f.getBoundingClientRect();
      const c = getComputedStyle(f);
      return { tag: f.tagName.toLowerCase() + (typeof f.className === "string" && f.className ? "." + f.className.split(" ")[0] : ""),
               x: Math.round(r.left), w: Math.round(r.width), right: Math.round(r.right),
               ml: c.marginLeft, mr: c.marginRight, pl: c.paddingLeft, pr: c.paddingRight, bs: c.boxSizing,
               excede: Math.round(r.right) > Math.round(rEl.right) + 1 };
    }).filter((f) => f.excede);
    out.conteineres.push({
      quem: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
      scrollW: el.scrollWidth, clientW: el.clientWidth, sobra,
      overflowX: cs.overflowX,
      culpados,
    });
  }
  return out;
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' OS DIALOGOS: quem excede a largura?');
  console.log('='.repeat(94) + '\n');

  // ======================= 1. AS PREFERENCIAS =======================
  console.log('  ═══ PREFERÊNCIAS ═══');
  await ev(cdp, 'abrir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(400);
    document.querySelector("#source-settings")?.click();
    await esperar(1600);
    return "ok";
  })()`);
  await espera(1200);
  await ev(cdp, '  diagnostico', DIAG);

  // ======================= 2. O IMPORTAR =======================
  console.log('\n  ═══ IMPORTAR ═══');
  await ev(cdp, 'abrir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(400);
    const b = [...document.querySelectorAll("button")].find((x) => /importar/i.test(x.textContent || ""));
    if (!b) return "sem botao";
    b.click(); await esperar(1600);
    return "ok";
  })()`);
  await espera(1200);
  await ev(cdp, '  diagnostico', DIAG);

  // *e o file-picker VISIVEL*
  await ev(cdp, '  o file-picker visivel', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const f = [...d.querySelectorAll(".file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "nenhum file-picker visivel";
    const r = f.getBoundingClientRect();
    const cs = getComputedStyle(f);
    const filhos = [...f.children].map((el) => {
      const rr = el.getBoundingClientRect();
      const c = getComputedStyle(el);
      return { tag: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : ""),
               x: Math.round(rr.left), w: Math.round(rr.width), right: Math.round(rr.right),
               flex: c.flex, ws: c.whiteSpace, maxW: c.maxWidth,
               excede: Math.round(rr.right) > Math.round(r.right) + 1 };
    });
    return { texto: (f.textContent || "").trim().slice(0, 40),
             picker: { x: Math.round(r.left), w: Math.round(r.width), right: Math.round(r.right) },
             css: { display: cs.display, bs: cs.boxSizing, padding: cs.padding, width: cs.width, margin: cs.margin },
             filhos };
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
