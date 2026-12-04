/**
 * language: JavaScript (ESM) — o «+» e o texto: mesma linha de base?
 * file: sondas/o-mais-e-o-texto.mjs
 *
 * ===========================================================================
 * O OPERADOR: «agora so falta alinhar o "+"»
 * ===========================================================================
 * *O print de perto mostra o `+` **mais alto** que a palavra «Escolher».*
 *
 * *O `.file-picker` tem `display: flex; align-items: center`* — *logo as duas
 * **caixas** estao centradas.*
 *
 * ***Mas centrar caixas nao e' alinhar glifos:*** *o `+` tem `font-size: 1.1rem`
 * e `line-height: 1`, e o texto tem `.84rem`; *os dois centram-se, e as linhas
 * de base ficam a alturas diferentes.*
 *
 * O que esta sonda mede, em cada um dos tres filhos:
 *   - o `y`, a altura, e o **centro vertical**
 *   - o `font-size` e o `line-height` computados
 *   - e a **linha de base** (via um `Range` sobre o no de texto)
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O «+» E O TEXTO: mesma linha de base?');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(500);
    document.querySelector("#playlist-import-open")?.click();
    for (let i = 0; i < 20; i++) { await esperar(300); if (document.querySelector("#playlist-import-dialog")?.open) break; }
    // *fechar o tutorial, senao o picker fica fora do ecra*
    document.querySelectorAll("dialog[open] details[open]").forEach((d) => (d.open = false));
    await esperar(600);
    const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    f?.scrollIntoView({ block: "center" });
    await esperar(800);
    return { aberto: Boolean(document.querySelector("#playlist-import-dialog")?.open) };
  })()`);
  await espera(1000);

  await ev(cdp, '1. o picker', `(() => {
    const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem picker";
    const cs = getComputedStyle(f);
    const r = f.getBoundingClientRect();
    return { rect: { y: Math.round(r.top), h: Math.round(r.height), centro: Math.round(r.top + r.height / 2) },
             display: cs.display, alignItems: cs.alignItems, gap: cs.gap, padding: cs.padding };
  })()`);

  await ev(cdp, '2. os tres filhos', `(() => {
    const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem picker";
    const rf = f.getBoundingClientRect();
    const out = [];
    for (const el of f.children) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      // *a LINHA DE BASE do no de texto dentro deste filho*
      let base = null;
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.textContent.trim()) {
          const range = document.createRange(); range.selectNodeContents(n);
          const rr = range.getBoundingClientRect();
          base = { y: Math.round(rr.top), h: Math.round(rr.height), centro: Math.round(rr.top + rr.height / 2) };
          break;
        }
      }
      out.push({
        tag: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : ""),
        texto: (el.textContent || "").trim().slice(0, 18),
        rect: { y: Math.round(r.top), h: Math.round(r.height), centro: Math.round(r.top + r.height / 2) },
        font: cs.fontSize, lineHeight: cs.lineHeight,
        verticalAlign: cs.verticalAlign,
        dentroDoFilho: base,
        centroRelativoAoPai: Math.round(r.top + r.height / 2 - (rf.top + rf.height / 2)),
      });
    }
    return { pickerCentro: Math.round(rf.top + rf.height / 2), filhos: out };
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
