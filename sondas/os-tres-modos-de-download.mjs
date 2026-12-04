/**
 * language: JavaScript (ESM) — os tres modos de download, medidos no app
 * file: sondas/os-tres-modos-de-download.mjs
 *
 * ===========================================================================
 * O QUE SE PROVA
 * ===========================================================================
 * *O operador:* ***«nao tem como selecionar se eu quero baixar a musica
 * exclusivamente no cache ou no local… adicionar essa opção».***
 *
 * *MEDIDO antes: o `downloadTrack` gravava **sempre os dois**.*
 *
 * *Agora ha' tres modos, e o menu da faixa mostra-os. O que se mede:*
 *
 *   1. o menu mostra **tres** itens de download, com o `✓` no modo guardado
 *   2. escolher «só no cache» grava `roquetify:download-modo = "cache"`
 *   3. e **nao** grava arquivo em disco *(a pasta Download nao cresce)*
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
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 380 ? t.slice(0, 380) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

function ficheirosNaPasta() {
  try {
    return fs.readdirSync(PASTA_DOWNLOADS).filter((n) => /\.(m4a|mp3|webm|opus|ogg|mp4)$/i.test(n));
  } catch { return []; }
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' OS TRES MODOS DE DOWNLOAD');
  console.log('='.repeat(98) + '\n');

  // ---- 1. o menu ----
  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2200);
  await ev(cdp, 'abrir o menu de uma faixa', `(() => {
    const linha = document.querySelector(".library-row, .track-row, [data-item-id]");
    if (!linha) return "sem faixa";
    const r = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 80), clientY: Math.round(r.top + 12) }));
    return "ok";
  })()`);
  await espera(900);

  await ev(cdp, '1. OS ITENS DE DOWNLOAD no menu', `(() => {
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return "o menu nao abriu";
    const itens = [...menu.querySelectorAll('[role="menuitem"]')].map((b) => (b.textContent || "").trim());
    return {
      todos: itens,
      deDownload: itens.filter((t) => /cache|local|Downloads/i.test(t)),
      marcado: itens.filter((t) => t.startsWith("✓")),
    };
  })()`);

  // *fecha o menu*
  await ev(cdp, 'fechar o menu', `document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); "ok"`);
  await espera(500);

  // ---- 2. escolher «só no cache» ----
  console.log('\n  2. ESCOLHER «SÓ NO CACHE» E MEDIR O ARMAZEM');
  const antes = ficheirosNaPasta();
  console.log(`  ficheiros na pasta ANTES: ${antes.length}`);

  await ev(cdp, 'escolher «só no cache»', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const linha = document.querySelector(".library-row, .track-row, [data-item-id]");
    if (!linha) return "sem faixa";
    const r = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(r.left + 80), clientY: Math.round(r.top + 12) }));
    await esperar(800);
    const menu = document.querySelector("#track-context-menu");
    const b = [...menu.querySelectorAll('[role="menuitem"]')].find((x) => /S[oó] no cache/i.test(x.textContent || ""));
    if (!b) return "sem item «só no cache»";
    b.click();
    await esperar(600);
    return {
      clicou: true,
      modoGuardado: localStorage.getItem("roquetify:download-modo"),
    };
  })()`);

  // *espera o download terminar*
  console.log('  a esperar o download…');
  await espera(12000);

  // ---- 3. o resultado ----
  const depois = ficheirosNaPasta();
  console.log(`  ficheiros na pasta DEPOIS: ${depois.length}`);
  const novos = depois.filter((n) => !antes.includes(n));
  console.log(`  *** novos arquivos em disco: ${novos.length} ***  ${JSON.stringify(novos.slice(0, 3))}`);

  await ev(cdp, 'o modo guardado', `localStorage.getItem("roquetify:download-modo")`);
  await ev(cdp, 'a faixa ficou baixada? (cache)', `(() => {
    const b = document.querySelector('.library-row .download-mark, .library-row [data-download], .library-row strong');
    return { nota: "ver no DOM", exemplo: b ? (b.textContent || "").slice(0, 30) : null };
  })()`);

  console.log('\n' + '='.repeat(98));
  console.log(' O VEREDICTO');
  console.log('='.repeat(98));
  console.log(`  o menu mostra ${3} modos? ......... ver acima`);
  console.log(`  o modo «cache» foi guardado? ..... ver acima`);
  console.log(`  *** gravou arquivo em disco? ...... ${novos.length === 0 ? 'NAO — correcto para «só cache»' : 'SIM — errado'} ***`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
