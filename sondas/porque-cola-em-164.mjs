/**
 * language: JavaScript (ESM) — porque a barra cola em 164 e nao em 122
 * file: sondas/porque-cola-em-164.mjs
 *
 * ===========================================================================
 * O NUMERO QUE NAO FECHA
 * ===========================================================================
 * *MEDIDO, numa varredura de seis posicoes de scroll:*
 *
 *     a barra cola e **para em y = 164**  — *preso ali, nao sobe mais*
 *     o `top` do CSS e' ***122***
 *     o scroll maximo e' ***1042***  — *nao ha mais pagina*
 *
 * ***42 px de diferenca.*** *E o `sticky` so' cola ate' onde o **ancestral que
 * rola** tem espaco.*
 *
 * *Logo: *ou o ancestral termina 42 px cedo, ou ha' um segundo contentor a
 * limita-lo.*
 *
 * O que esta sonda sobe a arvore da barra e mostra, por ancestral:
 *   - `overflow-y`, altura, se ele e' o que rola
 *   - a distancia entre o fundo dele e o fundo da barra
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 760 ? t.slice(0, 760) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' PORQUE A BARRA COLA EM 164 E NAO EM 122');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3200);
  await ev(cdp, 'rolar ao maximo', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 99999; return w.scrollTop; })()`);
  await espera(800);

  await ev(cdp, '1. a arvore da barra', `(() => {
    const n = document.getElementById("category-nav");
    if (!n) return "sem barra";
    const rn = n.getBoundingClientRect();
    const out = [];
    let el = n.parentElement;
    let nivel = 1;
    while (el && nivel <= 8) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      out.push({
        nivel,
        quem: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
        rect: { y: Math.round(r.top), h: Math.round(r.height), fundo: Math.round(r.bottom) },
        overflowY: cs.overflowY,
        rola: el.scrollHeight > el.clientHeight + 1,
        scrollTop: el.scrollTop, scrollH: el.scrollHeight, clientH: el.clientHeight,
        /* *a distancia entre o fundo DELE e o fundo da barra* */
        folgaAbaixo: Math.round(r.bottom - (rn.top + rn.height)),
      });
      el = el.parentElement;
      nivel++;
    }
    return { barra: { y: Math.round(rn.top), h: Math.round(rn.height) }, ancestrais: out };
  })()`);

  await ev(cdp, '2. quem rola, de facto', `(() => {
    const candidatos = [...document.querySelectorAll("*")].filter((el) => {
      const cs = getComputedStyle(el);
      if (cs.overflowY !== "auto" && cs.overflowY !== "scroll") return false;
      return el.scrollHeight > el.clientHeight + 1;
    });
    return candidatos.map((el) => ({
      quem: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
      scrollTop: el.scrollTop, scrollH: el.scrollHeight, clientH: el.clientHeight,
      sobra: el.scrollHeight - el.clientHeight,
    }));
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
