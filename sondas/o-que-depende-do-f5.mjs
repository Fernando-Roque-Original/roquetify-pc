/**
 * language: JavaScript (ESM) — quais acoes GRAVAM sem MOSTRAR (o que depende do F5)
 * file: sondas/o-que-depende-do-f5.mjs
 *
 * ===========================================================================
 * O RELATO: «atualmente tambem ta tendo que depender muito do F5 para resetar
 * para mostrar as acoes»
 * ===========================================================================
 * *Isto e' o sintoma de uma doenca: **uma accao que grava e nao repinta.**
 *
 * *O metodo: para cada accao, medir tres coisas — *sem tocar no `F5`:*
 *
 *     GRAVOU?  ... o `localStorage` mudou?
 *     MOSTROU? ... o DOM mudou?
 *     REBENTOU? ... o CDP ouviu uma excepcao?
 *
 * ***«Gravou e nao mostrou» e' exactamente o que o operador ve' como «precisa
 * de F5».***
 *
 * *Antes de tudo, o lixo das sondas: pastas e nomes que eu criei e nao apaguei
 * ficaram no armazenamento, e medir sobre dado sujo mente.*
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
      const d = m.params.exceptionDetails;
      eventos.push(String(d?.exception?.description || d?.text || '').split('\n').slice(0, 2).join(' | ').slice(0, 260));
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`);
    return null;
  }
  const v = r.result?.value;
  if (mostrar) {
    const t = JSON.stringify(v);
    console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 170 ? t.slice(0, 170) + '…' : t}`);
  }
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/* A FOTOGRAFIA do que se ve': a sidebar + o balao. *E' o que o operador ve'.* */
const FOTO = `(() => {
  const linhas = [...document.querySelectorAll(".sidebar-favorites > *")].map((el) => {
    const nome = (el.querySelector("strong") || {}).textContent || "";
    const n = el.querySelectorAll(".sidebar-pasta-mosaico img").length;
    return (el.dataset?.tipo || "?") + ":" + nome + (el.dataset?.tipo === "pasta" ? "#" + n : "");
  });
  const balao = document.querySelector(".balao-da-pasta");
  const noBalao = balao ? [...balao.querySelectorAll(".balao-da-pasta-item span")].map((s) => s.textContent) : null;
  return { linhas, balao: noBalao };
})()`;

const ARMAZEM = `(() => {
  const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
  const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
  return {
    pastas: (d.pastas || []).map((p) => p.nome + "[" + (p.playlists_internas || []).length + "]"),
    ordem: (d.ordem || []).length,
    nomes: l.map((p) => p.name || p.nome),
  };
})()`;

