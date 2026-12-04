/**
 * language: JavaScript (ESM) — o modo escolhido muda MESMO o que e' gravado?
 * file: sondas/o-modo-muda-o-que-e-gravado.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e como se responde sem duvida
 * ===========================================================================
 * *As Preferencias ja' guardam o modo, e o menu da faixa passou a ter os tres
 * verbos.* *Falta a prova que importa:*
 *
 *     modo «cache» -> o CACHE cresce e a PASTA nao
 *     modo «local» -> a PASTA cresce e o CACHE nao
 *
 * *As duas marcas da interface (`marca-do-download--nuvem` = «cache»,
 * `--local` = «local») sao a leitura directa do que o app **sabe** que gravou.*
 * ***Mas elas nao provam o disco — *por isso a pasta e' medida a' parte, do lado
 * do host.***
 *
 * *Escolhe-se uma faixa **sem** as duas marcas, e mede-se tres coisas:*
 *   *as marcas antes e depois · as entradas do `CacheStorage` · os ficheiros na pasta*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 320 ? t.slice(0, 320) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const O_CACHE = `(async () => {
  if (!globalThis.caches) return "sem CacheStorage";
  const nomes = await caches.keys();
  let t = 0;
  for (const n of nomes) t += (await (await caches.open(n)).keys()).length;
  return t;
})()`;

/** *As duas marcas de UMA faixa na biblioteca.* */
const AS_MARCAS = (nome) => `(() => {
  const alvo = ${JSON.stringify(nome)}.toLowerCase().slice(0, 18);
  const linhas = [...document.querySelectorAll(".library-row, .track-row")];
  const l = linhas.find((x) => (x.innerText || "").toLowerCase().includes(alvo));
  if (!l) return "faixa nao esta' na lista";
  return {
    nome: (l.querySelector("strong") || {}).textContent?.slice(0, 24),
    cache: Boolean(l.querySelector(".marca-do-download--nuvem")),
    local: Boolean(l.querySelector(".marca-do-download--local")),
  };
})()`;

function ficheiros() {
  try { return fs.readdirSync(PASTA_DOWNLOADS).filter((n) => /\.(m4a|mp3|webm|opus|ogg|mp4)$/i.test(n)); }
  catch { return []; }
}

async function testarModo(cdp, modo, rotulo) {
  console.log(`\n  ── modo «${modo}» ──`);
  const cache0 = await ev(cdp, '  cache (entradas)', O_CACHE);
  const disco0 = ficheiros();
  console.log(`  disco (ficheiros) ............... ${disco0.length}`);

  const r = await ev(cdp, '  escolher e baixar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    localStorage.setItem("roquetify:download-modo", JSON.stringify(${JSON.stringify(modo)}));
    // *uma faixa SEM marca de downloads, para o menu mostrar os modos*
    const linhas = [...document.querySelectorAll(".library-row, .track-row")]
      .filter((l) => !l.querySelector(".marca-do-download--nuvem") && !l.querySelector(".marca-do-download--local"));
    if (!linhas.length) return "sem faixa por baixar";
    const linha = linhas[0];
    const nome = (linha.querySelector("strong") || {}).textContent || "";
    const rc = linha.getBoundingClientRect();
    linha.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window,
      clientX: Math.round(rc.left + 80), clientY: Math.round(rc.top + 12) }));
    await esperar(800);
    const menu = document.querySelector("#track-context-menu");
    if (!menu || menu.hidden) return "o menu nao abriu";
    const itens = [...menu.querySelectorAll('[role="menuitem"]')].map((b) => (b.textContent || "").trim());
    const alvo = itens.find((t) => /${rotulo}/i.test(t));
    const b = [...menu.querySelectorAll('[role="menuitem"]')].find((x) => /${rotulo}/i.test(x.textContent || ""));
    if (!b) return { erro: "sem o item", itens: itens.filter((t) => /cache|local/i.test(t)) };
    b.click();
    return { nome: nome.slice(0, 22), clicou: alvo };
  })()`);

  console.log('  a esperar o download (22 s)…');
  await espera(22000);

  const cache1 = await ev(cdp, '  cache (entradas) depois', O_CACHE);
  const disco1 = ficheiros();
  const novos = disco1.filter((n) => !disco0.includes(n));
  const marca = r?.nome ? await ev(cdp, '  as marcas da faixa', AS_MARCAS(r.nome)) : null;

  console.log(`  disco depois .................... ${disco1.length}  (novos: ${novos.length})`);
  console.log(`  *** cache: ${cache0} -> ${cache1} ${cache1 > cache0 ? '(cresceu)' : '(nao cresceu)'} ***`);
  console.log(`  *** disco: ${novos.length ? 'gravou ' + JSON.stringify(novos.slice(0, 2)) : 'nao gravou'} ***`);
  if (marca && typeof marca === 'object') {
    console.log(`  *** marcas: cache=${marca.cache} local=${marca.local} ***`);
  }
  return { cacheCresceu: cache1 > cache0, gravou: novos.length > 0, marca };
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O MODO MUDA O QUE E GRAVADO?');
  console.log('='.repeat(98));

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2500);

  const cache = await testarModo(cdp, 'cache', 'S[oó] no cache');
  const local = await testarModo(cdp, 'local', 'S[oó] no local');

  console.log('\n' + '='.repeat(98));
  console.log(' O VEREDICTO');
  console.log('='.repeat(98));
  console.log(`  «só no cache» ... cache cresceu: ${cache?.cacheCresceu} · gravou arquivo: ${cache?.gravou}   ${cache?.cacheCresceu && !cache?.gravou ? '<<< CORRECTO' : '<<< VER'}`);
  console.log(`  «só no local» ... cache cresceu: ${local?.cacheCresceu} · gravou arquivo: ${local?.gravou}   ${!local?.cacheCresceu && local?.gravou ? '<<< CORRECTO' : '<<< VER'}`);

  // *repor a omissao*
  await ev(cdp, 'repor «ambos»', `localStorage.setItem("roquetify:download-modo", JSON.stringify("ambos")); localStorage.getItem("roquetify:download-modo")`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
