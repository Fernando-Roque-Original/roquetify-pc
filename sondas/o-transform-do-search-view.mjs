/**
 * language: JavaScript (ESM) — o `transform` REAL do search-view, e o que ele parte
 * file: sondas/o-transform-do-search-view.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e porque nao se responde por leitura
 * ===========================================================================
 * *MEDIDO:* *o `#category-nav` tem `position: sticky; top: 80px`, e sobe a arvore*
 * *encontrando DOIS problemas:*
 *
 *     transform em «search-view» (nivel 1)
 *     overflow-y: auto em «workspace» (nivel 3)
 *
 * ***A primeira e' a que faz a barra atravessar o titulo.*** *Um ancestral com
 * `transform` cria um **contentor de bloco** — e o `sticky` de dentro cola a
 * **ele**, nao a' janela, *e o `80px` passa a contar da origem dele.*
 *
 * *O CSS tem `@keyframes view-entra { from { transform: translateY(8px) } }` com
 * `animation-fill-mode: both`.* *Logo ha' duas hipoteses:*
 *
 *   A) o `transform` fica **para sempre** (o `both` deixou o `from` aplicado)
 *      -> *a barra esta' sempre errada*
 *   B) o `transform` so' existe nos **200 ms** da animacao
 *      -> *o deslocamento seria momentaneo*
 *
 * ***So' a medicao distingue.*** *Esta sonda le^ o `transform` computado, e
 * depois le^ outra vez um segundo depois — *se mudou, era a animacao.*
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
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(32)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(32)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(32)} ${t && t.length > 480 ? t.slice(0, 480) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ESTADO = `(() => {
  const v = document.getElementById("search-view");
  const n = document.getElementById("category-nav");
  if (!v) return "sem search-view";
  const csv = getComputedStyle(v);
  const rv = v.getBoundingClientRect();
  const cn = n ? getComputedStyle(n) : null;
  const rn = n ? n.getBoundingClientRect() : null;
  const header = document.querySelector(".topbar");
  const rh = header ? header.getBoundingClientRect() : null;
  return {
    view: {
      transform: csv.transform,
      animation: csv.animationName + " " + csv.animationDuration + " " + csv.animationFillMode,
      rect: { x: Math.round(rv.left), y: Math.round(rv.top), w: Math.round(rv.width), h: Math.round(rv.height) },
      classes: v.className,
    },
    nav: n ? {
      top: cn.top, z: cn.zIndex,
      rect: { x: Math.round(rn.left), y: Math.round(rn.top), w: Math.round(rn.width), h: Math.round(rn.height) },
    } : null,
    header: rh ? { y: Math.round(rh.top), h: Math.round(rh.height) } : null,
    navSobOHeader: (rh && rn) ? (rn.top < rh.top + rh.height) : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' O TRANSFORM DO search-view — sempre, ou so nos 200 ms?');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/djonga"; "ok"');
  console.log('  (logo depois de entrar)');
  await espera(300);
  await ev(cdp, '  A. aos 300 ms', ESTADO);

  console.log('  (1,5 s depois — a animacao de 200 ms ja terminou)');
  await espera(1500);
  const b = await ev(cdp, '  B. aos 1,8 s', ESTADO);
  void b;

  // ---- rolar e ver se a barra atravessa ----
  console.log('\n  ── agora ROLAR 400 px e medir outra vez ──');
  await ev(cdp, 'rolar o main', `(() => {
    const w = document.querySelector(".workspace") || document.scrollingElement;
    w.scrollTop = 400;
    return { scrollTop: w.scrollTop, quemRola: w.className || "scrollingElement" };
  })()`);
  await espera(700);
  await ev(cdp, '  C. depois de rolar', ESTADO);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
