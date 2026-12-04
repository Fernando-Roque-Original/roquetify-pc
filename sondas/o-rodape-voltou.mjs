/**
 * language: JavaScript (ESM) — o rodapé voltou às Preferências? (regressão)
 * file: sondas/o-rodape-voltou.mjs
 *
 * ===========================================================================
 * O QUE O PRINT A 812 px MOSTROU
 * ===========================================================================
 * *O bloco da cor esta' **limpo** — *a barra desapareceu.*
 *
 * ***Mas o print mostra «Abrir no player Spotify» dentro das Preferências*** *—
 * *e ele devia estar **so' nas Configurações** (`mostrarAbaDasPreferencias`
 * poe `hidden` no rodape quando a aba e' `preferencias`).*
 *
 * ---------------------------------------------------------------------------
 * DUAS HIPOTESES, e a sonda distingue-as
 * ---------------------------------------------------------------------------
 *   A) **a aba esta' em `configuracoes`** *e o que se ve^ e' a aba certa — *o
 *      print engana porque a sonda anterior forçou o `<select>` e recarregou
 *   B) **a aba esta' em `preferencias` e o rodape ficou visivel** — *regressao
 *      real, e tem de ser corrigida*
 *
 * O que esta sonda mede, **sem forçar nada:**
 *   1. abre as Preferências pelo **botão**, como o utilizador faz
 *   2. le^ a aba (`dataset.aba`), o título, e o `hidden`/`display` do rodape
 *   3. e repete pela engrenagem
 */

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 40000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(22)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ESTADO = `(() => {
  const d = document.querySelector("#source-dialog");
  if (!d || !d.open) return { aberto: false };
  const rod = d.querySelector("form > .dialog-actions");
  const b = document.querySelector("#spotify-link-open");
  const rb = b ? b.getBoundingClientRect() : null;
  return {
    aberto: true,
    aba: d.dataset.aba ?? null,
    titulo: (d.querySelector(".dialog-heading h2")?.textContent || "").trim(),
    rodapeHidden: rod ? rod.hidden : null,
    rodapeDisplay: rod ? getComputedStyle(rod).display : null,
    botaoVisivel: rb ? (rb.width > 0 && rb.height > 0) : null,
    abaVisivel: [...d.querySelectorAll(".pref-aba")].filter((el) => !el.hidden).map((el) => el.dataset.aba),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' O RODAPÉ VOLTOU ÀS PREFERÊNCIAS?');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'fechar tudo', `(() => { document.querySelectorAll("dialog[open]").forEach((x) => x.close()); return "ok"; })()`);
  await espera(700);

  console.log('  ── 1. pelo botão «Preferências» (como o utilizador) ──');
  await ev(cdp, 'clicar', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2000);
  await ev(cdp, 'o estado', ESTADO);

  await ev(cdp, 'fechar', `(() => { document.querySelector("#source-dialog").close(); return "ok"; })()`);
  await espera(700);

  console.log('\n  ── 2. pela engrenagem ──');
  await ev(cdp, 'clicar', `(() => { document.querySelector("#source-configuracoes").click(); return "ok"; })()`);
  await espera(2000);
  await ev(cdp, 'o estado', ESTADO);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
