/**
 * language: JavaScript (ESM) — os botoes do balao A VISTA (com o hover forcado)
 * file: sondas/os-botoes-do-balao-a-vista.mjs
 *
 * ===========================================================================
 * PORQUE O HOVER E' FORCADO
 * ===========================================================================
 * *O `.balao-da-pasta-tirar` so' aparece no `:hover` e no foco.*
 * *Sem um rato a serio, o print mostra o item **sem** os botoes — *e nao da'
 * para saber se estao bonitos, se cabem, ou se estao fora.*
 *
 * ***O `Emulation.setEmulatedMedia` nao serve; o caminho e' a `class` — mas o CSS
 * usa `:hover`, nao uma classe.***
 *
 * *Entao forco a opacidade **directamente no estilo** dos dois botoes, e tiro o
 * print.* *E' so' para olhar: o CSS real nao muda.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 180 ? t.slice(0, 180) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(84));
  console.log(' OS BOTOES DO BALAO A VISTA');
  console.log('='.repeat(84) + '\n');

  // *estado limpo + uma pasta com duas*
  await ev(cdp, 'repor', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    l.forEach((p, i) => { p.nome = ["Piratas Ninjas e Saiyadins Gangsters", "Minha playlist", "C", "D"][i] || ("P" + i); });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.hash = "#/library"; location.reload();
    return "ok";
  })()`);
  await espera(4200);

  await ev(cdp, 'juntar duas', `(() => {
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

  // *uma 2.a pasta, para o -> ter opcao*
  await ev(cdp, 'criar a 2.a pasta', `(async () => {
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
    setter.call(c, "Outra pasta");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"]')?.click();
    return "ok";
  })()`);
  await espera(900);

  await ev(cdp, 'abrir o balao', 'document.querySelector(".sidebar-pasta")?.click(); "ok"');
  await espera(800);

  // *mostrar os botoes na forca*
  const med = await ev(cdp, 'forcar a opacidade dos botoes', `(() => {
    const itens = [...document.querySelectorAll(".balao-da-pasta-item")];
    for (const item of itens) {
      for (const b of item.querySelectorAll(".balao-da-pasta-tirar")) b.style.opacity = "1";
    }
    const primeiro = itens[0];
    const filhos = [...primeiro.children].map((el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { tag: el.tagName, cls: (el.className || "").toString(), x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height), cy: Math.round(r.top + r.height / 2), op: cs.opacity, vis: cs.visibility };
    });
    const ri = primeiro.getBoundingClientRect();
    return { itemX: Math.round(ri.left), itemW: Math.round(ri.width), itemH: Math.round(ri.height), filhos };
  })()`);
  void med;

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-14-BOTOES-A-VISTA.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // *e limpar*
  await ev(cdp, 'limpar', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem: l.map((p) => ({ tipo: "playlist", id: p.id })) }));
    location.reload();
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(84));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
