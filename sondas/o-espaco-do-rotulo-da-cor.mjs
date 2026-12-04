/**
 * language: JavaScript (ESM) — o espaço entre o rótulo «Cor personalizada» e a fila
 * file: sondas/o-espaco-do-rotulo-da-cor.mjs
 *
 * ===========================================================================
 * O OPERADOR, com o print
 * ===========================================================================
 * ***«ainda ta mt perto ali da linha, vejja»*** *— *e a imagem mostra:*
 *
 *     «Cor personalizada»                  <- o rótulo
 *     ●●●●●●●●●●●● [■] #F56BA8            <- ***a fila, encostada ao rótulo***
 *
 * ***Duas coisas a medir:***
 *     - o espaço entre o fundo do rótulo e o topo do seletor
 *     - e a altura do campo (`46px`) contra a das bolinhas (`28`) — *é o campo
 *       que dá altitude à linha, e ele é o que faz a fila parecer comprimida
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(24)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O ESPACO DO ROTULO «Cor personalizada»');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);

  await ev(cdp, '1. as folgas', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (!g) return "sem grupo";
    g.hidden = false;
    const lab = g.querySelector("label");
    const sel = g.querySelector(".cor-seletor");
    const st = g.querySelector("#appearance-custom-status");
    const campo = g.querySelector("#appearance-custom-accent");
    const bolinha = g.querySelector(".cor-amostra");
    const R = (el) => { const b = el.getBoundingClientRect(); return { y: Math.round(b.top), h: Math.round(b.height), fundo: Math.round(b.bottom) }; };
    const cs = getComputedStyle(g);
    return {
      grupo: { ...R(g), display: cs.display, gap: cs.gap, padding: cs.padding },
      rotulo: R(lab),
      seletor: R(sel),
      campo: R(campo),
      bolinha: R(bolinha),
      status: R(st),
      espacoRotuloAteSeletor: Math.round(sel.getBoundingClientRect().top - lab.getBoundingClientRect().bottom),
      espacoSeletorAteStatus: Math.round(st.getBoundingClientRect().top - sel.getBoundingClientRect().bottom),
      alturaDoCampo: Math.round(campo.getBoundingClientRect().height),
      alturaDaBolinha: Math.round(bolinha.getBoundingClientRect().height),
    };
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
