/**
 * language: JavaScript (ESM) — o equalizador ABERTO: o botao de fechar aparece?
 * file: sondas/o-equalizador-aberto.mjs
 *
 * ===========================================================================
 * A QUEIXA DO OPERADOR, e o que ja' se sabe
 * ===========================================================================
 * > ### ***«aba do equalizador esta sem botao de fechar e esta sendo tbm
 * > ### sobreposto ali pelo header»***
 *
 * *MEDIDO:* *o `#eq-panel` **tem** um elemento com `aria-label="Fechar
 * equalizador"` — *mas estava com `w:0 h:0` quando o medi, porque **fechado**.*
 *
 * ***Logo a pergunta certa nao e' «tem botao?» — e' «o botao APARECE?».***
 *
 * E o outro lado da queixa:
 *
 *     o header ......... { y: 34, h: 72, z-index: 20, position: sticky }
 *     #eq-panel ........ { z-index: 55, position: fixed }
 *
 * *O painel tem `z-index` **maior** que o header (55 > 20).* *Entao nao devia
 * ficar por baixo...* ***a menos que o `y` dele esteja sob o header — *e ai a
 * parte de cima fica coberta mesmo com z-index maior, se o header tiver um
 * contexto de empilhamento proprio.***
 *
 * O que esta sonda mede, com o painel ABERTO:
 *   1. o rect e o `y` do painel contra o `y`/`h` do header
 *   2. se o botao de fechar esta' VISIVEL (rect > 0, `display`, `visibility`)
 *   3. e o que esta' no ponto (x, y) do canto superior do painel — *o
 *      `elementFromPoint` diz quem está ATRAS/NA FRENTE*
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
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
    }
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(94));
  console.log(' O EQUALIZADOR ABERTO');
  console.log('='.repeat(94) + '\n');

  // ---- abrir ----
  await ev(cdp, 'abrir o equalizador', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    const b = [...document.querySelectorAll("button")].find((x) => /equalizador/i.test(x.getAttribute("aria-label") || x.title || ""));
    if (!b) return "*** sem botao para abrir ***";
    b.click();
    await esperar(1500);
    return "clicado: " + (b.getAttribute("aria-label") || b.title || "").slice(0, 40);
  })()`);
  await espera(1500);

  await ev(cdp, '1. o painel ABERTO', `(() => {
    const el = document.querySelector("#eq-panel");
    if (!el) return "sem painel";
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { hidden: el.hidden, rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
             z: cs.zIndex, pos: cs.position, display: cs.display, visibility: cs.visibility };
  })()`);

  await ev(cdp, '2. o header', `(() => {
    const el = document.querySelector(".topbar, header, #topbar");
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return { rect: { y: Math.round(r.top), h: Math.round(r.height) }, z: cs.zIndex, pos: cs.position,
             transform: cs.transform === "none" ? "none" : "*** TEM TRANSFORM ***" };
  })()`);

  await ev(cdp, '3. o botao de fechar do painel', `(() => {
    const el = document.querySelector("#eq-panel");
    if (!el) return "sem painel";
    const b = el.querySelector('[aria-label*="echar" i], .close, button');
    if (!b) return "*** SEM BOTAO ***";
    const r = b.getBoundingClientRect();
    const cs = getComputedStyle(b);
    return { aria: b.getAttribute("aria-label"), rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
             display: cs.display, visibility: cs.visibility, opacity: cs.opacity, dentroDoPainel: r.top < el.getBoundingClientRect().bottom };
  })()`);

  await ev(cdp, '4. quem esta no topo do painel?', `(() => {
    const el = document.querySelector("#eq-panel");
    if (!el) return "sem painel";
    const r = el.getBoundingClientRect();
    const ponto = document.elementFromPoint(Math.round(r.left + r.width / 2), Math.round(r.top + 10));
    const topo = document.elementFromPoint(Math.round(r.left + r.width - 20), Math.round(r.top + 20));
    return { noTopoCentro: ponto ? (ponto.id || ponto.className || ponto.tagName).toString().slice(0, 40) : null,
             noCantoSupDir: topo ? (topo.id || topo.className || topo.tagName).toString().slice(0, 40) : null };
  })()`);

  // ---- a fila e os mais ouvidos ----
  console.log('\n  5. OS OUTROS PAINEIS, ABERTOS');
  await ev(cdp, 'fechar o equalizador', `(() => { [...document.querySelectorAll("button")].find((x) => /Fechar equalizador/i.test(x.getAttribute("aria-label") || ""))?.click(); return "ok"; })()`);
  await espera(600);
  await ev(cdp, 'abrir a fila', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = document.querySelector("#queue-toggle") || [...document.querySelectorAll("button")].find((x) => /fila/i.test(x.getAttribute("aria-label") || ""));
    if (!b) return "sem botao";
    b.click(); await esperar(1200);
    const p = document.querySelector("#queue-panel");
    const r = p ? p.getBoundingClientRect() : null;
    const f = p ? p.querySelector('[aria-label*="echar" i]') : null;
    const fr = f ? f.getBoundingClientRect() : null;
    return { rect: r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null,
             temFechar: Boolean(f), fecharVisivel: fr ? (fr.width > 0 && fr.height > 0) : false };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
