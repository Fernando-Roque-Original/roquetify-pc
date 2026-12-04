/**
 * language: JavaScript (ESM) — a secção dos vídeos, com os cartões e as durações
 * file: sondas/a-seccao-com-os-cartoes.mjs
 *
 * ===========================================================================
 * O QUE FALTA VER
 * ===========================================================================
 * *Ja' esta' provado:*
 *     o botao existe, liga/desliga, e fica com a cor do destaque
 *     a seccao «Vídeos do YouTube» existe e tem 19 itens
 *     o chip «Vídeos do YouTube» aparece na barra de filtros
 *
 * ***Falta ver os CARTOES — *o titulo, o canal, e a duracao no formato «1:05:31».***
 *
 * O que esta sonda faz:
 *   1. garante o botao LIGADO e a busca feita
 *   2. localiza a seccao «Vídeos do YouTube» no DOM
 *   3. le^ os cartoes dela: titulo, subtitulo (canal · duracao)
 *   4. rola ate' ela e tira o print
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  let cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' A SECCAO DOS VIDEOS — os cartoes');
  console.log('='.repeat(96) + '\n');

  // *1. ligar e buscar*
  await ev(cdp, 'ligar e buscar', `(() => {
    localStorage.setItem("roquetify:busca-expandida", "true");
    location.hash = "#/search/lofi 3 horas estudo";
    location.reload();
    return "reload";
  })()`);
  await espera(10000);
  cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(3000);

  // *2. ler a seccao*
  const r = await ev(cdp, 'a seccao e os cartoes', `(() => {
    const view = document.querySelector(".route-view:not([hidden])") || document.body;
    const titulos = [...view.querySelectorAll("h2, h3")];
    const alvo = titulos.find((h) => /Vídeos do YouTube/i.test(h.textContent || ""));
    if (!alvo) return { achou: false, botao: document.querySelector("#busca-expandida")?.getAttribute("aria-pressed") };
    // *a seccao e' o <section class="result-section"> que contem o titulo*
    const sec = alvo.closest("section") || alvo.parentElement.parentElement;
    const cartoes = [...sec.querySelectorAll("article, .result-card, li")];
    const lidos = cartoes.slice(0, 8).map((c) => {
      const t = c.querySelector("strong")?.textContent?.trim() ?? "";
      const m = c.querySelector(".card-copy span, span")?.textContent?.trim() ?? "";
      const botoes = [...c.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") || b.title || b.textContent?.trim()).filter(Boolean).slice(0, 3);
      return { titulo: t.slice(0, 52), meta: m.slice(0, 52), botoes };
    });
    return {
      achou: true,
      botao: document.querySelector("#busca-expandida")?.getAttribute("aria-pressed"),
      quantosCartoes: cartoes.length,
      cartoes: lidos,
    };
  })()`);

  if (!r || !r.achou) {
    console.log(`  *** a seccao nao foi encontrada *** (botao=${r?.botao})`);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log(`  botão ................. aria-pressed = ***${r.botao}***`);
  console.log(`  cartões na secção ...... ***${r.quantosCartoes}***\n`);
  for (const c of r.cartoes) {
    console.log(`   · ${String(c.titulo).padEnd(52)} | ${String(c.meta).padEnd(52)} | [${c.botoes.join(', ')}]`);
  }

  // *3. rolar ate' a seccao e tirar o print*
  await ev(cdp, 'rolar até à secção', `(() => {
    const view = document.querySelector(".route-view:not([hidden])") || document.body;
    const h = [...view.querySelectorAll("h2, h3")].find((x) => /Vídeos do YouTube/i.test(x.textContent || ""));
    if (!h) return "sem titulo";
    h.scrollIntoView({ block: "start" });
    return "ok";
  })()`);
  await espera(900);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\videos-com-duracao.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
