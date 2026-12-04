/**
 * language: JavaScript (ESM) — a barra COLADA, em cinco posições de scroll
 * file: sondas/a-barra-colada.mjs
 *
 * ===========================================================================
 * O ERRO DE METODO QUE EU COMETI TRES VEZES
 * ===========================================================================
 * *Medi a barra a `scrollTop = 500` e a `400` — *e em **nenhuma** dessas posições
 * ela tinha colado,* *porque o `sticky` só cola quando o elemento chega ao `top`.
 *
 * ***Logo os meus prints mostravam a barra AINDA NO FLUXO, e eu li isso como
 * «o fundo não cobre».*** *O fundo é `rgb(18,18,18)` — *opaco, medido.*
 *
 * O que esta sonda faz: **varre o scroll** e regista, em cada posição:
 *   - o `y` da barra
 *   - se ela já colou (`y === 122`, o `--topo-dos-paineis`)
 *   - o que `elementFromPoint` devolve **no meio dela**
 *
 * *Assim vê-se a transição: *a barra a subir com o fluxo, e depois a parar.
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

async function ev(cdp, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || '').slice(0, 160));
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const n = document.getElementById("category-nav");
  const h = document.querySelector(".topbar");
  const w = document.querySelector(".workspace") || document.scrollingElement;
  if (!n) return "sem barra";
  const rn = n.getBoundingClientRect();
  const rh = h ? h.getBoundingClientRect() : null;
  const meioX = Math.round(rn.left + rn.width / 2);
  const meioY = Math.round(rn.top + rn.height / 2);
  const el = document.elementFromPoint(meioX, meioY);
  return {
    scroll: Math.round(w.scrollTop),
    barraY: Math.round(rn.top),
    barraH: Math.round(rn.height),
    colou: Math.round(rn.top) === 122,
    headerFim: rh ? Math.round(rh.top + rh.height) : null,
    sobrepoeHeader: rh ? (rn.top < rh.top + rh.height) : null,
    naFrente: el ? (el.closest("#category-nav") ? "BARRA" : (el.id || el.className || el.tagName).toString().slice(0, 26)) : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(90));
  console.log(' A BARRA, EM SEIS POSICOES DE SCROLL');
  console.log('='.repeat(90) + '\n');

  await ev(cdp, 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3200);

  for (const alvo of [0, 200, 400, 700, 1000, 1500]) {
    await ev(cdp, `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = ${alvo}; return w.scrollTop; })()`);
    await espera(500);
    const m = await ev(cdp, MEDIR);
    if (typeof m === "string") { console.log(`\n  ${String(alvo).padStart(4)}  ${m}`); continue; }
    const marca = m.sobrepoeHeader ? '*** SOBREPOE O HEADER ***' : 'abaixo do header';
    const colou = m.colou ? '*** COLADA ***' : 'no fluxo';
    console.log(`\n  scroll ${String(m.scroll).padStart(4)}  ·  barra y=${String(m.barraY).padStart(4)} h=${m.barraH}  ·  ${colou}`);
    console.log(`      header termina em ${m.headerFim}  ·  ${marca}`);
    console.log(`      no meio dela está .... ${m.naFrente}`);
  }

  console.log('\n' + '='.repeat(90));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
