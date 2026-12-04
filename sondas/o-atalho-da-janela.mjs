/**
 * language: JavaScript (ESM) — o atalho `Ctrl+Alt+M` funciona com o modal aberto?
 * file: sondas/o-atalho-da-janela.mjs
 *
 * ===========================================================================
 * O QUE ESTA' PROVADO (sete tecnicas, todas medidas)
 * ===========================================================================
 *     ❌ o `<dialog>` a cobrir · o `::backdrop` (4 variantes) · o `inert`
 *     ❌ o markup · o `show()` nao-modal · o `popover` · o `-webkit-app-region`
 *
 * ***E a medicao final:*** *a `#janela-barra` e' **identica** nos dois estados*
 * *(`display`, `visibility`, `rect 0,0,980,34`, `z-index 200`)* — *so' o*
 * *`elementsFromPoint` deixa de a ver (`div` -> `html`).*
 *
 * > ### ***«O motor exclui do hit-test tudo o que esta' fora da top layer
 * > ### enquanto um `:modal` esta' aberto. *Nenhum CSS resolve isto.»***
 *
 * ---------------------------------------------------------------------------
 * A CURA: ATALHOS (nao passam pelo hit-test)
 * ---------------------------------------------------------------------------
 *     `Ctrl+Alt+M` ... maximizar / restaurar
 *     `Ctrl+Alt+N` ... minimizar
 *     `Ctrl+Alt+W` ... fechar
 *
 * O que esta sonda faz, **com o modal aberto:**
 *   1. le^ o `aria-pressed` do maximizar
 *   2. dispara `Ctrl+Alt+M` (um `KeyboardEvent` a serio, com `bubbles`)
 *   3. le^ outra vez -> ***tem de ter mudado***
 *   4. e repete para confirmar que alterna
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(26)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O ATALHO DA JANELA, com o modal aberto');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "ok";
  })()`);
  await espera(700);

  await ev(cdp, '1. abrir as Preferências', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);

  await ev(cdp, '2. o estado inicial', `(() => ({
    dialogo: document.querySelector("dialog[open]")?.id ?? "nenhum",
    ariaPressed: document.querySelector("#janela-maximizar")?.getAttribute("aria-pressed"),
  }))()`);

  console.log('\n  ── 3. disparar Ctrl+Alt+M ──');
  await ev(cdp, 'disparar', `(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", {
      key: "m", code: "KeyM", ctrlKey: true, altKey: true, bubbles: true, cancelable: true,
    }));
    return "enviado";
  })()`);
  await espera(1800);

  await ev(cdp, '4. depois do atalho', `(() => ({
    dialogo: document.querySelector("dialog[open]")?.id ?? "nenhum",
    ariaPressed: document.querySelector("#janela-maximizar")?.getAttribute("aria-pressed"),
    ariaLabel: document.querySelector("#janela-maximizar")?.getAttribute("aria-label"),
  }))()`);

  console.log('\n  ── 5. disparar outra vez (tem de alternar) ──');
  await ev(cdp, 'disparar', `(() => {
    document.dispatchEvent(new KeyboardEvent("keydown", {
      key: "m", code: "KeyM", ctrlKey: true, altKey: true, bubbles: true, cancelable: true,
    }));
    return "enviado";
  })()`);
  await espera(1800);

  await ev(cdp, '6. o estado final', `(() => ({
    dialogo: document.querySelector("dialog[open]")?.id ?? "nenhum",
    ariaPressed: document.querySelector("#janela-maximizar")?.getAttribute("aria-pressed"),
    ariaLabel: document.querySelector("#janela-maximizar")?.getAttribute("aria-label"),
  }))()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
