/**
 * language: JavaScript (ESM) — porque o `#source-dialog` mede 966 px numa janela de 680
 * file: sondas/o-dialogo-maior-que-a-janela.mjs
 *
 * ===========================================================================
 * A INCOERENCIA
 * ===========================================================================
 * ***MEDIDO (`a-pilha-no-maximizar.mjs`):***
 *
 *     a janela ......... 980 x 680
 *     o #source-dialog .. y=50 · h=***966***
 *
 * *E eu tinha posto:*
 *     max-height: calc(100dvh - var(--altura-da-barra, 34px) - 32px)  =  ***614***
 *
 * ***Logo o `max-height` NAO esta' a ser aplicado** *— *e por isso o dialogo
 * transborda, passa por cima da barra e faz o `elementFromPoint` devolver `html`.*
 *
 * O que esta sonda mede, **com o dialogo aberto:**
 *   1. `max-height`, `height`, `top`, `bottom`, `margin`, `inset` computados
 *   2. o **`100dvh`** que o browser resolve — *pode nao ser 680*
 *   3. e quem ganha o `max-height` (via `CSS.getMatchedStylesForNode`)
 *
 * *Se o `100dvh` resolver para 1045 (a altura do **documento**, nao da janela), a
 * conta da 979 — *e o `966` medido explica-se.*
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1400 ? t.slice(0, 1400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('DOM.enable');
  await cdp.enviar('CSS.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' PORQUE O DIÁLOGO MEDE 966 NUMA JANELA DE 680');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2200);

  await ev(cdp, '1. as medidas', `(() => {
    const d = document.querySelector("#source-dialog");
    const cs = getComputedStyle(d);
    const r = d.getBoundingClientRect();
    // *quanto vale o 100dvh, medido por uma sonda descartavel*
    const sonda = document.createElement("div");
    sonda.style.cssText = "position:fixed;top:0;left:0;width:1px;height:100dvh;pointer-events:none;visibility:hidden";
    document.body.append(sonda);
    const dvh = Math.round(sonda.getBoundingClientRect().height);
    sonda.remove();
    return {
      janela: { w: innerWidth, h: innerHeight },
      dvh,
      dialogo: {
        y: Math.round(r.top), h: Math.round(r.height), fundo: Math.round(r.bottom),
        maxHeight: cs.maxHeight, height: cs.height, top: cs.top, bottom: cs.bottom,
        margin: cs.margin, inset: cs.inset, position: cs.position,
        overflowY: cs.overflowY,
      },
      alturaDaBarra: getComputedStyle(document.documentElement).getPropertyValue("--altura-da-barra").trim(),
      contaEsperada: dvh - 34 - 32,
    };
  })()`);

  const doc = await cdp.enviar('DOM.getDocument', { depth: -1 }).catch(() => null);
  if (doc) {
    const no = await cdp.enviar('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#source-dialog' }).catch(() => null);
    if (no?.nodeId) {
      const est = await cdp.enviar('CSS.getMatchedStylesForNode', { nodeId: no.nodeId }).catch(() => null);
      if (est) {
        console.log('\n  ── quem declara `max-height` / `height` no #source-dialog ──');
        let n = 0;
        for (const e of est.matchedCSSRules || []) {
          const props = (e.rule?.style?.cssProperties || []).filter((p) => ['max-height', 'height', 'margin', 'margin-top', 'top', 'inset'].includes(p.name));
          if (!props.length) continue;
          n++;
          console.log(`  · ${String(e.rule.selectorList?.text || '?').slice(0, 70)}  [${e.rule.origin}]`);
          for (const p of props) console.log(`      ${p.name.padEnd(14)} = ${String(p.value).padEnd(42)} ${p.disabled ? 'DESACTIVADA' : ''}${p.overridden ? 'sobreposta' : ''}`);
        }
        if (!n) console.log('  (nenhuma regra que casa declara estas propriedades)');
      }
    }
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
