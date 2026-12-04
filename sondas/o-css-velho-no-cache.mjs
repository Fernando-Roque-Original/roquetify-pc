/**
 * language: JavaScript (ESM) — o browser tem o CSS ANTIGO? (917 vs 1022 regras)
 * file: sondas/o-css-velho-no-cache.mjs
 *
 * ===========================================================================
 * A CONTRADICAO QUE PAROU TUDO
 * ===========================================================================
 * *O ficheiro `styles.css` tem **1022** regras.*
 * *A sonda anterior leu `document.styleSheets` e obteve **917**.*
 *
 * ***E a varredura de `position` devolveu `[]` para os dois rodapes — e o
 * `getComputedStyle` dizia `sticky`.***
 *
 * > ### ***«Se nenhuma regra carregada declara `position`, o browser esta' a ler
 * > ### uma folha que nao corresponde ao ficheiro. *E' o Service Worker.»***
 *
 * O que esta sonda faz, por ordem:
 *   1. le^ o `href` do `<link>` e o numero de regras da folha
 *   2. **pergunta ao Service Worker** qual a versao em cache (`caches.keys()`)
 *   3. procura no **texto servido** a string `position: static;` com o comentario
 *      novo — *se nao estiver la', e' o CSS velho*
 *   4. conta as regras de NOVO depois de `Network.setCacheDisabled` + reload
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Network.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' O CSS QUE O BROWSER TEM — e o que o ficheiro tem');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, '1. a folha carregada', `(() => {
    const link = document.querySelector('link[rel="stylesheet"]');
    const folhas = [...document.styleSheets].map((s) => {
      let n = null;
      try { n = s.cssRules.length; } catch (e) { n = "CORS"; }
      return { href: (s.href || "(inline)").split("/").pop(), regras: n };
    });
    return { hrefDoLink: link ? link.getAttribute("href") : null, folhas };
  })()`);

  await ev(cdp, '2. o Service Worker / caches', `(async () => {
    const out = { caches: [], sw: null };
    try { out.caches = await caches.keys(); } catch (e) { out.caches = "erro: " + e.name; }
    try {
      const regs = await navigator.serviceWorker.getRegistrations();
      out.sw = regs.map((r) => ({ scope: r.scope, ativo: r.active ? (r.active.scriptURL || "").split("/").pop() : null }));
    } catch (e) { out.sw = "erro: " + e.name; }
    out.controlado = Boolean(navigator.serviceWorker.controller);
    return out;
  })()`);

  await ev(cdp, '3. o TEXTO servido tem o codigo novo?', `(async () => {
    // *fetch com no-store: *se vier a versao nova, o problema e' a folha em memoria*
    try {
      const r = await fetch("./styles.css?diag=" + Date.now(), { cache: "no-store" });
      const txt = await r.text();
      return {
        bytes: txt.length,
        temPositionStatic: txt.includes("position: static;"),
        temOComentario: txt.includes("position: static EXPLICITO"),
        temPadding16: txt.includes("padding-bottom: 16px;"),
        temPadding99: txt.includes("padding-bottom: 99px;"),
        regrasAproximadas: (txt.match(/\\{/g) || []).length,
      };
    } catch (e) { return "erro: " + e.message; }
  })()`);

  console.log('\n  ── limpar cache e recarregar ──');
  await cdp.enviar('Network.setCacheDisabled', { cacheDisabled: true });
  await ev(cdp, 'desregistar o SW', `(async () => {
    const regs = await navigator.serviceWorker.getRegistrations();
    for (const r of regs) await r.unregister();
    const ks = await caches.keys();
    for (const k of ks) await caches.delete(k);
    return { swDesregistados: regs.length, cachesApagados: ks.length };
  })()`);
  await cdp.enviar('Page.reload', { ignoreCache: true }).catch(() => {});
  await espera(6000);

  const cdp2 = await conectar(9333);
  await cdp2.enviar('Runtime.enable');
  await espera(1500);

  await ev(cdp2, '4. depois do reload', `(() => {
    const folhas = [...document.styleSheets].map((s) => {
      let n = null;
      try { n = s.cssRules.length; } catch (e) { n = "CORS"; }
      return { href: (s.href || "(inline)").split("/").pop(), regras: n };
    });
    return { folhas, controladoPorSW: Boolean(navigator.serviceWorker.controller) };
  })()`);

  await ev(cdp2, '5. E AGORA, o rodape?', `(async () => {
    const b = document.querySelector("#source-settings");
    if (!b) return "sem botao Preferencias";
    b.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) break;
    }
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    return acoes.map((el, i) => ({
      i,
      texto: (el.textContent || "").trim().slice(0, 24),
      position: getComputedStyle(el).position,
      casaLastOfType: el.matches(".source-dialog form > .dialog-actions:last-of-type"),
    }));
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
  try { cdp2.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
