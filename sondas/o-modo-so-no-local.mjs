/**
 * language: JavaScript (ESM) — o modo «só no local» grava o arquivo e NAO o cache
 * file: sondas/o-modo-so-no-local.mjs
 *
 * ===========================================================================
 * O CASO COM CONSEQUENCIA
 * ===========================================================================
 * *«Só no cache» ja' foi medido: o modo ficou guardado e **nenhum arquivo novo
 * apareceu em disco** — *o correcto.*
 *
 * *Falta o **«só no local»**, que e' o que tem custo:*
 *
 *     grava o arquivo ................. SIM
 *     grava o cache ................... *** NAO ***
 *     e por isso ...................... a faixa NAO toca sem rede
 *
 * *Como se prova o «nao gravou o cache»:* *pelo **CacheStorage** — *a contagem
 * antes e depois, na mesma origem.*
 */

import fs from 'node:fs';
import path from 'node:path';

const PASTA_DOWNLOADS = path.join(process.env.APPDATA || '', 'Roquetify', 'Downloads');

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
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 300 ? t.slice(0, 300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const O_CACHE = `(async () => {
  if (!globalThis.caches) return "sem CacheStorage";
  const nomes = await caches.keys();
  let total = 0;
  for (const n of nomes) {
    const c = await caches.open(n);
    const k = await c.keys();
    total += k.length;
  }
  return { caches: nomes, entradas: total };
})()`;

function ficheiros() {
  try { return fs.readdirSync(PASTA_DOWNLOADS).filter((n) => /\.(m4a|mp3|webm|opus|ogg|mp4)$/i.test(n)); }
  catch { return []; }
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O MODO «SÓ NO LOCAL» — grava o arquivo e NAO o cache');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2200);

  const cacheAntes = await ev(cdp, 'o CACHE antes', O_CACHE);
  const discoAntes = ficheiros();
  console.log(`  ficheiros em disco antes: ${discoAntes.length}`);

  // ---- escolher «só no local» numa faixa que NAO esteja baixada ----
  await ev(cdp, 'escolher «só no local»', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    // *uma faixa que ainda nao esteja baixada — *procuro pelo menu*
    const linhas = [...document.querySelectorAll(".library-row, .track-row")];
    if (!linhas.length) return "sem faixas";
    const linha = linhas[0];
    const r = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 80), clientY: Math.round(r.top + 12) }));
    await esperar(800);
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return "o menu nao abriu";
    const b = [...menu.querySelectorAll('[role="menuitem"]')].find((x) => /S[oó] no local/i.test(x.textContent || ""));
    if (!b) return "sem item «só no local» (a faixa ja' esta' baixada?)";
    b.click();
    await esperar(600);
    return { clicou: true, modo: localStorage.getItem("roquetify:download-modo") };
  })()`);

  console.log('  a esperar o download (25 s)…');
  await espera(25000);

  const cacheDepois = await ev(cdp, 'o CACHE depois', O_CACHE);
  const discoDepois = ficheiros();
  const novos = discoDepois.filter((n) => !discoAntes.includes(n));
  console.log(`  ficheiros em disco depois: ${discoDepois.length}`);
  console.log(`  *** novos em disco: ${novos.length} *** ${JSON.stringify(novos.slice(0, 3))}`);

  // ---- o veredicto ----
  console.log('\n' + '='.repeat(98));
  console.log(' O VEREDICTO — «só no local»');
  console.log('='.repeat(98));
  const cAntes = cacheAntes?.entradas ?? '?';
  const cDepois = cacheDepois?.entradas ?? '?';
  console.log(`  entradas no cache antes ..... ${cAntes}`);
  console.log(`  entradas no cache depois .... ${cDepois}`);
  console.log(`  *** o cache cresceu? ........ ${cDepois > cAntes ? 'SIM (errado para «só local»)' : 'NAO — correcto'} ***`);
  console.log(`  *** gravou arquivo? ......... ${novos.length ? 'SIM — correcto' : 'NAO (ver o aviso do app)'} ***`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
