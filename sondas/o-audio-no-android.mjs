/**
 * language: JavaScript (ESM) — o ÁUDIO no Android: «Ouvir» e ler o `<audio>`
 * file: sondas/o-audio-no-android.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' PROVADO NO ANDROID (por CDP, sem um toque)
 * ===========================================================================
 *     o APK instala, assina e arranca
 *     o WebView fala com o `server.mjs` (`adb reverse`)
 *     a busca devolveu ***32 cartoes***, com as seccoes e os botoes «Ouvir»/«Fila»
 *
 * ***E encontrou-se um defeito real:*** *o `#search-input` mede **4 px** de
 * largura no telemovel — *encolhido, nao escondido.*
 *
 * ---------------------------------------------------------------------------
 * O QUE FALTA: O ÁUDIO
 * ---------------------------------------------------------------------------
 * *E' a ultima funcionalidade sem prova.* *Esta sonda:*
 *
 *   1. carrega em «Ouvir» do primeiro cartao — *por JavaScript, no elemento certo*
 *   2. espera o resolvedor (a cascata do YouTube pode levar 10 s)
 *   3. e le^ o `<audio>`: `src`, `readyState`, `currentTime`, `duration`, e o `error`
 *
 * *Um `src` de `blob:` ou `http://127.0.0.1:4173/api/...` prova que o audio
 * entrou; *`readyState >= 3` prova que ele **pode tocar**.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const AUDIO = `(() => {
  const a = document.querySelector("audio");
  if (!a) return "*** sem <audio> no documento ***";
  const s = String(a.currentSrc || a.src || "");
  return {
    temSrc: s.length > 0,
    src: s.slice(0, 70),
    tipo: s.startsWith("blob:") ? "blob" : s.startsWith("http") ? "http" : s ? "outro" : "-",
    readyState: a.readyState,
    networkState: a.networkState,
    paused: a.paused,
    currentTime: Number(a.currentTime.toFixed(2)),
    duration: Number.isFinite(a.duration) ? Number(a.duration.toFixed(1)) : null,
    erro: a.error ? { codigo: a.error.code, mensagem: a.error.message } : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9222);
  await cdp.enviar('Runtime.enable');
  await espera(800);

  console.log('='.repeat(98));
  console.log(' O ÁUDIO NO ANDROID');
  console.log('='.repeat(98) + '\n');

  console.log('  ── antes ──');
  await ev(cdp, 'o <audio>', AUDIO);

  console.log('\n  ── carregar em «Ouvir» do primeiro cartão ──');
  const clique = await ev(cdp, 'o clique', `(() => {
    const cartao = document.querySelector("article, .result-card");
    if (!cartao) return "*** sem cartão ***";
    const b = [...cartao.querySelectorAll("button")]
      .find((x) => /ouvir/i.test(x.getAttribute("aria-label") || x.textContent || ""));
    if (!b) return "*** sem botão Ouvir ***";
    const titulo = (cartao.querySelector("strong")?.textContent || "").trim().slice(0, 50);
    b.click();
    return { clicou: "Ouvir", titulo };
  })()`);
  void clique;

  for (const s of [4, 6, 10, 15]) {
    await espera(s * 1000);
    console.log(`\n  ── +${s}s ──`);
    await ev(cdp, 'o <audio>', AUDIO);
  }

  await ev(cdp, 'o que está a tocar', `(() => {
    const t = document.querySelector(".now-playing, #now-playing, .player-title, [data-now-playing]");
    const texto = (document.querySelector(".player-title, .now-playing strong, .track-title")?.textContent || "").trim();
    return { texto: texto.slice(0, 60) || null, barra: (document.querySelector(".player-time, #current-time")?.textContent || "").trim() || null };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
