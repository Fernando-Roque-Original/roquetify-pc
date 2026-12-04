/**
 * language: JavaScript (ESM) — o que passou a haver na faixa da barra
 * file: sondas/a-faixa-depois-da-cura.mjs
 *
 * ===========================================================================
 * O QUE MUDOU COM A CURA, e o que ficou por resolver
 * ===========================================================================
 * ***MEDIDO, antes e depois:***
 *
 *     ANTES ..... em `y=4, 8, 16, 30` e `x=20, 860, 950`: ***#source-dialog***
 *     AGORA ..... os mesmos pontos:                        ***html***
 *
 * ***O `dialog` ja' nao tapa — *mas o `html` tambem nao e' o botao.***
 *
 * ---------------------------------------------------------------------------
 * AS DUAS LEITURAS POSSIVEIS
 * ---------------------------------------------------------------------------
 *   A) ***a `#janela-barra` deixou de cobrir aquela faixa*** *— *o `dialog` empurrou-a,
 *      ou ela esta' `hidden`, ou o `body` mexeu-se*
 *   B) ***o `::backdrop` continua a apanhar*** *— *e `elementFromPoint` devolve o
 *      que esta' **por baixo** dele (`html`), porque o backdrop nao e' elemento*
 *
 * O que esta sonda mede:
 *   1. o rect da `#janela-barra`, o `hidden`, o `z-index` e os botoes
 *   2. o rect do `#source-dialog` e o `::backdrop` computado
 *   3. o `elementFromPoint` **exatamente no centro de cada botao** (nao em `y` fixo)
 *   4. e o `body`/`html` — *se o `dialog` empurrou o documento*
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1400 ? t.slice(0, 1400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A FAIXA DA BARRA — depois da cura');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2000);

  await ev(cdp, '1. o diálogo e o backdrop', `(() => {
    const d = document.querySelector("#source-dialog");
    const cs = getComputedStyle(d);
    const rd = d.getBoundingClientRect();
    const bd = getComputedStyle(d, "::backdrop");
    return {
      dialogo: { y: Math.round(rd.top), h: Math.round(rd.height), margin: cs.margin, inset: cs.inset, maxHeight: cs.maxHeight },
      backdrop: { inset: bd.inset, top: bd.top },
      alturaDaBarra: getComputedStyle(document.documentElement).getPropertyValue("--altura-da-barra").trim(),
    };
  })()`);

  await ev(cdp, '2. a barra da janela', `(() => {
    const b = document.querySelector("#janela-barra");
    if (!b) return "sem barra";
    const cs = getComputedStyle(b);
    const r = b.getBoundingClientRect();
    return {
      hidden: b.hidden, display: cs.display, z: cs.zIndex, position: cs.position,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      botoes: [...b.querySelectorAll("button")].filter((x) => x.getBoundingClientRect().width > 0).map((x) => {
        const rb = x.getBoundingClientRect();
        return { id: x.id, x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height) };
      }),
    };
  })()`);

  await ev(cdp, '3. no CENTRO de cada botão', `(() => {
    const b = document.querySelector("#janela-barra");
    if (!b) return "sem barra";
    return [...b.querySelectorAll("button")].filter((x) => x.getBoundingClientRect().width > 0).map((x) => {
      const r = x.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      const quem = document.elementFromPoint(cx, cy);
      return {
        botao: x.id,
        centro: { x: cx, y: cy },
        noCentro: quem ? (quem.id ? "#" + quem.id : (typeof quem.className === "string" && quem.className ? "." + quem.className.split(" ")[0] : quem.tagName.toLowerCase())) : "*** null ***",
        tapado: Boolean(quem && !(quem === x || x.contains(quem))),
      };
    });
  })()`);

  await ev(cdp, '4. o body e o html', `(() => ({
    body: { paddingTop: getComputedStyle(document.body).paddingTop, scrollTop: document.scrollingElement.scrollTop },
    html: { h: document.documentElement.clientHeight },
    janela: { w: innerWidth, h: innerHeight },
  }))()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
