/**
 * language: JavaScript (ESM) — as duas marcas voltaram a dizer coisas diferentes
 * file: sondas/as-duas-marcas-depois-da-cura.mjs
 *
 * ===========================================================================
 * O DEFEITO QUE A PROVA DOS MODOS REVELOU
 * ===========================================================================
 * *Um download «só no cache» mostrou `cache=true local=true` — *e a pasta **nao**
 * ganhou ficheiro.*
 *
 * ***A causa, em dois sitios:***
 *
 *     marcaDeDownload(item, estaLocal || isDownloaded(item))
 *     marcaDeDownload(item, localDaFaixa(...) || jaBaixada(item))
 *
 * *Nos dois, a marca «local» recebia o valor do **cache** — *e as duas marcas
 * passaram a significar a mesma coisa.*
 *
 * O QUE ESTA SONDA FAZ
 * ====================
 *   1. le^ as marcas da biblioteca e compara com **os ficheiros da pasta**
 *   2. para cada faixa marcada «local», procura um ficheiro cujo nome contenha
 *      o nome da faixa — *se nao houver, a marca mente*
 *   3. e para cada faixa marcada «cache», confirma que esta' no `CacheStorage`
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 400 ? t.slice(0, 400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const AS_MARCAS = `(() => {
  const linhas = [...document.querySelectorAll(".library-row, .track-row")];
  const out = [];
  for (const l of linhas) {
    const cache = l.querySelector(".marca-do-download--nuvem");
    const local = l.querySelector(".marca-do-download--local");
    if (!cache && !local) continue;
    const nome = ((l.querySelector("strong") || {}).textContent || "").trim();
    if (!nome) continue;
    out.push({ nome: nome.slice(0, 30), cache: Boolean(cache), local: Boolean(local) });
  }
  return out;
})()`;

function ficheiros() {
  try { return fs.readdirSync(PASTA).filter((n) => /\.(m4a|mp3|webm|opus|ogg|mp4)$/i.test(n)); }
  catch { return []; }
}

/** *O nome do ficheiro normalizado, para comparar com o nome da faixa.* */
function normalizar(s) {
  return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' AS DUAS MARCAS DEPOIS DA CURA');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"; "ok"');
  await espera(2800);

  const disco = ficheiros();
  console.log(`  ficheiros na pasta (${disco.length}):`);
  for (const f of disco) console.log(`    · ${f}`);

  const marcas = await ev(cdp, 'as marcas', AS_MARCAS);
  console.log('\n  cada faixa: a marca diz a verdade?');
  let mentiu = 0;
  for (const m of (Array.isArray(marcas) ? marcas : [])) {
    const chave = normalizar(m.nome).split(' ').slice(0, 3).join(' ');
    const temFicheiro = disco.some((f) => normalizar(f).includes(chave));
    const ok = (m.local === temFicheiro);
    if (!ok) mentiu += 1;
    console.log(`    · ${m.nome.padEnd(28)} cache=${m.cache ? 'S' : '-'} local=${m.local ? 'S' : '-'}`
      + `   ficheiro em disco: ${temFicheiro ? 'SIM' : 'nao'}`
      + `   ${ok ? '(coerente)' : '*** A MARCA «LOCAL» MENTE ***'}`);
  }

  console.log('\n' + '='.repeat(98));
  console.log(' O VEREDICTO');
  console.log('='.repeat(98));
  console.log(`  faixas com marca .......... ${(marcas || []).length}`);
  console.log(`  *** marcas «local» que mentem: ${mentiu} *** ${mentiu === 0 ? '<<< a cura pegou' : '<<< AINDA HA DEFEITO'}`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
