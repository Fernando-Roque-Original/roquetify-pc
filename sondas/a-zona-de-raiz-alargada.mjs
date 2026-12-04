/**
 * language: JavaScript (ESM) — a zona de raiz e' a SECCAO, e ve^-se a puxar para baixo
 * file: sondas/a-zona-de-raiz-alargada.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR PEDIU
 * ===========================================================================
 * ***«so aparece ali e pode acabar caindo dentro de outra pasta; vai que o
 * usuario quer puxar e por mais pra baixo e acabar nao vendo a aba de selecao
 * tracejada».***
 *
 * *MEDIDO antes:* *a lista `h=112`, os itens `112` — **vazio: zero**; e **337px**
 * abaixo da lista nao aceitavam nada.*
 *
 * *Agora a zona e' a `.sidebar-library` (cabecalho + lista + o vazio abaixo).*
 *
 * O que se mede:
 *   1. a zona nova cobre o vazio abaixo? *(a moldura aparece la'?)*
 *   2. soltar **em cima de uma pasta** continua a ENTRAR na pasta
 *   3. soltar **no vazio abaixo** devolve a' RAIZ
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
  return (d.pastas || []).map((p) => ({ nome: p.nome, dentro: p.playlists_internas.length })); })()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' A ZONA DE RAIZ ALARGADA');
  console.log('='.repeat(92) + '\n');

  // *estado limpo com duas pastas*
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  await ev(cdp, 'criar as duas pastas', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length >= 2) {
      const alvo = els[1];
      const r = alvo.getBoundingClientRect();
      const dt = new DataTransfer();
      dt.setData("text/plain", "playlist:" + els[0].dataset.id);
      const opts = { bubbles: true, cancelable: true, view: window,
        clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
      alvo.dispatchEvent(new DragEvent("dragover", opts));
      alvo.dispatchEvent(new DragEvent("drop", opts));
      await esperar(800);
    }
    const solta = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (solta) {
      const r = solta.getBoundingClientRect();
      solta.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
        clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
      await esperar(450);
      [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
        .find((x) => /criar pasta/i.test(x.textContent || ""))?.click();
      await esperar(700);
      const d = document.querySelector("#playlist-rename-dialog");
      const c = document.querySelector("#playlist-rename-input");
      if (d && c) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
        setter.call(c, "DESTINO");
        c.dispatchEvent(new Event("input", { bubbles: true }));
        await esperar(120);
        d.querySelector('button[type="submit"]')?.click();
      }
    }
    await esperar(800);
    return "ok";
  })()`);
  await espera(900);

  const mapa = await ev(cdp, 'as caixas', `(() => {
    const cx = (s) => { const el = document.querySelector(s); if (!el) return null;
      const r = el.getBoundingClientRect();
      return { y: Math.round(r.top), h: Math.round(r.height), baixo: Math.round(r.bottom) }; };
    return {
      aZona: cx(".sidebar-library"),
      aLista: cx(".sidebar-favorites"),
      aPrimeiraPasta: cx('.sidebar-pasta'),
      osItens: [...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.tipo),
    };
  })()`);
  void mapa;

  // =============== 1. o VAZIO ABAIXO: a moldura aparece? ===============
  const vazio = await ev(cdp, 'a moldura no VAZIO abaixo da lista', `(() => {
    const zona = document.querySelector(".sidebar-library");
    const lista = document.querySelector(".sidebar-favorites");
    const itens = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (!itens.length) return { erro: "o item nao esta' solto" };
    const item = itens[0];
    const ri = item.getBoundingClientRect();
    const rz = zona.getBoundingClientRect();
    const rl = lista.getBoundingClientRect();
    const dt = new DataTransfer();
    // *1. o dragstart do item do balao? nao ha' — uso o da sidebar*
    item.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, view: window, dataTransfer: dt }));
    // *2. um dragover no VAZIO (abaixo da lista, dentro da zona)*
    const x = Math.round(rz.left + rz.width / 2);
    const y = Math.round(rl.bottom + 40);   // *40px abaixo da lista*
    const opts = { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, dataTransfer: dt };
    const alvoAbaixo = document.elementFromPoint(x, y);
    zona.dispatchEvent(new DragEvent("dragover", opts));
    return {
      yDoTeste: y,
      aListaAcabaEm: Math.round(rl.bottom),
      aZonaAcabaEm: Math.round(rz.bottom),
      oQueEstaLa: alvoAbaixo ? (alvoAbaixo.closest(".sidebar-library") ? "DENTRO da zona ✅" : alvoAbaixo.tagName) : "nada",
      aMolduraAcendeu: zona.classList.contains("is-drop-raiz"),
    };
  })()`);
  void vazio;

  console.log('\n     print (com a moldura) ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-16-ZONA-ALARGADA.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // *limpar a classe*
  await ev(cdp, 'limpar a moldura', `document.querySelector(".sidebar-library")?.classList.remove("is-drop-raiz"); "ok"`);

  // =============== 2. soltar EM CIMA de uma pasta -> entra ===============
  const naPasta = await ev(cdp, 'soltar em cima da pasta', `(() => {
    const itens = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    const pasta = document.querySelector(".sidebar-pasta");
    if (!itens.length || !pasta) return { erro: "falta item ou pasta" };
    const item = itens[0];
    const idItem = item.dataset.id;
    const rp = pasta.getBoundingClientRect();
    const dt = new DataTransfer();
    item.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, view: window, dataTransfer: dt }));
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rp.left + rp.width / 2), clientY: Math.round(rp.top + rp.height * 0.85), dataTransfer: dt };
    pasta.dispatchEvent(new DragEvent("dragover", opts));
    pasta.dispatchEvent(new DragEvent("drop", opts));
    return { idItem };
  })()`);
  void naPasta;
  await espera(900);
  await ev(cdp, 'as pastas depois (em cima)', ESTADO);

  // =============== 3. soltar NO VAZIO -> raiz ===============
  const naRaiz = await ev(cdp, 'soltar no vazio abaixo da lista', `(() => {
    const itens = [...document.querySelectorAll(".sidebar-favorites > *")];
    if (!itens.length) return { erro: "sem itens" };
    const item = itens[0];
    const zona = document.querySelector(".sidebar-library");
    const lista = document.querySelector(".sidebar-favorites");
    const rl = lista.getBoundingClientRect();
    const rz = zona.getBoundingClientRect();
    const dt = new DataTransfer();
    item.dispatchEvent(new DragEvent("dragstart", { bubbles: true, cancelable: true, view: window, dataTransfer: dt }));
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rz.left + rz.width / 2), clientY: Math.round(rl.bottom + 60), dataTransfer: dt };
    zona.dispatchEvent(new DragEvent("dragover", opts));
    const marcou = zona.classList.contains("is-drop-raiz");
    zona.dispatchEvent(new DragEvent("drop", opts));
    return { marcou, tipoDoItem: item.dataset?.tipo };
  })()`);
  void naRaiz;
  await espera(1000);

  await ev(cdp, 'as pastas depois (no vazio)', ESTADO);
  await ev(cdp, 'a sidebar', `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.tipo + ":" + ((e.querySelector("strong") || {}).textContent || ""))`);

  // limpar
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
