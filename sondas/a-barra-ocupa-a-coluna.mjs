/**
 * language: JavaScript (ESM) — a barra ocupa a coluna TODA, sem scroll?
 * file: sondas/a-barra-ocupa-a-coluna.mjs
 *
 * ===========================================================================
 * AS DUAS METADES, e as duas tem de ser verdade
 * ===========================================================================
 * *O operador:* ***«colou no header mas deixou espacado na esquerda e na direita».***
 *
 * ***A 2a metade e' o que interessa agora:*** *a barra tem de ir de bordo a bordo,
 * como o header — *mas **sem** voltar a criar scroll horizontal* (o defeito que ele
 * ja' recusou uma vez).
 *
 * O que se mede:
 *   1. o `x` do header, da barra, e do `.route-view`
 *   2. se a barra **alinha** com o header (`x` igual, e a mesma largura)
 *   3. ***e o `scrollWidth` vs `clientWidth` do `.workspace`*** —
 *      *se houver overflow, a cura falhou*
 *   4. `scrollWidth` vs `clientWidth` da propria barra tambem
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 560 ? t.slice(0, 560) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' A BARRA OCUPA A COLUNA — e sem scroll?');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3400);
  await ev(cdp, 'rolar 600', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 600; return w.scrollTop; })()`);
  await espera(900);

  await ev(cdp, '1. os tres, alinhados?', `(() => {
    const h = document.querySelector(".topbar");
    const n = document.getElementById("category-nav");
    const v = document.querySelector(".route-view:not([hidden])");
    if (!h || !n) return "sem header ou barra";
    const rh = h.getBoundingClientRect(), rn = n.getBoundingClientRect();
    const rv = v ? v.getBoundingClientRect() : null;
    const cs = getComputedStyle(n);
    return {
      header: { x: Math.round(rh.left), w: Math.round(rh.width) },
      barra: { x: Math.round(rn.left), w: Math.round(rn.width), y: Math.round(rn.top) },
      coluna: rv ? { x: Math.round(rv.left), w: Math.round(rv.width) } : null,
      margem: cs.marginLeft + " / " + cs.marginRight,
      padding: cs.paddingLeft + " / " + cs.paddingRight,
      alinhaComHeader: Math.abs(rn.left - rh.left) <= 1 && Math.abs(rn.width - rh.width) <= 2,
    };
  })()`);

  await ev(cdp, '2. ha scroll horizontal?', `(() => {
    const w = document.querySelector(".workspace") || document.scrollingElement;
    const n = document.getElementById("category-nav");
    return {
      workspace: { scrollW: w.scrollWidth, clientW: w.clientWidth, overflow: w.scrollWidth > w.clientWidth + 1 },
      barra: { scrollW: n.scrollWidth, clientW: n.clientWidth, overflowX: getComputedStyle(n).overflowX, overflow: n.scrollWidth > n.clientWidth + 1 },
      doc: { scrollW: document.documentElement.scrollWidth, clientW: document.documentElement.clientWidth },
    };
  })()`);

  await ev(cdp, '3. onde comeca o chip «Tudo»?', `(() => {
    const b = document.querySelector(".category-chip");
    const h = document.querySelector(".topbar");
    if (!b) return "sem chip";
    const rb = b.getBoundingClientRect();
    const rv = document.querySelector(".route-view:not([hidden])").getBoundingClientRect();
    return { chip: { x: Math.round(rb.left) }, coluna: Math.round(rv.left), recuo: Math.round(rb.left - rv.left) };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const fs = await import('node:fs');
    const caminho = process.env.TEMP + '\\barra-ocupa-coluna.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