/** *Mede uma accao: fotografa, executa, fotografa outra vez.* */
async function medir(cdp, nome, execucao, { ms = 900 } = {}) {
  cdp.eventos.length = 0;
  const a1 = await ev(cdp, '', ARMAZEM, false);
  const d1 = await ev(cdp, '', FOTO, false);
  await ev(cdp, `  → ${nome}`, execucao);
  await espera(ms);
  const a2 = await ev(cdp, '', ARMAZEM, false);
  const d2 = await ev(cdp, '', FOTO, false);
  const gravou = JSON.stringify(a1) !== JSON.stringify(a2);
  const mostrou = JSON.stringify(d1) !== JSON.stringify(d2);
  const re = cdp.eventos.length ? cdp.eventos[0] : null;
  const veredito = !gravou && !mostrou ? '— nada mudou'
    : gravou && mostrou ? '✅ grava e mostra'
    : gravou && !mostrou ? '*** ❌ GRAVA E NAO MOSTRA (depende do F5) ***'
    : '⚠️ mostra sem gravar';
  console.log(`     ${veredito}`);
  if (re) console.log(`     excepcao: ${re}`);
  if (gravou && !mostrou) {
    console.log(`     antes .... ${JSON.stringify(d1.linhas)}`);
    console.log(`     depois ... ${JSON.stringify(d2.linhas)}`);
  }
  return { gravou, mostrou, re, veredito };
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' O QUE DEPENDE DO F5 — cada accao: GRAVOU? MOSTROU? REBENTOU?');
  console.log('='.repeat(92) + '\n');

  // ============================================== 0. LIMPAR O LIXO DAS SONDAS
  console.log('  0. LIMPEZA DO LIXO DAS SONDAS ANTES DE MEDIR');
  await ev(cdp, 'apagar todas as pastas, repor nomes', `(() => {
    const d = JSON.parse(localStorage.getItem("roquetify:pastas") || "{}");
    const pl = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const ids = (d.pastas || []).map((p) => p.id);
    const dentro = (d.pastas || []).flatMap((p) => p.playlists_internas || []);
    const novo = { pastas: [], ordem: [] };
    // *a fila volta a ter todas as playlists, na ordem original do array*
    for (const p of pl) novo.ordem.push({ tipo: "playlist", id: p.id });
    localStorage.setItem("roquetify:pastas", JSON.stringify(novo));
    // *e os nomes que as sondas trocaram*
    const ficam = ["Piratas Ninjas e Saiyadins Gangsters", "Minha playlist"];
    let k = 0;
    for (const p of pl) {
      if (/Sonda|Nome |Pasta/i.test(p.nome || "")) p.nome = ficam[Math.min(k++, ficam.length - 1)];
    }
    localStorage.setItem("roquetify:playlists", JSON.stringify(pl));
    return { pastasApagadas: ids, playlistsDevolvidas: dentro.length };
  })()`);
  await ev(cdp, 'recarregar', 'location.reload(); "ok"');
  await espera(4000);

  await ev(cdp, 'biblioteca', 'location.hash = "#/library"');
  await espera(1500);
  await ev(cdp, 'o ponto de partida', FOTO);
  await ev(cdp, 'o armazem', ARMAZEM);

  const r = {};

  // ======================================================= 1. RENOMEAR PLAYLIST
  console.log('\n  1. RENOMEAR UMA PLAYLIST (menu -> dialogo -> botao Salvar)');
  r.renomearPlaylist = await medir(cdp, 'abrir o menu e escrever', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!el) return "sem playlist solta";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /renomear playlist/i.test(x.textContent || ""));
    if (!b) return "sem renomear";
    b.click();
    await esperar(1600);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    if (!d || !c) return "sem dialogo";
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "RENOMEADO");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(150);
    const botao = d.querySelector('button[type="submit"], button[value="salvar"]');
    if (!botao) return "sem botao Salvar";
    botao.click();
    return "cliquei em «" + botao.textContent.trim() + "»";
  })()`);

  // ========================================================= 2. CRIAR PASTA
  console.log('\n  2. CRIAR UMA PASTA (menu -> criar pasta)');
  r.criarPasta = await medir(cdp, 'criar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!el) return "sem playlist solta";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /criar pasta/i.test(x.textContent || ""));
    if (!b) return "sem criar pasta";
    b.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "PASTA-1");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"], button[value="salvar"]')?.click();
    return "ok";
  })()`);

  // ======================================================== 3. RENOMEAR PASTA
  console.log('\n  3. RENOMEAR A PASTA (menu da pasta -> dialogo -> Salvar)');
  r.renomearPasta = await medir(cdp, 'renomear', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const el = document.querySelector('.sidebar-pasta');
    if (!el) return "sem pasta";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /renomear pasta/i.test(x.textContent || ""));
    if (!b) return "sem renomear pasta";
    b.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "PASTA-RENOMEADA");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"], button[value="salvar"]')?.click();
    return "ok";
  })()`);

  // ============================================================ 4. O `x` (TIRAR)
  console.log('\n  4. TIRAR A PLAYLIST DA PASTA (o x do balao)');
  r.tirar = await medir(cdp, 'abrir o balao e clicar no x', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const p = document.querySelector('.sidebar-pasta');
    if (!p) return "sem pasta";
    p.click();
    await esperar(700);
    const b = document.querySelector('.balao-da-pasta-item .balao-da-pasta-tirar:not(.balao-da-pasta-mover)');
    if (!b) return "sem x";
    b.click();
    return "cliquei";
  })()`);

  // ============================================================ 5. O `->` (MOVER)
  console.log('\n  5. MOVER PARA OUTRA PASTA (o -> do balao)');
  r.mover = await medir(cdp, 'preparar 2 pastas e mover', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    // *criar uma 2.a pasta pelo menu — e' preciso haver para onde mover*
    const el = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
    if (!el) return "sem playlist solta para criar a 2.a pasta";
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
    await esperar(450);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /criar pasta/i.test(x.textContent || ""));
    if (!b) return "sem criar pasta";
    b.click();
    await esperar(700);
    const d = document.querySelector("#playlist-rename-dialog");
    const c = document.querySelector("#playlist-rename-input");
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
    setter.call(c, "PASTA-2");
    c.dispatchEvent(new Event("input", { bubbles: true }));
    await esperar(120);
    d.querySelector('button[type="submit"], button[value="salvar"]')?.click();
    await esperar(900);

    // *agora abrir o balao da 1.a pasta e usar o ->*
    const pasta = document.querySelectorAll('.sidebar-pasta')[0];
    if (!pasta) return "sem pasta";
    pasta.click();
    await esperar(700);
    const seta = document.querySelector('.balao-da-pasta-item .balao-da-pasta-mover');
    if (!seta) return "sem seta";
    seta.click();
    await esperar(600);
    const opc = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /PASTA-2/.test(x.textContent || ""));
    if (!opc) return "sem PASTA-2 no submenu";
    opc.click();
    return "movi para PASTA-2";
  })()`, { ms: 1200 });

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/PASTAS-APP-8-DIAGNOSTICO.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  await ev(cdp, 'o estado final', FOTO);

  // ============================================================== 6. RESUMO
  console.log('\n' + '='.repeat(92));
  console.log('  O RESUMO — o que GRAVA e NAO MOSTRA (o que obriga ao F5)');
  console.log('='.repeat(92));
  for (const [k, v] of Object.entries(r)) {
    console.log(`    ${k.padEnd(18)} ${v.veredito}`);
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
