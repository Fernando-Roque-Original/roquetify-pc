/**
 * language: JavaScript (ESM) — a barra DESAPARECE quando o modal abre?
 * file: sondas/a-barra-desaparece.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' DESCARTADO, com medicao
 * ===========================================================================
 *     ❌ o `<dialog>` a cobrir .......... rect `y=50` (abaixo dos 34)
 *     ❌ o `::backdrop` ................. `inset: 34px` · `pointer-events:none` · 4 variantes
 *     ❌ o `inert` ...................... `false`
 *     ❌ o markup ....................... 6/6 fieldset equilibrados
 *     ❌ o `show()` nao-modal ........... estragou o dialogo
 *     ❌ a barra em `popover` ........... `["html"]` outra vez
 *     ❌ o `-webkit-app-region: drag` ... `no-drag` na barra inteira -> `["html"]`
 *
 * ***Com o dialogo aberto, `elementsFromPoint(1851,17)` devolve `["html"]` — *um
 * elemento so'.***
 *
 * ---------------------------------------------------------------------------
 * A HIPOTESE QUE FALTA (e que ninguem testou): *A BARRA NAO ESTA' LA'
 * ---------------------------------------------------------------------------
 * *Todas as sondas assumiram que a barra **existe** e que algo a tapa.*
 * ***Mas se o `<dialog>` modal mudar o `rect` / `display` / `visibility` /
 * `opacity` da barra, entao nao ha nada a tapar — *ela saiu.***
 *
 * O que esta sonda mede, **dos dois lados, no mesmo `x/y`:**
 *   `rect` · `display` · `visibility` · `opacity` · `hidden` · `z-index` ·
 *   `transform` · `offsetParent` · e `elementFromPoint`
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1300 ? t.slice(0, 1300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const BARRA = `(() => {
  const b = document.querySelector("#janela-barra");
  if (!b) return "sem #janela-barra";
  const c = getComputedStyle(b);
  const r = b.getBoundingClientRect();
  const mx = document.querySelector("#janela-maximizar");
  const rm = mx ? mx.getBoundingClientRect() : null;
  return {
    dialogo: document.querySelector("dialog[open]")?.id ?? "*** nenhum ***",
    barra: {
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      display: c.display, visibility: c.visibility, opacity: c.opacity,
      hidden: b.hidden, zIndex: c.zIndex, position: c.position,
      transform: c.transform, offsetParent: b.offsetParent ? (b.offsetParent.id || b.offsetParent.tagName) : null,
      clipPath: c.clipPath, contain: c.contain,
    },
    botao: rm ? { x: Math.round(rm.left), y: Math.round(rm.top), w: Math.round(rm.width), h: Math.round(rm.height) } : null,
    noPontoDoBotao: (() => {
      if (!rm) return null;
      const e = document.elementFromPoint(Math.round(rm.left + rm.width / 2), Math.round(rm.top + rm.height / 2));
      return e ? (e.id ? "#" + e.id : e.tagName.toLowerCase()) : "null";
    })(),
    noPontoDaBarra: (() => {
      const e = document.elementFromPoint(Math.round(r.left + 20), Math.round(r.top + 8));
      return e ? (e.id ? "#" + e.id : e.tagName.toLowerCase()) : "null";
    })(),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A BARRA DESAPARECE QUANDO O MODAL ABRE?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "ok";
  })()`);
  await espera(800);
  console.log('  ── A · SEM diálogo ──');
  const A = await ev(cdp, 'a barra', BARRA);

  await ev(cdp, '1. abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);
  console.log('\n  ── B · COM o diálogo aberto ──');
  const B = await ev(cdp, 'a barra', BARRA);

  console.log('\n  ── A COMPARAÇÃO ──');
  if (A && B && typeof A === 'object' && typeof B === 'object') {
    const campos = ['display', 'visibility', 'opacity', 'hidden', 'zIndex', 'position', 'transform', 'offsetParent', 'clipPath', 'contain'];
    for (const k of campos) {
      const a = A.barra[k], b = B.barra[k];
      const dif = JSON.stringify(a) !== JSON.stringify(b);
      console.log(`     ${k.padEnd(13)} ${String(a).padEnd(20)} -> ${String(b).padEnd(20)} ${dif ? '*** MUDOU ***' : ''}`);
    }
    console.log(`     rect ......... ${JSON.stringify(A.barra.rect)} -> ${JSON.stringify(B.barra.rect)}`);
    console.log(`     noPontoDaBarra  ${A.noPontoDaBarra} -> ${B.noPontoDaBarra}`);
    console.log(`     noPontoDoBotao  ${A.noPontoDoBotao} -> ${B.noPontoDoBotao}`);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
