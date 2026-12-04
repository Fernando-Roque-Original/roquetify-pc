/**
 * language: JavaScript (ESM) — a prova da BUSCA EXPANDIDA no Android
 * file: sondas/a-prova-da-busca-expandida.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE, sozinha
 * ===========================================================================
 * *Na prova final (`a-prova-final-no-android.mjs`) a busca expandida **falhou**:*
 *
 *     o botão ....... `aria-pressed: ***false***`
 *     a secção ...... ***sem*** «Vídeos do YouTube»
 *
 * ***Mas não é um defeito do app:*** *eu tinha corrido `pm clear` antes, e isso
 * **apaga o `localStorage`** — *logo o botão voltou ao estado **desligado**, que
 * é o estado inicial de quem instala o app.*
 *
 * *A prova correcta tem de **ligar** o botão primeiro* — *e é o que esta sonda faz.*
 *
 * ---------------------------------------------------------------------------
 * O CUIDADO QUE ISTO EXIGE
 * ---------------------------------------------------------------------------
 * *O clique na «Busca expandida» faz `location.reload()` (`app.js`).* *O reload
 * **corta o WebSocket do CDP** — *é o mesmo defeito que já me pendurou uma sonda
 * neste projecto.*
 *
 * *Logo:*
 *   1. clico
 *   2. **não espero pelo mesmo socket** — *espero, e **reconecto***
 *   3. e só depois busco
 */

async function conectar(tentativa = 1) {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
  if (!alvo) throw new Error('sem pagina no CDP');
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo, tentativa };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 380 ? t.slice(0, 380) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  let cdp = await conectar();
  await cdp.enviar('Runtime.enable');
  await espera(600);

  console.log('='.repeat(92));
  console.log(' A BUSCA EXPANDIDA NO ANDROID — do zero, como quem instala');
  console.log('='.repeat(92) + '\n');

  // -----------------------------------------------------------------------
  console.log('  ── 1 · o estado inicial ──');
  const antes = await ev(cdp, 'o botão', `(() => {
    const b = document.querySelector("#busca-expandida");
    return { existe: Boolean(b), ariaPressed: b?.getAttribute("aria-pressed"),
             localStorage: localStorage.getItem("roquetify:busca-expandida") };
  })()`);
  void antes;

  // -----------------------------------------------------------------------
  console.log('\n  ── 2 · clicar (isto faz `location.reload()`) ──');
  await ev(cdp, 'clicar', `(() => {
    const b = document.querySelector("#busca-expandida");
    if (!b) return "*** sem botão ***";
    b.click();
    return "clicado";
  })()`);

  // *o reload corta o socket — reconectar e nao esperar pelo antigo*
  console.log('  (o reload corta o CDP — a reconectar)');
  try { cdp.ws.close(); } catch { /* ok */ }
  await espera(12000);
  cdp = await conectar(2);
  await cdp.enviar('Runtime.enable');
  await espera(2500);

  console.log('\n  ── 3 · depois do reload ──');
  const depois = await ev(cdp, 'o botão', `(() => {
    const b = document.querySelector("#busca-expandida");
    return { ariaPressed: b?.getAttribute("aria-pressed"),
             localStorage: localStorage.getItem("roquetify:busca-expandida"),
             rota: location.hash };
  })()`);
  const ligado = depois && depois.ariaPressed === 'true';

  // -----------------------------------------------------------------------
  console.log('\n  ── 4 · buscar com a expandida LIGADA ──');
  await ev(cdp, 'escrever e submeter', `(() => {
    const i = document.querySelector("#search-input");
    const f = document.querySelector("#search-form");
    if (!i || !f) return "*** sem campo ***";
    i.value = "lofi 3 horas estudo";
    i.dispatchEvent(new Event("input", { bubbles: true }));
    f.requestSubmit();
    return i.value;
  })()`);
  await espera(22000);

  const resultado = await ev(cdp, 'a secção dos vídeos', `(() => {
    const titulos = [...document.querySelectorAll("h2, h3")].map((h) => (h.textContent || "").trim().slice(0, 30)).filter(Boolean);
    const secoes = titulos.filter((t) => /Músicas|Vídeos|Artistas|Álbuns|Playlists/i.test(t));
    const artigos = document.querySelectorAll("article, .result-card").length;
    const videos = [...document.querySelectorAll("article, .result-card")].filter((a) =>
      /Vídeos do YouTube/i.test(a.textContent || "")).length;
    return { rota: location.hash, cartoes: artigos, seccoes: secoes, cartoesDeVideo: videos };
  })()`);

  // -----------------------------------------------------------------------
  console.log('\n' + '='.repeat(92));
  const temVideos = Boolean(resultado && resultado.seccoes.some((s) => /Vídeos/i.test(s)));
  console.log(`     o botão ficou ligado ...... ${ligado ? '*** SIM ***' : '*** NÃO ***'}`);
  console.log(`     a secção «Vídeos» ......... ${temVideos ? '*** SIM ***' : '*** NÃO ***'}`);
  console.log(`     cartões de vídeo .......... ${resultado?.cartoesDeVideo ?? '?'}`);
  console.log(`\n     *** ${ligado && temVideos ? 'A BUSCA EXPANDIDA FUNCIONA NO ANDROID' : 'A PROVA FALHOU'} ***`);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
