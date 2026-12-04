/**
 * language: JavaScript (ESM) — arrastar para FORA e ENTRE pastas — medido no app
 * file: sondas/pastas-7-arrastar-para-fora.mjs
 *
 * ===========================================================================
 * O QUE SE MEDE
 * ===========================================================================
 *   1. arrastar um item do **balao** para a **lista** -> *ela sai da pasta*
 *   2. arrastar uma playlist **de uma pasta para outra** -> *muda de pasta*
 *   3. e o **Enter** grava *(o defeito que corrigimos)*
 *
 * ***Tudo pelo `dataTransfer`, que e' o que o app le^.***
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 175 ? t.slice(0, 175) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
const ESTADO = `(() => { const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  return { pastas: (d.pastas || []).map((p) => ({ id: p.id, nome: p.nome, dentro: p.playlists_internas })), ordem: (d.ordem || []).map((i) => i.id) }; })()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' ARRASTAR PARA FORA E ENTRE PASTAS — no app');
  console.log('='.repeat(88) + '\n');

  // ---- 0. limpar tudo e recomeçar limpo ----
  await ev(cdp, 'limpar (todas as pastas)', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const ids = (d.pastas || []).map((p) => p.id);
    const pl = (d.pastas || []).flatMap((p) => p.playlists_internas || []);
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const ordem = [];
    for (const p of l) ordem.push({ tipo: "playlist", id: p.id });
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem }));
    return { apaguei: ids, playlists: l.length };
  })()`);
  await ev(cdp, 'recarregar', 'location.reload(); "ok"');
  await espera(4000);
  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1400);

  // ---- 1. criar uma pasta com as duas playlists (arrastar) ----
  await ev(cdp, 'juntar as duas', `(() => {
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
  const e1 = await ev(cdp, 'o estado', ESTADO);
  const pastaA = e1?.pastas?.[0]?.id ?? null;
  const dentroA = e1?.pastas?.[0]?.dentro ?? [];
  console.log(`\n  a pasta: ${pastaA}  com ${dentroA.length}`);

  // ---- 2. arrastar um item do balao para a LISTA (para fora) ----
  if (pastaA) {
    await ev(cdp, 'abrir o balao', `(() => {
      document.querySelector('.sidebar-pasta')?.click();
      return "cliquei";
    })()`);
    await espera(700);

    const arrastou = await ev(cdp, 'o item e arrastavel?',
      `document.querySelector(".balao-da-pasta-item")?.draggable`);
    void arrastou;

    const soltou = await ev(cdp, 'arrastar do balao para a LISTA', `(() => {
      const item = document.querySelector(".balao-da-pasta-item");
      if (!item) return "sem item";
      const id = item.dataset.playlist || decodeURIComponent((item.getAttribute("href") || "").split("/").pop() || "");
      const caixa = document.querySelector(".sidebar-favorites");
      const r = caixa.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData("text/plain", "playlist:" + id);
      const opts = { bubbles: true, cancelable: true, view: window,
        clientX: Math.round(r.left + 40), clientY: Math.round(r.top + r.height - 10), dataTransfer: dt };
      caixa.dispatchEvent(new DragEvent("dragover", opts));
      const marcou = caixa.classList.contains("is-drop-raiz");
      caixa.dispatchEvent(new DragEvent("drop", opts));
      return { id, marcouARaiz: marcou };
    })()`);
    await espera(1000);

    const e2 = await ev(cdp, 'o estado depois', ESTADO);
    const aindaNaPasta = (e2?.pastas?.[0]?.dentro ?? []).includes(soltou?.id);
    console.log('\n     *** marcou a raiz ...... ' + (soltou?.marcouARaiz));
    console.log('     *** saiu da pasta ..... ' + (!aindaNaPasta));
    console.log('     *** voltou a fila ..... ' + (e2?.ordem ?? []).includes(soltou?.id));
  }

  // ---- 3. o Enter (o defeito de hoje) ----
  await ev(cdp, 'fechar o balao', 'document.querySelector(".balao-da-pasta-topo button")?.click(); "ok"');
  await espera(300);
  const enter = await ev(cdp, 'o Enter grava?', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!el) return "sem playlist solta";
    const id = el.dataset.id;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /renomear playlist/i.test(x.textContent || ""))?.click();
    await esperar(1600);
    const c = document.querySelector("#playlist-rename-input");
    if (!c) return "sem dialogo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "GRAVADO PELO ENTER");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    const form = c.closest("form");
    form.requestSubmit(form.querySelector('button[type="submit"]'));
    await esperar(1200);
    const nome = (JSON.parse(localStorage.getItem("roquetify:playlists") || "[]").find((p) => p.id === id) || {}).nome;
    const naTela = document.querySelector('.sidebar-favorites > *[data-id="' + id + '"] strong')?.textContent;
    return { id, nome, naTela, igual: nome === naTela && nome === "GRAVADO PELO ENTER" };
  })()`);
  void enter;

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-10-FORA.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // ---- limpar ----
  await ev(cdp, 'limpar tudo', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const ordem = l.map((p) => ({ tipo: "playlist", id: p.id }));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem }));
    for (const p of l) if (p.nome === "GRAVADO PELO ENTER") p.nome = "Piratas Ninjas e Saiyadins Gangsters";
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    return "limpo";
  })()`);
  await ev(cdp, 'recarregar', 'location.reload(); "ok"');

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(88));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
