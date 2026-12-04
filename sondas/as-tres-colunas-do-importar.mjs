/**
 * language: JavaScript (ESM) — quem empurra os paragrafos do Importar para a direita
 * file: sondas/as-tres-colunas-do-importar.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR DISSE
 * ===========================================================================
 * > ### ***«textos sem alinhamento com caixas e dentro de divs»***
 *
 * ***MEDIDO, no dialogo «Importar playlist»:***
 *
 *     p ................. x = 675  w = 501
 *     label ............. x = 675  w = 570
 *     p ................. x = *** 688 ***  w = 501     (+13)
 *     p.tutorial-aviso .. x = *** 702 ***  w = 490     (+27)
 *     p ................. x = *** 688 ***  w = 490
 *
 * *Tres esquerdas diferentes para o mesmo conteudo.*
 *
 * A pergunta certa nao e' «quem tem `padding`?» — *e' **de quem herda cada um**.*
 * *Por isso esta sonda sobe a ARVORE de cada paragrafo e mostra, por elemento*
 * *ancestral, o `margin-left`, o `padding-left`, o `border-left` e o `x`.*
 * *O delta aparece no primeiro ancestral que muda.*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(30)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(30)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' AS TRES COLUNAS DO «IMPORTAR»');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(300);
    const b = [...document.querySelectorAll("button")].find((x) => /importar/i.test(x.textContent || ""));
    if (!b) return "sem botao";
    b.click();
    await esperar(1400);
    return "ok";
  })()`);
  await espera(1200);

  const r = await ev(cdp, 'a arvore de cada paragrafo', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const alvos = [...d.querySelectorAll("p, label, .file-picker, input[type=file], button")].slice(0, 12);
    const out = [];
    for (const el of alvos) {
      const r0 = el.getBoundingClientRect();
      const cadeia = [];
      let n = el;
      while (n && n !== d.parentElement && cadeia.length < 8) {
        const cs = getComputedStyle(n);
        const rr = n.getBoundingClientRect();
        cadeia.push({
          tag: n.tagName.toLowerCase() + (n.className && typeof n.className === "string" ? "." + n.className.split(" ")[0] : ""),
          x: Math.round(rr.left),
          ml: cs.marginLeft, pl: cs.paddingLeft, bl: cs.borderLeftWidth,
        });
        n = n.parentElement;
      }
      out.push({
        el: el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.split(" ")[0] : ""),
        x: Math.round(r0.left), w: Math.round(r0.width),
        texto: (el.textContent || el.value || "").trim().slice(0, 30),
        cadeia,
      });
    }
    return out;
  })()`);

  if (Array.isArray(r)) {
    for (const item of r) {
      console.log(`\n  ── ${item.el}  x=${item.x}  w=${item.w}  «${item.texto}»`);
      for (const c of item.cadeia) {
        console.log(`       ${String(c.x).padStart(4)}  ml=${c.ml.padEnd(7)} pl=${c.pl.padEnd(7)} bl=${c.bl.padEnd(5)}  ${c.tag.slice(0, 40)}`);
      }
    }
  } else console.log('  ' + r);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
