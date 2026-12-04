/**
 * language: JavaScript (ESM) — os botoes dentro do balao, e o submenu visivel
 * file: sondas/o-balao-alinhado-e-o-submenu-visivel.mjs
 *
 * ===========================================================================
 * O PRINT DO OPERADOR mostrou duas coisas
 * ===========================================================================
 *   1. os botoes `->` e `x` a FLUTUAR por fora do item — *a grelha tinha duas
 *      colunas e os filhos eram quatro*
 *   2. ***«a guia que nasce da setinha pra direita ta nascendo escondida»***
 *      *— *e era o `z-index`: o balao e o menu tinham os DOIS `120`.*
 *
 * O que se mede agora:
 *   1. os quatro filhos estao **na mesma linha** do item? *(mesmo `y` central)*
 *   2. clicar no `->` abre o menu, e o menu esta **por cima** do balao?
 *      *(`elementFromPoint` devolve um filho do menu, e nao do balao)*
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

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(90));
  console.log(' O BALAO: os botoes na linha, e o submenu a vista');
  console.log('='.repeat(90) + '\n');

  // ---- preparar: uma pasta com playlists, e outra pasta para haver submenu ----
  await ev(cdp, 'repor e criar duas pastas', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  await ev(cdp, 'juntar duas (pasta A)', `(() => {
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

  // *uma 2.a pasta, pelo menu de uma playlist solta*
  await ev(cdp, 'criar a pasta B', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const solta = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!solta) return "sem solta";
    const r = solta.getBoundingClientRect();
    solta.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /criar pasta/i.test(x.textContent || ""))?.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    if (!d || !c) return "sem dialogo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "B");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"]')?.click();
    return "ok";
  })()`);
  await espera(900);

  // ---- 1. abrir o balao e medir a linha ----
  await ev(cdp, 'abrir o balao', 'document.querySelector(".sidebar-pasta")?.click(); "ok"');
  await espera(800);

  const linha = await ev(cdp, 'os quatro filhos do item', `(() => {
    const item = document.querySelector(".balao-da-pasta-item");
    if (!item) return { erro: "sem item" };
    const filhos = [...item.children].map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName, cls: (el.className || "").toString().slice(0, 18), cy: Math.round(r.top + r.height / 2), x: Math.round(r.left), w: Math.round(r.width) };
    });
    const ri = item.getBoundingClientRect();
    const colunas = getComputedStyle(item).gridTemplateColumns;
    return { colunas, filhos, itemH: Math.round(ri.height), todosNaMesmaLinha: new Set(filhos.map((f) => f.cy)).size === 1 };
  })()`);

  if (linha && !linha.erro) {
    console.log('\n  1. OS BOTOES DENTRO DO ITEM');
    console.log('     as colunas ............ ' + linha.colunas);
    console.log('     a altura do item ...... ' + linha.itemH + 'px');
    console.log('     *** todos na mesma linha: ' + linha.todosNaMesmaLinha + ' ***');
    for (const f of linha.filhos) {
      console.log(`       ${f.tag.padEnd(7)} ${f.cls.padEnd(20)} x=${String(f.x).padStart(4)} w=${String(f.w).padStart(3)} cy=${f.cy}`);
    }
  }

  // ---- 2. o submenu: clicar no -> e ver se esta por cima ----
  const submenu = await ev(cdp, 'clicar no -> e ver quem esta por cima', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const seta = document.querySelector(".balao-da-pasta-item .balao-da-pasta-mover");
    if (!seta) return { erro: "sem seta" };
    seta.click();
    await esperar(600);
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return { erro: "o menu nao abriu" };
    const rm = menu.getBoundingClientRect();
    // *o que esta' no centro do menu?*
    const alvo = document.elementFromPoint(Math.round(rm.left + rm.width / 2), Math.round(rm.top + rm.height / 2));
    const balao = document.querySelector(".balao-da-pasta");
    const itens = [...menu.querySelectorAll('[role="menuitem"]')].map((b) => b.textContent);
    return {
      itens,
      menu: { x: Math.round(rm.left), y: Math.round(rm.top), w: Math.round(rm.width), h: Math.round(rm.height) },
      zDoMenu: getComputedStyle(menu).zIndex,
      zDoBalao: balao ? getComputedStyle(balao).zIndex : null,
      quemEstaNoCentro: alvo ? (alvo.closest("#track-context-menu") ? "O MENU" : (alvo.closest(".balao-da-pasta") ? "*** O BALAO (escondido) ***" : alvo.tagName)) : "nada",
    };
  })()`);
  if (submenu && !submenu.erro) {
    console.log('\n  2. O SUBMENU DO ->');
    console.log('     os itens .............. ' + JSON.stringify(submenu.itens));
    console.log('     o menu ................ ' + JSON.stringify(submenu.menu));
    console.log('     z-index: menu / balao . ' + submenu.zDoMenu + ' / ' + submenu.zDoBalao);
    console.log('     *** quem esta no centro: ' + submenu.quemEstaNoCentro + ' ***');
  } else if (submenu) {
    console.log('\n  2. ' + submenu.erro);
  }

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-13-BOTOES-E-SUBMENU.png`;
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

  console.log('\n' + '='.repeat(90));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
