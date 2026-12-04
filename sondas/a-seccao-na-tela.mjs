/**
 * language: JavaScript (ESM) — a TELA: a seccao «Vídeos do YouTube» aparece?
 * file: sondas/a-seccao-na-tela.mjs
 *
 * ===========================================================================
 * O ERRO DA SONDA ANTERIOR
 * ===========================================================================
 * *Ela lia `j.sections` da **resposta HTTP** e recebeu `0`.*
 *
 * ***Mas o `sections` e' montado NO CLIENTE*** — *`src/search.js:121`:*
 *
 *     const sections = Object.fromEntries(CATEGORY_ORDER.map((type) => {
 *       const items = ranked.filter((item) => item.type === type);
 *       return [type, { items: items.slice(0, 4), total: items.length }];
 *     }));
 *
 * *Logo a opcao C acontece **no `search.js`**, e como `videos` esta' no
 * `CATEGORY_LABELS`, ele **ja' cria** a seccao.*
 *
 * O que esta sonda mede, **no DOM** — *que e' o que o operador ve^:*
 *   1. com o botao desligado: procurar «Vídeos do YouTube» na tela
 *   2. clicar no botao, esperar a busca refazer
 *   3. e procurar outra vez
 *   4. e listar os TITULOS da seccao, com a duracao que aparece no cartao
 */

import fs from 'node:fs';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas.find((p) => (p.url || '').includes('41730')) || paginas[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 120000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 120000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *O que a tela mostra: as seccoes e os titulos.* */
const TELA = `(() => {
  const view = document.querySelector(".route-view:not([hidden])") || document.body;
  const headings = [...view.querySelectorAll("h2, h3, .section-heading h2, [class*=heading]")]
    .map((h) => (h.textContent || "").trim())
    .filter((t) => t && t.length < 60);
  // *a seccao de videos, se existir*
  const iVideos = headings.findIndex((t) => /Vídeos do YouTube/i.test(t));
  let videos = [];
  if (iVideos >= 0) {
    // *apanha o contentor da seccao: *sobe do titulo e le^ os cartoes*
    let sec = view.querySelectorAll("h2, h3")[iVideos];
    for (let i = 0; i < 4 && sec; i++) {
      const cartoes = [...sec.querySelectorAll("[class*=card], [class*=track], li")].slice(0, 6);
      const comTexto = cartoes.filter((c) => (c.textContent || "").trim().length > 12);
      if (comTexto.length) {
        videos = comTexto.map((c) => (c.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 60));
        break;
      }
      sec = sec.parentElement;
    }
  }
  return {
    titulos: headings.slice(0, 14),
    temVideos: iVideos >= 0,
    posicaoDeVideos: iVideos,
    totalDeTitulos: headings.length,
    videosNaTela: videos,
    botao: document.querySelector("#busca-expandida")?.getAttribute("aria-pressed"),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(96));
  console.log(' A SECCAO NA TELA');
  console.log('='.repeat(96) + '\n');

  // *1. desligar o botao e buscar*
  await ev(cdp, 'estado: desligado', `(() => { localStorage.setItem("roquetify:busca-expandida", "false"); location.hash = "#/search/lofi 3 horas estudo"; location.reload(); return "reload"; })()`);
  await espera(9000);
  let c = await conectar(9333);
  await c.enviar('Runtime.enable');
  await espera(2500);
  await ev(c, 'DESLIGADO — a tela', TELA);

  // *2. ligar e buscar outra vez*
  await ev(c, 'estado: ligado', `(() => { localStorage.setItem("roquetify:busca-expandida", "true"); location.reload(); return "reload"; })()`);
  await espera(9000);
  const c2 = await conectar(9333);
  await c2.enviar('Runtime.enable');
  await espera(2500);
  await ev(c2, 'LIGADO — a tela', TELA);

  const shot = await c2.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\seccao-videos.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(96));
  for (const x of [cdp, c, c2]) { try { x.ws.close(); } catch { /* ok */ } }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
