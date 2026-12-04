/**
 * language: JavaScript (ESM) — a barra de filtros em CINCO larguras de janela
 * file: sondas/a-barra-em-cinco-larguras.mjs
 *
 * ===========================================================================
 * O QUE EU NAO SEI, e o que esta sonda resolve
 * ===========================================================================
 * *A 2a imagem do operador tem **1600 px** e a barra a comecar em `x≈50`;* *a
 * minha janela tem **1920 px** e a barra a comecar em `x=336`.*
 *
 * ***Nao e' o mesmo estado — e eu nao sei qual e' o dele.***
 *
 * *Em vez de perguntar e esperar, meco a barra em **cinco larguras** (a janela
 * do Electron aceita ser redimensionada pelo CDP).* *Se o defeito for de
 * **media query**, aparece em alguma delas:
 *
 *     1920 · 1600 · 1366 · 1180 · 1024
 *
 * O que se mede, em cada uma, **com a pagina rolada** (que e' quando o `sticky`
 * esta' a fazer o seu trabalho):
 *   - o rect da barra e o rect da coluna do conteudo (`main` / `.route-view`)
 *   - ***a barra sai da coluna?*** (e' o defeito da imagem)
 *   - `elementFromPoint` no meio dela — *a barra esta' na frente?*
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

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function ev(cdp, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || '').slice(0, 200));
  return r.result?.value;
}

const MEDIR = `(() => {
  const n = document.getElementById("category-nav");
  const view = document.querySelector(".route-view:not([hidden])");
  const w = document.querySelector(".workspace") || document.scrollingElement;
  if (!n) return "sem barra";
  const rn = n.getBoundingClientRect();
  const rv = view ? view.getBoundingClientRect() : null;
  const cs = getComputedStyle(n);
  const el = document.elementFromPoint(Math.round(rn.left + rn.width / 2), Math.round(rn.top + rn.height / 2));
  return {
    janela: { w: innerWidth, h: innerHeight },
    scrollTop: Math.round(w.scrollTop),
    barra: { x: Math.round(rn.left), y: Math.round(rn.top), w: Math.round(rn.width), h: Math.round(rn.height), z: cs.zIndex },
    coluna: rv ? { x: Math.round(rv.left), w: Math.round(rv.width) } : null,
    saiDaColuna: rv ? (rn.left < rv.left - 2 || rn.right > rv.right + 2) : null,
    naFrente: el ? (el.closest("#category-nav") ? "BARRA" : (el.id || el.className || el.tagName).toString().slice(0, 30)) : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' A BARRA DE FILTROS EM CINCO LARGURAS');
  console.log('='.repeat(94));

  await ev(cdp, 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3200);

  for (const largura of [1920, 1600, 1366, 1180, 1024]) {
    await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: largura, height: 1032, deviceScaleFactor: 1, mobile: false });
    await espera(900);
    await ev(cdp, '(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 500; return w.scrollTop; })()');
    await espera(700);
    const m = await ev(cdp, MEDIR);
    if (typeof m === "string") { console.log(`\n  ${largura}px  →  ${m}`); continue; }
    const marca = m.saiDaColuna ? '*** SAI DA COLUNA ***' : 'dentro da coluna';
    console.log(`\n  ── ${largura}px ──`);
    console.log(`      a barra ..... x=${m.barra.x} .. ${m.barra.x + m.barra.w} · y=${m.barra.y} · z=${m.barra.z}`);
    console.log(`      a coluna .... x=${m.coluna.x} .. ${m.coluna.x + m.coluna.w}`);
    console.log(`      *** ${marca} ***`);
    console.log(`      na frente ... ${m.naFrente}`);
  }

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});
  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
