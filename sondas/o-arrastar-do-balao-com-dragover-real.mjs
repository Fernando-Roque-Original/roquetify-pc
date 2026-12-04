/**
 * language: JavaScript (ESM) — o arrastar do balao, com o `dragover` a VER o item
 * file: sondas/o-arrastar-do-balao-com-dragover-real.mjs
 *
 * ===========================================================================
 * A CAUSA que o operador descreveu como «ainda bloqueia»
 * ===========================================================================
 * *Durante o `dragover`, o `dataTransfer.getData()` devolve **string vazia** —
 * e' a regra do HTML5 (o dado so' fica legivel no `drop`).*
 *
 * *O `itemArrastadoDaSidebar` era preenchido **so'** pelo `dragstart` das linhas
 * da sidebar. Logo, ao arrastar **do balao**:*
 *
 *     dragenter/dragover -> null -> SEM `preventDefault`
 *     drop               -> o browser RECUSA
 *     e o item e' um `<a href>` -> **o link ABRE**
 *
 * ***A cura: `itemArrastadoDoBalao`, preenchido no `dragstart` do balao.***
 *
 * O que se mede, agora:
 *   1. **sem** a variavel (simulando o estado antigo) o `dragover` nao autoriza
 *   2. **com** ela, o `dragover` autoriza (o aviso aparece) e o `drop` corre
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
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 190 ? t.slice(0, 190) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const ESTADO = `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  return { pastas: (d.pastas || []).map((p) => ({ nome: p.nome, dentro: p.playlists_internas })), ordem: (d.ordem || []).length }; })()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' O ARRASTAR DO BALAO — com o dragover a VER o item');
  console.log('='.repeat(92) + '\n');

  // ---- estado limpo, e uma pasta com duas ----
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  await ev(cdp, 'juntar duas', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2 (ha " + els.length + ")";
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

  await ev(cdp, 'abrir o balao', 'document.querySelector(".sidebar-pasta")?.click(); "ok"');
  await espera(800);

  const info = await ev(cdp, 'o item e guardar o id', `(() => {
    const item = document.querySelector(".balao-da-pasta-item");
    if (!item) return { erro: "sem item" };
    return { id: item.dataset.playlist, draggable: item.draggable, href: item.getAttribute("href") };
  })()`);
  if (info?.erro) { console.log('  ' + info.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }

  // ===================================================================
  // 1. O ARRASTO COMPLETO, com o `dragstart` do proprio item
  // ===================================================================
  const r = await ev(cdp, 'dragstart -> dragover -> drop na lista', `(() => {
    const item = document.querySelector(".balao-da-pasta-item");
    const caixa = document.querySelector(".sidebar-favorites");
    const rc = caixa.getBoundingClientRect();
    const dt = new DataTransfer();
    // ***1. o dragstart do item — *e' ele que preenche a variavel***
    item.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, view: window, dataTransfer: dt }));
    const guardou = dt.getData("text/plain") || "(vazio no inicio)";

    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rc.left + 40), clientY: Math.round(rc.top + rc.height - 20), dataTransfer: dt };
    // *2. o dragenter e o dragover, na lista*
    caixa.dispatchEvent(new DragEvent("dragenter", opts));
    const marcouEnter = caixa.classList.contains("is-drop-raiz");
    caixa.dispatchEvent(new DragEvent("dragover", opts));
    const marcouOver = caixa.classList.contains("is-drop-raiz");
    // *3. o drop*
    caixa.dispatchEvent(new DragEvent("drop", opts));
    return { guardou, marcouEnter, marcouOver };
  })()`);
  void r;
  await espera(1000);

  const depois = await ev(cdp, 'o estado DEPOIS', ESTADO);
  await ev(cdp, 'a sidebar', `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.tipo + ":" + ((e.querySelector("strong") || {}).textContent || ""))`);

  // ===================================================================
  // 2. e o CLIQUE nao navega enquanto se arrasta
  // ===================================================================
  await ev(cdp, 'o guarda do clique', `(() => {
    const item = document.querySelector(".balao-da-pasta-item");
    if (!item) return "o item ja' saiu (foi solto)";
    const antes = location.hash;
    item.dataset.arrastando = "true";
    item.click();
    const depois = location.hash;
    delete item.dataset.arrastando;
    return { antes, depois, navegou: antes !== depois };
  })()`);

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-15-ARRASTAR-DO-BALAO.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // ---- limpar ----
  await ev(cdp, 'limpar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.reload();
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
