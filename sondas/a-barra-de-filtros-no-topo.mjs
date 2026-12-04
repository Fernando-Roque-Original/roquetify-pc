/**
 * language: JavaScript (ESM) — a barra de filtros NO TOPO da busca, com print
 * file: sondas/a-barra-de-filtros-no-topo.mjs
 *
 * ===========================================================================
 * O MEU ERRO, escrito para nao se repetir
 * ===========================================================================
 * *A sonda anterior media o `#category-nav` **depois de rolar 400 px** — e nesse
 * instante o `sticky` ja' tinha saido do sitio, logo dizia «correcto».*
 *
 * ***O defeito esta' no TOPO da pagina, com `scrollTop = 0`.*** *E' o estado em
 * que o operador tirou o print.*
 *
 * O que esta versao mede, na ordem:
 *   1. **com `scrollTop = 0`** — onde esta' a barra, e ela sobrepoe o header?
 *   2. rola 60 px — *a barra ja' colou? onde?*
 *   3. rola 400 px — *continua abaixo do header?*
 *   4. e **tira um print** do topo, para eu ver o que o operador ve.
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
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(28)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(28)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 230)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(28)} ${t && t.length > 380 ? t.slice(0, 380) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const n = document.getElementById("category-nav");
  const h = document.querySelector(".topbar");
  const w = document.querySelector(".workspace") || document.scrollingElement;
  if (!n) return "sem category-nav";
  const rn = n.getBoundingClientRect();
  const rh = h ? h.getBoundingClientRect() : null;
  const cn = getComputedStyle(n);
  return {
    scrollTop: Math.round(w.scrollTop),
    nav: { y: Math.round(rn.top), h: Math.round(rn.height), top: cn.top, pos: cn.position },
    header: rh ? { y: Math.round(rh.top), h: Math.round(rh.height), fim: Math.round(rh.top + rh.height) } : null,
    sobrepoe: rh ? (rn.top < rh.top + rh.height) : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' A BARRA DE FILTROS — no TOPO, e ao rolar');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/djonga"; "ok"');
  await espera(3200);

  // *1. NO TOPO — o estado do print*
  await ev(cdp, 'scrollTop = 0', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 0; return w.scrollTop; })()`);
  await espera(800);
  await ev(cdp, '1. NO TOPO', MEDIR);

  // *2. print do topo, para eu ver o que ele ve*
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\barra-de-filtros-topo.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log(`  print: ${caminho}`);
  }

  // *3. rola 60 px*
  await ev(cdp, 'rolar 60', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 60; return w.scrollTop; })()`);
  await espera(600);
  await ev(cdp, '2. aos 60 px', MEDIR);

  // *4. rola 400 px*
  await ev(cdp, 'rolar 400', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 400; return w.scrollTop; })()`);
  await espera(600);
  await ev(cdp, '3. aos 400 px', MEDIR);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
