/**
 * language: JavaScript (ESM) — no estado do print do operador, o que se ve^?
 * file: sondas/no-estado-do-print.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR, decifrado
 * ===========================================================================
 * *A 2a imagem: **1600 x 306**. O header em cima, e a barra «Tudo · Musicas ·
 * Artistas…» a colar — *e por baixo dela, os cartoes «VALETE» e «KRESTO»
 * aparecem **cortados por uma faixa clara**.*
 *
 * *Eu medi em cinco larguras e a barra sai sempre certa (`dentro da coluna`,
 * `na frente: BARRA`).* ***Logo ou o print e' de antes da cura, ou ha' um estado
 * que eu nao reproduzi.***
 *
 * *E ha' um estado que eu **nunca** testei:* ***com um MODAL ou um PAINEL aberto***
 * *— *o `#queue-panel`, o `#eq-panel` ou um `<dialog>`.* *Nesses casos o
 * `body` ganha `overflow: hidden`, o `workspace` perde o scroll — *e o `sticky`
 * faz outra coisa.*
 *
 * O que esta sonda faz:
 *   1. o estado normal, rolado — *o print do topo (baseline)*
 *   2. **com a fila aberta**, rolado — *o mesmo print*
 *   3. **com as Preferencias abertas**, rolado — *o mesmo print*
 *   *e compara a posicao da barra nos tres.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 340 ? t.slice(0, 340) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const n = document.getElementById("category-nav");
  const w = document.querySelector(".workspace") || document.scrollingElement;
  const view = document.querySelector(".route-view:not([hidden])");
  if (!n) return "sem barra";
  const rn = n.getBoundingClientRect();
  const rv = view ? view.getBoundingClientRect() : null;
  return {
    scrollTop: Math.round(w.scrollTop),
    rolador: w.className || w.tagName,
    barra: { x: Math.round(rn.left), y: Math.round(rn.top), w: Math.round(rn.width) },
    coluna: rv ? { x: Math.round(rv.left), w: Math.round(rv.width) } : null,
    bodyOverflow: getComputedStyle(document.body).overflow,
    dialogoAberto: document.querySelectorAll("dialog[open]").length,
    painelFila: !document.getElementById("queue-panel")?.hidden,
  };
})()`;

async function foto(cdp, nome) {
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (!shot?.data) return null;
  const caminho = `${process.env.TEMP}\\${nome}.png`;
  fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
  return caminho;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' O ESTADO DO PRINT — com e sem paineis abertos');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3400);

  // ---- 1. o estado normal ----
  await ev(cdp, 'rolar 500', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 500; return w.scrollTop; })()`);
  await espera(800);
  await ev(cdp, '1. normal', MEDIR);
  console.log('  print: ' + await foto(cdp, 'estado-1-normal'));

  // ---- 2. com a fila aberta ----
  await ev(cdp, 'abrir a fila', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const b = document.querySelector("#queue-toggle") || [...document.querySelectorAll("button")].find((x) => /fila/i.test(x.getAttribute("aria-label") || ""));
    if (!b) return "sem botao";
    b.click(); await esperar(1000); return "ok";
  })()`);
  await espera(900);
  await ev(cdp, 'rolar 500', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 500; return w.scrollTop; })()`);
  await espera(800);
  await ev(cdp, '2. com a fila', MEDIR);
  console.log('  print: ' + await foto(cdp, 'estado-2-fila'));

  // ---- 3. com as Preferencias ----
  await ev(cdp, 'fechar fila, abrir Preferencias', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    [...document.querySelectorAll("button")].find((x) => /Fechar fila/i.test(x.getAttribute("aria-label") || ""))?.click();
    await esperar(500);
    document.querySelector("#source-settings")?.click();
    await esperar(1200);
    return "ok";
  })()`);
  await espera(900);
  await ev(cdp, '3. com as Preferencias', MEDIR);
  console.log('  print: ' + await foto(cdp, 'estado-3-preferencias'));

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
