/**
 * language: JavaScript (ESM) — a prova final: cada modo grava o que promete
 * file: sondas/a-prova-dos-modos.mjs
 *
 * ===========================================================================
 * O QUE FALTAVA, e como se prova sem inventar dados
 * ===========================================================================
 * *A decisao esta' provada por testes (`modo-de-download.test.js`, 10).* *Falta a
 * **ponta final**: *que o `downloadTrack` a respeite mesmo.*
 *
 * *A biblioteca tem **uma** faixa, ja' baixada — *e por isso as sondas anteriores
 * pararam em «sem faixa por baixar».*
 *
 * O METODO, e e' reversivel
 * =========================
 *   1. medir pasta e marcas ......... o estado de partida
 *   2. «Remover download» ........... liberta a faixa
 *   3. baixar em «SÓ NO CACHE» ...... ***o teste***
 *   4. ler as marcas ................ cache? local?
 *   5. baixar outra vez em «AMBOS» .. ***repoe o estado do senhor***
 *   6. confirmar .................... cache=SIM · local=SIM
 *
 * *Se um passo falhar, o 5 corre na mesma — *re-baixar em «ambos» e' o estado
 * original.*
 */

import fs from 'node:fs';
import path from 'node:path';

const PASTA = path.join(process.env.APPDATA || '', 'Roquetify', 'Downloads');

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 300 ? t.slice(0, 300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MARCA = `(() => {
  const linhas = [...document.querySelectorAll(".library-row, .track-row")];
  const l = linhas.find((x) => x.querySelector(".marca-do-download--nuvem, .marca-do-download--local"));
  if (!l) return "sem faixa marcada";
  return {
    nome: ((l.querySelector("strong") || {}).textContent || "").trim().slice(0, 24),
    cache: Boolean(l.querySelector(".marca-do-download--nuvem")),
    local: Boolean(l.querySelector(".marca-do-download--local")),
  };
})()`;

const CACHE_ENTRADAS = `(async () => {
  if (!globalThis.caches) return "sem CacheStorage";
  let t = 0;
  for (const n of await caches.keys()) t += (await (await caches.open(n)).keys()).length;
  return t;
})()`;

function ficheiros() {
  try { return fs.readdirSync(PASTA).filter((n) => /\.(m4a|mp3|webm|opus|ogg|mp4)$/i.test(n)); }
  catch { return []; }
}

/** *Escolhe um modo no menu da faixa (a primeira da biblioteca) e espera.* */
async function baixarCom(cdp, rotulo) {
  const r = await ev(cdp, `  menu -> «${rotulo}»`, `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const linha = document.querySelector(".library-row, .track-row");
    if (!linha) return "sem faixa na lista";
    const rc = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rc.left + 80), clientY: Math.round(rc.top + 12) }));
    await esperar(800);
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return "o menu nao abriu";
    const itens = [...menu.querySelectorAll('[role="menuitem"]')].map((b) => (b.textContent || "").trim());
    const b = [...menu.querySelectorAll('[role="menuitem"]')].find((x) => /${rotulo}/i.test(x.textContent || ""));
    if (!b) return { erro: "sem o item", itens: itens.filter((t) => /cache|local|download/i.test(t)) };
    b.click();
    await esperar(500);
    return { clicou: b.textContent.trim().slice(0, 40), modo: localStorage.getItem("roquetify:download-modo") };
  })()`);
  await espera(20000);
  return r;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' A PROVA DOS MODOS — e a reposicao no fim');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2600);

  // ---- 1. o estado de partida ----
  console.log('  1. ESTADO DE PARTIDA');
  const pasta0 = ficheiros();
  const marca0 = await ev(cdp, 'as marcas', MARCA);
  const cache0 = await ev(cdp, 'entradas no cache', CACHE_ENTRADAS);
  console.log(`  ficheiros na pasta: ${pasta0.length}  ${JSON.stringify(pasta0)}`);

  // ---- 2. remover o download ----
  console.log('\n  2. REMOVER O DOWNLOAD (liberta a faixa)');
  await ev(cdp, 'menu -> Remover download', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const linha = document.querySelector(".library-row, .track-row");
    if (!linha) return "sem faixa";
    const rc = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rc.left + 80), clientY: Math.round(rc.top + 12) }));
    await esperar(800);
    const b = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /Remover download/i.test(x.textContent || ""));
    if (!b) return "sem «Remover download»";
    b.click();
    await esperar(2500);
    return "removido";
  })()`);
  await espera(2000);
  await ev(cdp, 'as marcas depois de remover', MARCA);
  const pastaDepoisDeRemover = ficheiros();
  console.log(`  ficheiros na pasta: ${pastaDepoisDeRemover.length}  ${JSON.stringify(pastaDepoisDeRemover)}`);

  // ---- 3. baixar em «só no cache» ----
  console.log('\n  3. BAIXAR EM «SÓ NO CACHE»');
  await baixarCom(cdp, 'S[oó] no cache');
  const marcaCache = await ev(cdp, 'as marcas', MARCA);
  const pastaCache = ficheiros();
  const cacheDepois = await ev(cdp, 'entradas no cache', CACHE_ENTRADAS);

  console.log('\n  *** RESULTADO DO TESTE ***');
  console.log(`  marcas .......... cache=${marcaCache?.cache}  local=${marcaCache?.local}`);
  console.log(`  pasta .......... ${pastaCache.length} ficheiros (era ${pastaDepoisDeRemover.length})`);
  console.log(`  cache ........... ${cache0} -> ${cacheDepois}`);
  console.log(`  *** «só no cache» gravou arquivo? ${pastaCache.length > pastaDepoisDeRemover.length ? 'SIM — ERRADO' : 'NAO — CORRECTO'} ***`);

  // ---- 5. REPOR: baixar em «ambos» ----
  console.log('\n  5. REPOR — baixar em «AMBOS» (o estado do senhor)');
  // *primeiro removo, para o menu voltar a oferecer os modos*
  await ev(cdp, 'remover outra vez', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const linha = document.querySelector(".library-row, .track-row");
    if (!linha) return "sem faixa";
    const rc = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rc.left + 80), clientY: Math.round(rc.top + 12) }));
    await esperar(800);
    [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
      .find((x) => /Remover download/i.test(x.textContent || ""))?.click();
    await esperar(2500);
    return "ok";
  })()`);
  await espera(1500);
  await baixarCom(cdp, 'No cache e no local');
  const marcaFinal = await ev(cdp, 'as marcas FINAIS', MARCA);
  const pastaFinal = ficheiros();

  console.log('\n' + '='.repeat(96));
  console.log(' O VEREDICTO');
  console.log('='.repeat(96));
  console.log(`  «só no cache» ..... cache=${marcaCache?.cache}  local=${marcaCache?.local}`);
  console.log(`  arquivo novo em disco? ${pastaCache.length > pastaDepoisDeRemover.length ? 'SIM (errado)' : 'NAO (correcto)'}`);
  console.log(`  *** reposto? ....... cache=${marcaFinal?.cache}  local=${marcaFinal?.local} ***`);
  console.log(`  pasta final ....... ${pastaFinal.length} ficheiros`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
