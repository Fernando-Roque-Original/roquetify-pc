/**
 * language: JavaScript (ESM) — o fundo cobre, E a scrollbar sumiu?
 * file: sondas/o-fundo-e-a-scrollbar.mjs
 *
 * ===========================================================================
 * DUAS COISAS QUE TEM DE SER VERDADE AO MESMO TEMPO
 * ===========================================================================
 * *A 2.a tentativa resolveu o fundo e **criou** uma scrollbar.* *A 4.a tem de
 * provar as duas:*
 *
 *   1. o `::before` cobre a COLUNA (e nao so' os chips) — *o hero deixa de se ver*
 *   2. ***e o `#category-nav` NAO tem overflow a mais*** —
 *      *`scrollWidth <= clientWidth`* e *`scrollHeight <= clientHeight`*
 *
 * > ### ***Se `scrollWidth > clientWidth`, ha' scroll horizontal — *e e' o defeito que o operador recusou.***
 *
 * *E mede-se no elemento, nao a olho.*
 */

import fs from 'node:fs';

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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 400 ? t.slice(0, 400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const n = document.getElementById("category-nav");
  const view = document.querySelector(".route-view:not([hidden])");
  const w = document.querySelector(".workspace") || document.scrollingElement;
  if (!n) return "sem barra";
  const rn = n.getBoundingClientRect();
  const rv = view ? view.getBoundingClientRect() : null;
  const cs = getComputedStyle(n);
  const antes = getComputedStyle(n, "::before");
  return {
    scrollTop: Math.round(w.scrollTop),
    barra: { x: Math.round(rn.left), y: Math.round(rn.top), w: Math.round(rn.width), h: Math.round(rn.height) },
    coluna: rv ? { x: Math.round(rv.left), w: Math.round(rv.width) } : null,
    scroll: {
      scrollWidth: n.scrollWidth, clientWidth: n.clientWidth,
      scrollHeight: n.scrollHeight, clientHeight: n.clientHeight,
      overflowX: cs.overflowX,
      temOverflowH: n.scrollWidth > n.clientWidth + 1,
    },
    fundo: { content: antes.content, position: antes.position, inset: antes.inset, bg: antes.backgroundColor, z: antes.zIndex },
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' O FUNDO COBRE? E A SCROLLBAR SUMIU?');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3400);
  await ev(cdp, 'rolar 500', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 500; return w.scrollTop; })()`);
  await espera(800);
  await ev(cdp, '1. com a barra colada', MEDIR);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\fundo-e-scrollbar.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
