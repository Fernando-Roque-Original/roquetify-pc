/**
 * language: JavaScript (ESM) — TODAS as accoes: GRAVOU? MOSTROU? — com o CDP a ouvir
 * file: sondas/todas-as-accoes-gravam-e-mostram.mjs
 *
 * ===========================================================================
 * A DOENCA: «depende muito do F5 para resetar para mostrar as accoes»
 * ===========================================================================
 * *A sonda anterior mediu cinco accoes — *mas **duas falharam ao medir**, e uma
 * delas (o rename) por causa do bug do Enter que agora esta' corrigido.*
 *
 * ***Agora que os caminhos funcionam, meço TODAS de uma vez:***
 *
 *     GRAVOU?   o `localStorage` mudou?
 *     MOSTROU?  o que se ve^ (sidebar + balao) mudou?
 *     REBENTOU? o CDP ouviu uma excepcao?
 *
 * ***«Gravou e nao mostrou» e' o que o operador ve' como «precisa de F5».***
 *
 * *Cada accao corre sobre um estado **reconstruido do zero** (reload), para uma
 * nao contaminar a seguinte.*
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
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n').slice(0, 2).join(' | ').slice(0, 240));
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

async function ev(cdp, etiqueta, expr, mostrar = true) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { if (mostrar) console.log(`  ${etiqueta} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    if (mostrar) console.log(`  ${etiqueta} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const FOTO = `(() => {
  const linhas = [...document.querySelectorAll(".sidebar-favorites > *")].map((el) => {
    const nome = (el.querySelector("strong") || {}).textContent || "";
    return (el.dataset?.tipo || "?") + ":" + nome;
  });
  const balao = document.querySelector(".balao-da-pasta");
  return { linhas, balao: balao ? [...balao.querySelectorAll(".balao-da-pasta-item span")].map((s) => s.textContent) : null };
})()`;

const ARMAZEM = `(() => {
  const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
  return { pastas: (d.pastas || []).map((p) => p.nome + "[" + (p.playlists_internas || []).length + "]"), nomes: l.map((p) => p.nome) };
})()`;

/** *Reconstroi um estado limpo e conhecido, e recarrega.* */
async function repor(cdp) {
  await ev(cdp, '', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const nomes = ["Piratas Ninjas e Saiyadins Gangsters", "Minha playlist", "Terceira"];
    l.forEach((p, i) => { p.nome = nomes[i] || ("Playlist " + (i + 1)); });
    localStorage.setItem("roquetify:playlists", JSON.stringify(l));
    const ordem = l.map((p) => ({ tipo: "playlist", id: p.id }));
    localStorage.setItem("roquetify:pastas", JSON.stringify({ pastas: [], ordem }));
    return "ok";
  })()`, false);
  await ev(cdp, '', 'location.hash = "#/library"; location.reload(); "ok"', false);
  await espera(4200);
}

async function medir(cdp, nome, execucao, ms = 1000) {
  cdp.eventos.length = 0;
  const a1 = await ev(cdp, '', ARMAZEM, false);
  const d1 = await ev(cdp, '', FOTO, false);
  const fez = await ev(cdp, '', execucao, false);
  await espera(ms);
  const a2 = await ev(cdp, '', ARMAZEM, false);
  const d2 = await ev(cdp, '', FOTO, false);
  const gravou = JSON.stringify(a1) !== JSON.stringify(a2);
  const mostrou = JSON.stringify(d1) !== JSON.stringify(d2);
  const re = cdp.eventos[0] ?? null;
  const ok = gravou && mostrou;
  console.log(`  ${nome.padEnd(30)} gravou=${String(gravou).padEnd(5)} mostrou=${String(mostrou).padEnd(5)} ${ok ? '✅' : (gravou ? '*** ❌ F5 ***' : (mostrou ? '⚠️ mostra sem gravar' : '— nada'))}`);
  if (fez !== undefined && fez !== null && typeof fez === "string" && fez.length < 80) {
    console.log(`  ${" ".repeat(30)} (${fez})`);
  }
  if (re) console.log(`  ${" ".repeat(30)} EXCEPCAO: ${re}`);
  if (gravou && !mostrou) {
    console.log(`  ${" ".repeat(30)} antes:  ${JSON.stringify(d1.linhas)}`);
    console.log(`  ${" ".repeat(30)} depois: ${JSON.stringify(d2.linhas)}`);
  }
  return { gravou, mostrou, re, ok };
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' TODAS AS ACCOES — GRAVOU? MOSTROU? REBENTOU?');
  console.log('='.repeat(94) + '\n');

  const resultados = {};

  // ============================================================ 1. RENOMEAR PLAYLIST
  console.log('  1. RENOMEAR UMA PLAYLIST (Enter)');
  await repor(cdp);
  resultados.renomearPlaylist = await medir(cdp, 'renomear pelo Enter', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!el) return "sem playlist";
    const id = el.dataset.id;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /renomear playlist/i.test(x.textContent || ""))?.click();
    await esperar(1600);
    const c = document.querySelector("#playlist-rename-input");
    if (!c) return "sem campo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "RENOMEADA");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    c.closest("form").requestSubmit(c.closest("form").querySelector('button[type="submit"]'));
    return "Enter em " + id.slice(0, 8);
  })()`);

  // =============================================================== 2. CRIAR PASTA
  console.log('\n  2. CRIAR UMA PASTA');
  await repor(cdp);
  resultados.criarPasta = await medir(cdp, 'criar pelo menu', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!el) return "sem playlist";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /criar pasta/i.test(x.textContent || ""))?.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    if (!d || !c) return "sem dialogo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "PASTA-NOVA");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"]')?.click();
    return "ok";
  })()`);

  // ============================================================== 3. RENOMEAR PASTA
  console.log('\n  3. RENOMEAR A PASTA');
  resultados.renomearPasta = await medir(cdp, 'renomear pelo menu', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-pasta');
    if (!el) return "sem pasta";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /renomear pasta/i.test(x.textContent || ""))?.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    if (!d || !c) return "sem dialogo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "PASTA-RENOMEADA");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"]')?.click();
    return "ok";
  })()`);

  // ================================================================ 4. APAGAR PASTA
  console.log('\n  4. APAGAR A PASTA (ejeta)');
  resultados.apagarPasta = await medir(cdp, 'apagar pelo menu', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-pasta');
    if (!el) return "sem pasta";
    const original = window.confirm;
    window.confirm = () => true;
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /apagar pasta/i.test(x.textContent || ""))?.click();
    await esperar(300);
    window.confirm = original;
    return "ok";
  })()`);

  // ================================================================ 5. JUNTAR
  console.log('\n  5. JUNTAR DUAS (arrastar)');
  await repor(cdp);
  resultados.juntar = await medir(cdp, 'arrastar A sobre B', `(() => {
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

  // ================================================================ 6. TIRAR
  console.log('\n  6. TIRAR DO BALAO (o x)');
  resultados.tirar = await medir(cdp, 'abrir o balao e clicar no x', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelector(".sidebar-pasta")?.click();
    await esperar(700);
    const b = document.querySelector(".balao-da-pasta-item .balao-da-pasta-tirar:not(.balao-da-pasta-mover)");
    if (!b) return "sem x";
    b.click();
    return "ok";
  })()`);

  // ========================================================= 7. ARRASTAR PARA FORA
  console.log('\n  7. ARRASTAR PARA FORA (do balao para a lista)');
  await repor(cdp);
  // *preparar a pasta*
  await ev(cdp, '', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    const alvo = els[1];
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + els[0].dataset.id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + r.height * 0.85), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    alvo.dispatchEvent(new DragEvent("drop", opts));
    await esperar(900);
    return "ok";
  })()`, false);
  await espera(600);
  resultados.arrastarParaFora = await medir(cdp, 'do balao para a lista', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelector(".sidebar-pasta")?.click();
    await esperar(700);
    const item = document.querySelector(".balao-da-pasta-item");
    if (!item) return "sem item";
    const id = item.dataset.playlist;
    const caixa = document.querySelector(".sidebar-favorites");
    const r = caixa.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 40), clientY: Math.round(r.top + r.height - 10), dataTransfer: dt };
    caixa.dispatchEvent(new DragEvent("dragover", opts));
    caixa.dispatchEvent(new DragEvent("drop", opts));
    return "ok";
  })()`);

  // =============================================================== 8. REORDENAR
  console.log('\n  8. REORDENAR (arrastar uma sobre outra, em cima)');
  await repor(cdp);
  resultados.reordenar = await medir(cdp, 'arrastar em cima', `(() => {
    const els = [...document.querySelectorAll(".sidebar-favorites > *")].filter((e) => e.dataset?.tipo === "playlist");
    if (els.length < 2) return "preciso de 2";
    const alvo = els[0];
    const r = alvo.getBoundingClientRect();
    const dt = new DataTransfer();
    dt.setData("text/plain", "playlist:" + els[1].dataset.id);
    const opts = { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + r.width / 2), clientY: Math.round(r.top + 4), dataTransfer: dt };
    alvo.dispatchEvent(new DragEvent("dragover", opts));
    alvo.dispatchEvent(new DragEvent("drop", opts));
    return "ok";
  })()`);

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-11-TODAS.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // ================================================================ RESUMO
  console.log('\n' + '='.repeat(94));
  console.log('  RESUMO');
  console.log('='.repeat(94));
  const falhas = [];
  for (const [k, v] of Object.entries(resultados)) {
    console.log(`    ${k.padEnd(20)} ${v.ok ? '✅ grava e mostra' : (v.gravou ? '*** ❌ GRAVA E NAO MOSTRA ***' : (v.mostrou ? '⚠️ mostra sem gravar' : '— nada'))}`);
    if (!v.ok) falhas.push(k);
  }
  console.log('\n  ' + (falhas.length ? 'FALHAM: ' + falhas.join(', ') : 'as 8 accoes gravam E mostram'));

  // limpar
  await repor(cdp);
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
