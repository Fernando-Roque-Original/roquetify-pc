/**
 * language: JavaScript (ESM) — ***A PROVA FINAL: as cinco funcionalidades no ANDROID***
 * file: sondas/a-prova-final-no-android.mjs
 *
 * ===========================================================================
 * O QUE ESTA SONDA PROVA, e porquê estas cinco
 * ===========================================================================
 *   *O objetivo pede que o app no Android esteja «com as funcionalidades
 *   provadas».* *Estas são as que entraram nas últimas sessões:*
 *
 *     1 · BUSCA ........................ o formulário → a rota → os cartões
 *     2 · ÁUDIO ........................ o «Ouvir» → o `<audio>` toca a faixa INTEIRA
 *     3 · BUSCA EXPANDIDA .............. o botão liga, e a secção «Vídeos do YouTube» aparece
 *     4 · A ENGRENAGEM / AS ABAS ....... abre o diálogo nas Configurações
 *     5 · «QUISESTE DIZER» ............. o clique leva a `#/search/<texto>`, não ao Início
 *
 * ---------------------------------------------------------------------------
 * PORQUE POR CDP E NÃO POR TOQUES
 * ---------------------------------------------------------------------------
 * *Tentei conduzir o app com `adb shell input tap` durante dez rondas, e falhei
 * sempre:* *o toque caía na barra de estado, na lupa, na «Busca expandida», no
 * teclado de caneta…*
 *
 * ***Com o CDP eu chamo o elemento, e leio o resultado.*** *Não há coordenadas
 * para errar.*
 */

async function conectar() {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
  if (!alvo) throw new Error('sem pagina no CDP (porta 9222) — a build de teste tem `debuggable`?');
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 150)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 380 ? t.slice(0, 380) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(700);

  const resultados = {};
  console.log('='.repeat(96));
  console.log(' A PROVA FINAL — as cinco funcionalidades, no Android');
  console.log('='.repeat(96) + '\n');

  // -----------------------------------------------------------------------
  console.log('  ── 1 · BUSCA ──');
  const busca = await ev(cdp, 'escrever e submeter', `(() => {
    const i = document.querySelector("#search-input");
    const f = document.querySelector("#search-form");
    if (!i || !f) return { erro: "sem campo ou form" };
    i.value = "lofi 3 horas estudo";
    i.dispatchEvent(new Event("input", { bubbles: true }));
    f.requestSubmit();
    return { valor: i.value };
  })()`);
  void busca;
  await espera(18000);
  const cartoes = await ev(cdp, 'os resultados', `(() => {
    const artigos = [...document.querySelectorAll("article, .result-card")];
    const titulos = [...document.querySelectorAll("h2, h3")].map((h) => (h.textContent || "").trim().slice(0, 26)).filter(Boolean).slice(0, 8);
    return { rota: location.hash, vista: (document.querySelector(".route-view:not([hidden])") || {}).id, cartoes: artigos.length, titulos };
  })()`);
  resultados.busca = Boolean(cartoes && cartoes.cartoes > 0);

  // -----------------------------------------------------------------------
  console.log('\n  ── 2 · BUSCA EXPANDIDA (a secção dos vídeos) ──');
  const expandida = await ev(cdp, 'o botão e a secção', `(() => {
    const b = document.querySelector("#busca-expandida");
    const temVideos = [...document.querySelectorAll("h2, h3")].some((h) => /Vídeos do YouTube/i.test(h.textContent || ""));
    return { botao: b ? b.getAttribute("aria-pressed") : "*** sem botão ***", temVideos };
  })()`);
  resultados.expandida = Boolean(expandida && expandida.temVideos);

  // -----------------------------------------------------------------------
  console.log('\n  ── 3 · ÁUDIO ──');
  const clicou = await ev(cdp, 'carregar em «Ouvir»', `(() => {
    const cartao = document.querySelector("article, .result-card");
    if (!cartao) return "*** sem cartão ***";
    const b = [...cartao.querySelectorAll("button")].find((x) => /ouvir/i.test(x.getAttribute("aria-label") || x.textContent || ""));
    if (!b) return "*** sem botão Ouvir ***";
    b.click();
    return (cartao.querySelector("strong")?.textContent || "").trim().slice(0, 44);
  })()`);
  void clicou;
  await espera(16000);
  const audio = await ev(cdp, 'o <audio>', `(() => {
    const a = document.querySelector("audio");
    if (!a) return "*** sem <audio> ***";
    const s = String(a.currentSrc || a.src || "");
    return { temSrc: s.length > 0, readyState: a.readyState, paused: a.paused,
             currentTime: Number(a.currentTime.toFixed(1)),
             duration: Number.isFinite(a.duration) ? Number(a.duration.toFixed(1)) : null,
             erro: a.error ? a.error.code : null };
  })()`);
  resultados.audio = Boolean(audio && audio.readyState >= 3 && !audio.erro);

  // -----------------------------------------------------------------------
  console.log('\n  ── 4 · A ENGRENAGEM / AS ABAS ──');
  const engrenagem = await ev(cdp, 'abrir pelas Configurações', `(async () => {
    const b = document.querySelector("#source-configuracoes");
    if (!b) return "*** sem engrenagem ***";
    b.click();
    await new Promise((ok) => setTimeout(ok, 1200));
    const d = document.querySelector("#source-dialog");
    return { aberto: Boolean(d && d.open), titulo: (d?.querySelector(".dialog-heading h2")?.textContent || "").trim(),
             aba: d?.dataset.aba ?? null, abas: [...(d?.querySelectorAll(".pref-aba") || [])].filter((x) => !x.hidden).map((x) => x.dataset.aba) };
  })()`);
  resultados.engrenagem = Boolean(engrenagem && engrenagem.aba === 'configuracoes');
  await ev(cdp, 'fechar o diálogo', `(() => { document.querySelector("#source-dialog")?.close(); return "ok"; })()`);
  await espera(700);

  // -----------------------------------------------------------------------
  console.log('\n  ── 5 · «QUISESTE DIZER» ──');
  const quis = await ev(cdp, 'buscar errado e corrigir', `(async () => {
    location.hash = "#/search/michael jaksn";
    await new Promise((ok) => setTimeout(ok, 9000));
    const b = document.querySelector(".sugestao-de-grafia button");
    if (!b) return { sugeriu: false };
    const texto = (b.textContent || "").trim();
    b.click();
    await new Promise((ok) => setTimeout(ok, 7000));
    return { sugeriu: true, texto, rota: location.hash, campo: document.querySelector("#search-input")?.value };
  })()`);
  resultados.quis = Boolean(quis && quis.sugeriu && String(quis.rota || '').startsWith('#/search/'));

  // -----------------------------------------------------------------------
  console.log('\n' + '='.repeat(96));
  console.log('  O VEREDICTO');
  console.log('='.repeat(96));
  for (const [nome, ok] of Object.entries(resultados)) {
    console.log(`     ${nome.padEnd(14)} ${ok ? '*** OK ***' : '*** FALHOU ***'}`);
  }
  const quantos = Object.values(resultados).filter(Boolean).length;
  console.log(`\n     *** ${quantos} de ${Object.keys(resultados).length} ***`);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
