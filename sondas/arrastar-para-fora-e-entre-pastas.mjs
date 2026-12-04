/**
 * language: JavaScript (ESM) — arrastar para FORA e entre pastas
 * file: sondas/arrastar-para-fora-e-entre-pastas.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR PEDIU
 * ===========================================================================
 * » **«adicionar mecanica tanto de arrastar pra fora ou pra dentro de outra
 * pasta»**.
 *
 * *Hoje existe:*
 *   *arrastar uma playlist sobre a metade de baixo de uma **pasta** -> entra*
 *   *arrastar uma playlist sobre a metade de baixo de outra **playlist** -> junta*
 *   *o `->` do balao -> move*
 *   *o `x` do balao -> tira*
 *
 * ***Falta:*** *arrastar uma playlist **do balao** para **fora** da pasta — *para
 * a raiz, ou para outra pasta.*
 *
 * *Esta sonda mede o que existe hoje e o que falta, para eu saber o ponto de
 * partida:*
 *   1. existe um alvo de «raiz» na sidebar? *(`data-drop-raiz`)*
 *   2. a lista `.sidebar-favorites` aceita um `drop` de uma playlist que está
 *      dentro de uma pasta?
 *   3. os itens do **balao** sao arrastaveis?
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 180 ? t.slice(0, 180) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' ARRASTAR PARA FORA E ENTRE PASTAS — o ponto de partida');
  console.log('='.repeat(88) + '\n');

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  // *preparar: uma pasta com as duas playlists*
  await ev(cdp, 'juntar as duas numa pasta', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2 playlists soltas (ha " + els.length + ")";
    const alvo = els[1];
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + els[0].dataset.id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    alvo.dispatchEvent(new DragEvent("drop", opts));
    return "ok";
  })()`);
  await espera(900);

  console.log('  1. O QUE EXISTE HOJE');
  await ev(cdp, 'a lista tem data-drop-raiz?',
    `document.querySelector(".sidebar-favorites")?.getAttribute("data-drop-raiz") === "true"`);
  await ev(cdp, 'a lista tem listener de drop?', `(() => {
    // *nao ha como ler listeners de fora — *entro no balao e olho os itens*
    return "nao medivel assim";
  })()`);

  // *abrir o balao*
  await ev(cdp, 'abrir o balao', `(() => {
    const p = document.querySelector(".sidebar-pasta");
    if (!p) return "sem pasta";
    p.click();
    return "cliquei";
  })()`);
  await espera(700);

  await ev(cdp, 'os itens do balao sao arrastaveis?',
    `[...document.querySelectorAll(".balao-da-pasta-item")].map((a) => a.getAttribute("draggable"))`);
  await ev(cdp, 'quantos itens no balao',
    `document.querySelectorAll(".balao-da-pasta-item").length`);

  // *2. tentar arrastar um item do balao para a lista (o que falta)*
  const tentou = await ev(cdp, 'arrastar do balao para a lista', `(() => {
    const item = document.querySelector(".balao-da-pasta-item");
    if (!item) return "sem item";
    const href = item.getAttribute("href") || "";
    const id = decodeURIComponent(href.split("/").pop() || "");
    const caixa = document.querySelector(".sidebar-favorites");
    const r = caixa.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 40), clientY: Math.round(r.top + 20), dataTransfer: dt };
    // *disparo o dragover e o drop na LISTA*
    caixa.dispatchEvent(new DragEvent("dragover", opts));
    caixa.dispatchEvent(new DragEvent("drop", opts));
    return { id, disparou: "sim" };
  })()`);
  void tentou;
  await espera(900);

  await ev(cdp, 'a pasta depois de tentar', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    return (d.pastas || []).map((p) => ({ nome: p.nome, dentro: p.playlists_internas.length }));
  })()`);
  await ev(cdp, 'a sidebar', `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.tipo + ":" + ((e.querySelector("strong") || {}).textContent || ""))`);

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-9-ARRASTAR-FORA.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // *limpar*
  await ev(cdp, 'limpar (pelos ids)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = (d.pastas || []).map((p) => p.id);
    const pl = (d.pastas || []).flatMap((p) => p.playlists_internas || []);
    d.pastas = [];
    const ordem = [];
    for (const i of (d.ordem || [])) {
      if (ids.includes(i.id)) { for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x }); continue; }
      ordem.push(i);
    }
    for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: "playlist", id: x });
    d.ordem = ordem;
    localStorage.setItem("roquetify:pastas", JSON.stringify(d));
    return { apaguei: ids, naFila: ordem.length };
  })()`);

  console.log('\n' + '='.repeat(88));
  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
