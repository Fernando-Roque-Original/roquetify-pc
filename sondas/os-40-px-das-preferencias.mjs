/**
 * language: JavaScript (ESM) — as Preferências: quem da' os 40 px de overflow?
 * file: sondas/os-40-px-das-preferencias.mjs
 *
 * ===========================================================================
 * O ULTIMO DEFEITO DA FAMILIA
 * ===========================================================================
 * ***MEDIDO:*** *o `dialog.source-dialog` tem `scrollWidth 743` e
 * `clientWidth 703`* — ***40 px de overflow horizontal***, com `overflowX: auto`.*
 *
 * ***E `culpados: []`*** *— *nenhum **filho directo** passa do bordo.*
 *
 * *Logo o excesso vem de um **neto** — *e ha' dois candidatos conhecidos:*
 *
 *     L6513  .dialog-actions { margin-inline: -24px; }   <- *cancela o padding 24*
 *     os `<details>` e as listas dentro do `form`
 *
 * O que esta sonda faz: **percorre TODOS os descendentes** do dialogo e devolve os
 * que passam do `clientWidth` dele — *com a cadeia de pais, para se ver de onde
 * vem a margem.*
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1400 ? t.slice(0, 1400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' OS 40 px DAS PREFERENCIAS');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferencias', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(500);
    document.querySelector("#source-settings")?.click();
    await esperar(1800);
    return { aberto: Boolean(document.querySelector("#source-dialog")?.open) };
  })()`);
  await espera(1200);

  await ev(cdp, '1. o dialogo', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    const r = d.getBoundingClientRect();
    return { scrollW: d.scrollWidth, clientW: d.clientWidth, sobra: d.scrollWidth - d.clientWidth,
             rect: { x: Math.round(r.left), w: Math.round(r.width) },
             padding: getComputedStyle(d).padding };
  })()`);

  await ev(cdp, '2. QUEM passa do bordo', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    const rd = d.getBoundingClientRect();
    const limite = rd.left + d.clientWidth;
    const out = [];
    for (const el of d.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0) continue;
      if (r.right <= limite + 1) continue;
      const cs = getComputedStyle(el);
      const cadeia = [];
      let n = el.parentElement;
      for (let i = 0; i < 4 && n && n !== d; i++) {
        const c = getComputedStyle(n);
        cadeia.push((n.className ? "." + String(n.className).split(" ")[0] : n.tagName.toLowerCase()) + " ml=" + c.marginLeft + " mr=" + c.marginRight + " pl=" + c.paddingLeft);
        n = n.parentElement;
      }
      out.push({
        quem: (el.id ? "#" + el.id : "") + (el.className ? "." + String(el.className).split(" ")[0] : el.tagName.toLowerCase()),
        x: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width),
        excedePor: Math.round(r.right - limite),
        ml: cs.marginLeft, mr: cs.marginRight, pw: cs.padding, bbox: cs.boxSizing,
        cadeia,
      });
    }
    return { limite: Math.round(limite), quantos: out.length, primeiros: out.slice(0, 8) };
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
