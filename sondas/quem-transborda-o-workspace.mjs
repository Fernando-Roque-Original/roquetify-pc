/**
 * language: JavaScript (ESM) — quem transborda 17 px no `.workspace` de «Recentes»
 * file: sondas/quem-transborda-o-workspace.mjs
 *
 * ===========================================================================
 * O DEFEITO, medido em todas as resoluções
 * ===========================================================================
 *     .workspace ... visível ***360*** · conteúdo ***377***   → ***+17***
 *                    (e o mesmo +17 a 390, 412 e 800 — *constante*)
 *
 * ***Um transbordo CONSTANTE enquanto a janela muda é sempre a mesma coisa:***
 * *um `min-width`, um `padding` que não é contado, ou uma `margin` negativa.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ
 * ---------------------------------------------------------------------------
 *   1. vai para «Recentes» (a rota que transborda)
 *   2. percorre os filhos e diz **qual** tem `scrollWidth > clientWidth`
 *      e **quanto** — *e o `min-width`/`padding`/`margin` computados desse*
 *   3. e procura o primeiro descendente cujo `right` passe o do `.workspace`
 */

async function conectar() {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 60000);
  });
  return { ws, enviar };
}

async function ev(cdp, etiqueta, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000 });
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(20)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(600);

  console.log('='.repeat(96));
  console.log(' QUEM TRANSBORDA O `.workspace` EM «RECENTES»');
  console.log('='.repeat(96) + '\n');

  // *ir para Recentes e fixar a largura em 360*
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  await espera(900);
  await ev(cdp, 'ir para Recentes', `(location.hash = "#/history", "ok")`);
  await espera(3000);

  await ev(cdp, 'o workspace', `(() => {
    const w = document.querySelector(".workspace");
    if (!w) return "sem .workspace";
    const c = getComputedStyle(w);
    return {
      clientW: w.clientWidth, scrollW: w.scrollWidth, excesso: w.scrollWidth - w.clientWidth,
      overflowX: c.overflowX, padding: c.padding, margin: c.margin, width: c.width,
    };
  })()`);

  console.log('\n  ── os filhos do .workspace, um a um ──');
  await ev(cdp, 'filhos', `(() => {
    const w = document.querySelector(".workspace");
    if (!w) return [];
    const nome = (el) => el.id ? "#" + el.id
      : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
    return [...w.querySelectorAll("*")].filter((el) => {
      const c = getComputedStyle(el);
      return el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0
        && c.overflowX !== "auto" && c.overflowX !== "scroll";
    }).slice(0, 8).map((el) => {
      const c = getComputedStyle(el);
      return {
        el: nome(el), visivel: el.clientWidth, conteudo: el.scrollWidth,
        excesso: el.scrollWidth - el.clientWidth,
        minWidth: c.minWidth, width: c.width, padding: c.padding, margin: c.margin,
        display: c.display, overflowX: c.overflowX,
      };
    });
  })()`);

  console.log('\n  ── quem passa o bordo direito do .workspace ──');
  await ev(cdp, 'os que saem', `(() => {
    const w = document.querySelector(".workspace");
    if (!w) return [];
    const rw = w.getBoundingClientRect();
    const nome = (el) => el.id ? "#" + el.id
      : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
    const fora = [];
    for (const el of w.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right > rw.right + 2) {
        const c = getComputedStyle(el);
        fora.push({ el: nome(el), right: Math.round(r.right), bordo: Math.round(rw.right),
                    delta: Math.round(r.right - rw.right), width: c.width, minWidth: c.minWidth,
                    margin: c.margin, transform: c.transform === "none" ? "-" : c.transform.slice(0, 20) });
        if (fora.length >= 6) break;
      }
    }
    return fora;
  })()`);

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});
  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
