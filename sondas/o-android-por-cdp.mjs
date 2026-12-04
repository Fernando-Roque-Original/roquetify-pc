/**
 * language: JavaScript (ESM) — o app no ANDROID, medido por CDP (não por toques)
 * file: sondas/o-android-por-cdp.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * *Durante dez rondas eu tentei conduzir o app no emulador com
 * `adb shell input tap`* — *toques a coordenadas que eu **adivinhava** a partir
 * de um screenshot.*
 *
 * ***E falhei quatro vezes seguidas:***
 *
 *     o toque caiu na barra de estado   (topbar cortada)
 *     o toque caiu na «Busca expandida» (o campo não está na topbar do celular)
 *     o toque caiu na lupa              (que é decorativa)
 *     e o teclado de caneta abriu por cima
 *
 * ***A cura não foi outro toque: foi ligar o CDP ao WebView do Android.***
 * *Com `adb forward tcp:9222 localabstract:webview_devtools_remote_<pid>`, o app
 * passa a ser conduzido **por JavaScript**, no elemento certo.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA MEDE
 * ---------------------------------------------------------------------------
 *   1. onde está o `#search-input` — *e se é visível no telemóvel*
 *   2. escrever «lofi» e submeter o form
 *   3. esperar e ler **quantos cartões** apareceram
 *   4. e, se houver, o primeiro cartão tocável
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas[0];
  if (!alvo) throw new Error('sem pagina no CDP do Android');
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9222);
  await cdp.enviar('Runtime.enable');
  await espera(800);

  console.log('='.repeat(98));
  console.log(' O APP NO ANDROID — medido por CDP');
  console.log('='.repeat(98) + '\n');
  console.log(`  alvo: ${cdp.alvo.url}\n`);

  await ev(cdp, '1. o campo de busca', `(() => {
    const i = document.querySelector("#search-input");
    if (!i) return "*** sem #search-input ***";
    const r = i.getBoundingClientRect();
    const c = getComputedStyle(i);
    return {
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      visivel: r.width > 4 && r.height > 4 && c.visibility !== "hidden" && c.display !== "none",
      display: c.display, visibility: c.visibility,
      janela: { w: innerWidth, h: innerHeight },
    };
  })()`);

  await ev(cdp, '2. escrever e submeter', `(() => {
    const i = document.querySelector("#search-input");
    if (!i) return "*** sem campo ***";
    i.value = "lofi";
    i.dispatchEvent(new Event("input", { bubbles: true }));
    const f = document.querySelector("#search-form");
    if (f) f.requestSubmit(); else location.hash = "#/search/lofi";
    return { rota: location.hash, valor: i.value };
  })()`);
  await espera(15000);

  await ev(cdp, '3. os resultados', `(() => {
    const v = document.querySelector(".route-view:not([hidden])");
    const cartoes = [...document.querySelectorAll("article, .result-card")];
    const titulos = [...document.querySelectorAll("h2, h3")].map((h) => (h.textContent || "").trim().slice(0, 30)).filter(Boolean).slice(0, 6);
    return {
      rota: location.hash,
      vista: v?.id ?? null,
      cartoes: cartoes.length,
      titulos,
      primeiro: cartoes[0] ? (cartoes[0].querySelector("strong")?.textContent || "").trim().slice(0, 50) : null,
      botoes: cartoes[0] ? [...cartoes[0].querySelectorAll("button")].map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim()).slice(0, 4) : [],
    };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
