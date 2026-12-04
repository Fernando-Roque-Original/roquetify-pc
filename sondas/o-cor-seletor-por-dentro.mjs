/**
 * language: JavaScript (ESM) — o `.cor-seletor`: onde as bolinhas e o campo ficam
 * file: sondas/o-cor-seletor-por-dentro.mjs
 *
 * ===========================================================================
 * O QUE JA' SE SABE (medido)
 * ===========================================================================
 *     a caixa «Aparência» ...... w = 655   ·  grid `repeat(3, minmax(0,1fr))`
 *     o grupo das cores ........ w = 621  ·  `grid-column: 1 / -1`  ✅ dentro
 *     a grelha `cor-amostras` .. w = ***220*** · ***6 colunas de 30*** · `justify: normal`
 *
 * ***Mas o CSS diz `flex: 1 1 260px` nas amostras e a caixa tem 621 px:***
 * *elas deviam crescer para ~489 — *e ficaram em **220**, sem crescer.*
 *
 * ---------------------------------------------------------------------------
 * A PERGUNTA
 * ---------------------------------------------------------------------------
 * *O `.cor-seletor` e' `display: flex; align-items: center; flex-wrap: wrap; gap: 14px`.*
 * *Com as amostras a `flex: 1 1 260px` e o campo a `flex: 0 0 auto` (118 px),
 * eles deviam caber os dois numa linha de 621:*
 *
 *     260 + 14 + 118 = 392 ... cabe em 621, e as amostras cresciam ate' 489
 *
 * ***Logo algo impede o crescimento.*** *Candidatos:*
 *     - o `min-width: 0` das amostras a limitar o `1fr` da grelha interna
 *     - o campo a ter `width: 118px` **e** `flex: 0 0 auto`
 *     - o grupo a `display: grid` com uma coluna so' — *e o seletor a esticar*
 *
 * O que esta sonda mede, sem adivinhar:
 *   1. o rect do `.cor-seletor` e o dos dois filhos, e se estao **na mesma linha**
 *   2. o `flex` computado de cada filho
 *   3. a **largura disponivel** e a soma dos `flex-basis`
 *   4. e o `grid-template-columns` **efectivo** da grelha (as faixas que o browser criou)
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1100 ? t.slice(0, 1100) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const g = document.querySelector(".appearance-custom-group");
  const sel = document.querySelector(".cor-seletor");
  const amostras = document.querySelector(".cor-amostras");
  const campo = document.querySelector("#appearance-custom-accent");
  const label = g?.querySelector('label[for="appearance-custom-accent"]');
  const status = document.querySelector("#appearance-custom-status");
  if (!g || !sel || !amostras || !campo) return "faltam elementos";

  const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right) }; };
  const cs = (el) => getComputedStyle(el);

  return {
    grupo: { ...r(g), display: cs(g).display, cols: cs(g).gridTemplateColumns, gap: cs(g).gap },
    rotulo: label ? { ...r(label), texto: (label.textContent || "").trim().slice(0, 24) } : null,
    seletor: {
      ...r(sel), display: cs(sel).display, alignItems: cs(sel).alignItems,
      flexWrap: cs(sel).flexWrap, gap: cs(sel).gap,
    },
    amostras: {
      ...r(amostras), flex: cs(amostras).flex, minWidth: cs(amostras).minWidth,
      cols: cs(amostras).gridTemplateColumns, gap: cs(amostras).gap,
      quantasColunas: cs(amostras).gridTemplateColumns.split(" ").length,
    },
    campo: { ...r(campo), flex: cs(campo).flex, width: cs(campo).width },
    status: status ? { ...r(status), texto: (status.textContent || "").trim().slice(0, 40), display: cs(status).display } : null,
    mesmaLinha: (() => {
      const a = amostras.getBoundingClientRect(), c = campo.getBoundingClientRect();
      return Math.abs(a.top - c.top) < 8;
    })(),
    espacoSobrando: Math.round(r(sel).w - r(amostras).w - (campo ? r(campo).w : 0) - 14),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O `.cor-seletor` POR DENTRO');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);
  await ev(cdp, 'forçar o grupo visível', `(() => {
    // *o grupo so' aparece com o destaque «Personalizado» — *força-o para medir*
    const g = document.querySelector("#appearance-custom-group");
    if (g) g.hidden = false;
    return g ? "visivel" : "sem grupo";
  })()`);
  await espera(600);

  await ev(cdp, '1. as caixas', MEDIR);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
