/**
 * language: JavaScript (ESM) — os 25 px: quem os poe, caixa a caixa
 * file: sondas/os-25-px-do-rodape.mjs
 *
 * ===========================================================================
 * O NUMERO QUE NAO FECHA
 * ===========================================================================
 * *MEDIDO com o `margin-bottom: -24px` e `padding-bottom: 24px` no rodape:*
 *
 *     TOPO ..... rodape.fundo 991 · dialogo.fundo 1016 · ***-25***
 *     MEIO ..... rodape.fundo 991 · dialogo.fundo 1016 · ***-25***
 *     FIM ...... rodape.fundo 991 · dialogo.fundo 1016 · ***-25***
 *
 * ***Uniforme (o «desgrudar» acabou), mas os 25 px continuam.***
 *
 * *E o `margin-bottom: -24px` **nao** os cancelou — *logo os 25 nao sao o
 * `padding-bottom: 24px` do dialogo, ou sao e ha outro `24` a repor.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ: a caixa de cada antepassado, do rodape para CIMA
 * ---------------------------------------------------------------------------
 *   - `y`, `fundo`, `h`, `padding`, `margin`, `border` de cada um
 *   - e ***`fundo(rodape) - fundo(pai)`*** em cada passo
 *   *O passo onde o numero salta e' o culpado.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC`); return null; }
  const v = r.result?.value;
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(98));
  console.log(' OS 25 px — caixa a caixa, de baixo para cima');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const b = document.querySelector("#source-settings");
    if (b) b.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true };
    }
    return { aberto: false };
  })()`);
  await espera(1500);

  const r = await ev(cdp, 'a cadeia', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ra = acoes[acoes.length - 1];
    if (!ra) return "sem rodape";
    const linhas = [];
    let el = ra;
    let nivel = 0;
    while (el && nivel < 6) {
      const rc = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const pai = el.parentElement;
      const rp = pai ? pai.getBoundingClientRect() : null;
      linhas.push({
        nivel,
        quem: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : "") + (el.id ? "#" + el.id : ""),
        y: Math.round(rc.top),
        fundo: Math.round(rc.bottom),
        h: Math.round(rc.height),
        paddingBottom: cs.paddingBottom,
        marginBottom: cs.marginBottom,
        borderBottom: cs.borderBottomWidth,
        position: cs.position,
        gapAteOFundoDoPai: rp ? Math.round(rp.bottom - rc.bottom) : null,
        overflowY: cs.overflowY,
      });
      el = pai;
      nivel++;
    }
    return linhas;
  })()`);

  if (Array.isArray(r)) {
    console.log('  nível  elemento                          y     fundo   h    pad-b   mar-b   borda-b  gap↔pai  position');
    console.log('  ' + '─'.repeat(96));
    for (const l of r) {
      console.log(`  ${String(l.nivel).padEnd(6)} ${l.quem.slice(0, 33).padEnd(33)} ${String(l.y).padStart(5)} ${String(l.fundo).padStart(7)} ${String(l.h).padStart(5)} ${l.paddingBottom.padStart(6)} ${l.marginBottom.padStart(6)} ${l.borderBottom.padStart(7)} ${String(l.gapAteOFundoDoPai).padStart(7)} ${l.position}`);
    }
  }

  // *e o computado do dialogo, para comparar com o CSS*
  await ev(cdp, 'o dialogo', `(() => {
    const d = document.querySelector("#source-dialog");
    const cs = getComputedStyle(d);
    return { paddingBottom: cs.paddingBottom, padding: cs.padding, borderBottom: cs.borderBottomWidth, h: Math.round(d.getBoundingClientRect().height), scrollH: d.scrollHeight, clientH: d.clientHeight };
  })()`).then((v) => { if (v) console.log('\n  dialogo: ' + JSON.stringify(v)); });

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
