/**
 * language: JavaScript (ESM) — um arrasto A SERIO, pelo CDP
 * file: sondas/arrasto-a-serio-para-fora.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA E' DIFERENTE
 * ===========================================================================
 * *Ate' agora simulei o arrasto com `new DragEvent(...)` — *e isso **salta** o
 * `dragenter`, que num arrasto a serio vem sempre primeiro.*
 *
 * ***O CDP tem `Input.dispatchDragEvent`, que faz o PERCURSO completo:***
 * `dragEnter` -> `dragOver` -> `drop`. *E' o mais perto de um rato de verdade
 * que existe sem um rato de verdade.*
 *
 * O que se prova:
 *   1. ao entrar na lista, o aviso `.is-drop-raiz` **aparece**
 *   2. ao largar, a playlist **sai da pasta**
 *   3. e ela **volta a fila**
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
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 25000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 200 ? t.slice(0, 200) + '…' : t}`);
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

  console.log('='.repeat(90));
  console.log(' UM ARRASTO A SERIO — do balao para fora da pasta');
  console.log('='.repeat(90) + '\n');

  // ---- estado limpo, e uma pasta com as duas ----
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    l.forEach((p, i) => { p.nome = ["A", "B", "C"][i] || ("P" + i); });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  await ev(cdp, 'juntar as duas', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2";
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

  const antes = await ev(cdp, 'o estado', ESTADO);
  const pastaId = antes?.pastas?.[0]?.id ?? null;
  console.log(`\n  a pasta: ${pastaId}  com ${antes?.pastas?.[0]?.dentro?.length ?? 0}`);

  // ---- abrir o balao e achar as coordenadas ----
  await ev(cdp, 'abrir o balao', 'document.querySelector(".sidebar-pasta")?.click(); "ok"');
  await espera(800);

  const alvos = await ev(cdp, 'as coordenadas', `(() => {
    const item = document.querySelector(".balao-da-pasta-item");
    const caixa = document.querySelector(".sidebar-favorites");
    if (!item || !caixa) return { erro: "sem item ou lista" };
    const ri = item.getBoundingClientRect();
    const rc = caixa.getBoundingClientRect();
    return {
      playlistId: item.dataset.playlist,
      item: { x: Math.round(ri.left + ri.width / 2), y: Math.round(ri.top + ri.height / 2) },
      lista: { x: Math.round(rc.left + 60), y: Math.round(rc.top + rc.height - 40) },
      listaVazia: caixa.children.length,
    };
  })()`);
  if (alvos?.erro) { console.log('  ' + alvos.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }

  // ---- O ARRASTO A SERIO, pelo CDP ----
  const dados = { items: [{ mimeType: 'text/plain', data: `playlist:${alvos.playlistId}` }],
    dragOperationsMask: 1 /* copy */ | 2 /* link */ | 16 /* move */ };

  console.log('\n  a mandar o arrasto pelo CDP (verify => dragEnter, dragOver, drop)');
  try {
    await cdp.enviar('Input.dispatchDragEvent', {
      type: 'dragEnter', x: alvos.lista.x, y: alvos.lista.y, data: dados,
    });
    await espera(250);
    await ev(cdp, 'depois do dragEnter: o aviso',
      `document.querySelector(".sidebar-favorites")?.classList.contains("is-drop-raiz")`);

    await cdp.enviar('Input.dispatchDragEvent', {
      type: 'dragOver', x: alvos.lista.x, y: alvos.lista.y, data: dados,
    });
    await espera(250);
    await ev(cdp, 'depois do dragOver: o aviso',
      `document.querySelector(".sidebar-favorites")?.classList.contains("is-drop-raiz")`);

    // *uma pausa para se ver o aviso, e o print*
    console.log('\n     print (com o aviso) ..... ' + await (async () => {
      const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
      const p = `${SAIDA}/PASTAS-APP-12-ARRASTO-A-SERIO.png`;
      fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
      return p;
    })());

    await cdp.enviar('Input.dispatchDragEvent', {
      type: 'drop', x: alvos.lista.x, y: alvos.lista.y, data: dados,
    });
    await espera(1000);
  } catch (e) {
    console.log('  *** o CDP recusou o arrasto: ' + e.message);
  }

  const depois = await ev(cdp, 'o estado DEPOIS', ESTADO);
  await ev(cdp, 'a sidebar', `[...document.querySelectorAll(".sidebar-favorites > *")].map((e) => e.dataset?.tipo + ":" + ((e.querySelector("strong") || {}).textContent || ""))`);

  if (depois) {
    const aindaNaPasta = (depois.pastas[0]?.dentro ?? []).includes(alvos.playlistId);
    const naFila = depois.ordem.includes(alvos.playlistId);
    console.log('\n  *** saiu da pasta ....... ' + (!aindaNaPasta));
    console.log('  *** voltou a fila ....... ' + naFila);
  }

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  // ---- limpar ----
  await ev(cdp, 'limpar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    l.forEach((p, i) => { p.nome = ["Piratas Ninjas e Saiyadins Gangsters", "Minha playlist"][i] || p.nome; });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.reload();
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(90));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
