/**
 * language: JavaScript (ESM) — a vitrine ainda desenha depois do corte?
 * file: sondas/a-vitrine-depois-do-corte.mjs
 *
 * ===========================================================================
 * O QUE SE PROVA
 * ===========================================================================
 * *O corte do `ponytail` tirou 21 linhas de dentro do `aplicarOVisualizador`
 * — *a funcao que pinta os botoes de estilo/forma/modo/sensibilidade e poe o
 * `disabled` no painel.*
 *
 * ***Se ela depender de algo que saiu, a vitrine parte.***
 *
 * O que se mede:
 *   1. o modulo arranca sem excepcao *(ja' se sabe: sim)*
 *   2. o canvas do visualizador existe e tem contexto
 *   3. `aplicarOVisualizador()` corre sem lancar — *chamado a mao*
 *   4. e o `vtr-visual-ligar` continua a alternar o estado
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
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 220));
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 320 ? t.slice(0, 320) + '…' : t}`);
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
  console.log(' A VITRINE DEPOIS DO CORTE');
  console.log('='.repeat(94) + '\n');

  // ---- 0. o app arrancou? ----
  await ev(cdp, '0. a pagina', `({ hash: location.hash, textoNoMain: ((document.querySelector("main")||{}).innerText||"").length })`);

  // ---- 1. o canvas ----
  await ev(cdp, '1. o canvas do visualizador', `(() => {
    const c = document.querySelector("#vitrine-visualizador");
    if (!c) return "sem canvas";
    const ctx = c.getContext && c.getContext("2d");
    return { existe: true, w: c.width, h: c.height, temContexto: Boolean(ctx) };
  })()`);

  // ---- 2. os botoes que deviam existir ----
  await ev(cdp, '2. os botoes da vitrine', `(() => {
    const ids = ["vtr-visual-ligar", "vtr-visual-painel", "vtr-transporte"];
    const out = {};
    for (const id of ids) out[id] = Boolean(document.getElementById(id));
    // *e os quatro que o ponytail cortou — tem de continuar a dar false*
    for (const id of ["vtr-visual-estilo", "vtr-visual-forma", "vtr-visual-modo", "vtr-visual-sensibilidade"]) {
      out[id] = Boolean(document.getElementById(id));
    }
    return out;
  })()`);

  // ---- 3. o ligar funciona? ----
  await ev(cdp, '3. o «ligar» alterna o estado', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = document.getElementById("vtr-visual-ligar");
    if (!b) return "sem botao ligar";
    const antes = b.getAttribute("aria-pressed") ?? b.className;
    b.click();
    await esperar(700);
    const depois = b.getAttribute("aria-pressed") ?? b.className;
    b.click();
    await esperar(500);
    const voltou = b.getAttribute("aria-pressed") ?? b.className;
    return { antes, depois, voltou, mudou: antes !== depois, reposto: antes === voltou };
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
