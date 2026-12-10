/**
 * language: JavaScript (ESM) — o `app.js` carregado TEM o handler do `blur`?
 * file: sondas/o-handler-chegou-ao-browser.mjs
 *
 * ===========================================================================
 * A DUVIDA
 * ===========================================================================
 * *O `src/app.js` em disco tem, nas linhas 13462 e 13476:*
 *
 *     function fecharODialogoAoPerderAFoco() { … }
 *     window.addEventListener("blur", fecharODialogoAoPerderAFoco);
 *
 * *E o browser carrega `http://127.0.0.1:41730/src/app.js?v=***195***`.*
 *
 * ***A sonda do `blur` nao o viu a fechar o dialogo.*** *Logo uma de duas:*
 *     A) o browser tem uma versao em **cache**, sem o handler
 *     B) o handler corre, mas nao encontra `dialog[open]` — *por outro motivo*
 *
 * O que esta sonda faz, e cada leitura mata uma:
 *   1. `fetch("/src/app.js?v=195")` **dentro da pagina** -> *o texto tem a funcao?*
 *   2. dispara `blur` e le^ **o que o handler viu**
 *      -> *instrumenta-se a si propria: *poe um ouvinte de `blur` em **captura**,
 *         e le^ `document.querySelectorAll("dialog[open]").length` no momento
 *   3. e se o dialogo fechou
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O HANDLER CHEGOU AO BROWSER?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '1. o fonte carregado', `(async () => {
    const r = await fetch("/src/app.js?v=200", { cache: "no-store" });
    const t = await r.text();
    return {
      status: r.status,
      bytes: t.length,
      temAFuncao: t.includes("fecharODialogoAoPerderAFoco"),
      temOAdd: t.includes('addEventListener("blur", fecharODialogoAoPerderAFoco)'),
      temOGrid: t.includes("grid-auto-rows"),
    };
  })()`);

  await ev(cdp, '2. abrir', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    document.querySelector("#source-settings").click();
    return { abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(2200);

  await ev(cdp, '3. antes do blur', `(() => ({
    abertos: document.querySelectorAll("dialog[open]").length,
    qual: document.querySelector("dialog[open]")?.id ?? null,
  }))()`);

  console.log('\n  ── disparar `blur` e ver o que o handler encontra ──');
  await ev(cdp, '4. com espião', `(async () => {
    // *espião em captura: corre ANTES do handler do app*
    let vistoNoEspiao = null;
    const espiao = () => { vistoNoEspiao = document.querySelectorAll("dialog[open]").length; };
    window.addEventListener("blur", espiao, true);
    window.dispatchEvent(new Event("blur"));
    await new Promise((ok) => setTimeout(ok, 400));
    window.removeEventListener("blur", espiao, true);
    return {
      vistoNoEspiao,
      abertosDepois: document.querySelectorAll("dialog[open]").length,
      qual: document.querySelector("dialog[open]")?.id ?? null,
    };
  })()`);

  console.log('\n  ── e um blur REAL (Page.setWebLifecycleState / blur nativo) ──');
  await ev(cdp, '5. blur nativo', `(() => {
    // o hasFocus() do documento diz se a janela tem foco
    return { hasFocus: document.hasFocus(), visivel: document.visibilityState };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
