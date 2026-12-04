/**
 * language: JavaScript (ESM) — os cartoes dos videos, SEM reload
 * file: sondas/os-cartoes-sem-reload.mjs
 *
 * ===========================================================================
 * PORQUE A SONDA ANTERIOR PENDUROU
 * ===========================================================================
 * *Ela fazia `location.reload()` a meio* — *e o reload **corta a ligacao CDP**,
 * *logo o `Runtime.evaluate` seguinte fica a' espera para sempre.*
 *
 * ***Esta nao recarrega nada.*** *Usa o app como esta':*
 *   - se o botao estiver desligado, **clica** nele (o `app.js` recarrega sozinho,
 *     e a sonda espera e **reconecta**)
 *   - depois le^ os cartoes da seccao «Vídeos do YouTube»
 *   - e tira o print com a seccao no topo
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 20000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 20000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const LER = `(() => {
  const view = document.querySelector(".route-view:not([hidden])") || document.body;
  const titulos = [...view.querySelectorAll("h2, h3")];
  const h = titulos.find((x) => /Vídeos do YouTube/i.test(x.textContent || ""));
  if (!h) return { achou: false, botao: document.querySelector("#busca-expandida")?.getAttribute("aria-pressed") };
  const sec = h.closest("section") || h.parentElement?.parentElement;
  if (!sec) return { achou: false, motivo: "sem <section>" };
  const cartoes = [...sec.querySelectorAll("article")];
  return {
    achou: true,
    botao: document.querySelector("#busca-expandida")?.getAttribute("aria-pressed"),
    quantos: cartoes.length,
    cartoes: cartoes.slice(0, 6).map((c) => ({
      titulo: (c.querySelector("strong")?.textContent || "").trim().slice(0, 48),
      meta: (c.querySelector(".card-copy span")?.textContent || "").trim().slice(0, 56),
      botoes: [...c.querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim()).filter(Boolean).slice(0, 3),
    })),
  };
})()`;

async function main() {
  let cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(96));
  console.log(' OS CARTOES DOS VIDEOS');
  console.log('='.repeat(96) + '\n');

  // *garantir que estamos numa busca*
  await ev(cdp, 'ir para a busca', `(() => { location.hash = "#/search/lofi 3 horas estudo"; return "ok"; })()`);
  await espera(6000);

  let r = await ev(cdp, 'estado actual', LER);
  void r;

  // *se o botao estiver desligado, clicar nele (o app recarrega sozinho)*
  const ligado = await ev(cdp, 'o botao esta ligado?', `(() => document.querySelector("#busca-expandida")?.getAttribute("aria-pressed"))()`);
  if (ligado !== "true") {
    console.log('\n  ── o botão está DESLIGADO — vou clicar (o app recarrega) ──');
    await ev(cdp, 'clicar', `(() => { document.querySelector("#busca-expandida")?.click(); return "clicado"; })()`);
    await espera(9000);
    cdp = await conectar(9333);
    await cdp.enviar('Page.enable');
    await cdp.enviar('Runtime.enable');
    await espera(3000);
    await ev(cdp, 'ir para a busca', `(() => { location.hash = "#/search/lofi 3 horas estudo"; return "ok"; })()`);
    await espera(6000);
  }

  const fim = await ev(cdp, 'os cartoes', LER);
  if (!fim || !fim.achou) {
    console.log(`  *** a seccao nao foi encontrada *** (botao=${fim?.botao})`);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log(`\n  botão ............. aria-pressed = ***${fim.botao}***`);
  console.log(`  cartões ........... ***${fim.quantos}***\n`);
  for (const c of fim.cartoes) {
    const marca = /\d:\d\d(:\d\d)?/.test(c.meta) ? '***' : ' ';
    console.log(`  ${marca} ${String(c.titulo).padEnd(48)} | ${String(c.meta).padEnd(56)} | [${c.botoes.join(', ')}]`);
  }

  await ev(cdp, 'rolar até à secção', `(() => {
    const view = document.querySelector(".route-view:not([hidden])") || document.body;
    const h = [...view.querySelectorAll("h2, h3")].find((x) => /Vídeos do YouTube/i.test(x.textContent || ""));
    h?.scrollIntoView({ block: "start" });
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
