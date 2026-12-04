/**
 * language: JavaScript (ESM) — há buraco entre o header e a barra?
 * file: sondas/ha-buraco-entre-o-header-e-a-barra.mjs
 *
 * ===========================================================================
 * A PERGUNTA DA OPCAO (B), e ela mede-se a UM PONTO
 * ===========================================================================
 * *O operador escolheu a (B):* ***«a barra cola, mas o conteudo NAO pode
 * aparecer entre ela e o header».***
 *
 * *MEDIDO:* *o header acaba em `106` e a barra cola em `122`* — ***16 px.***
 *
 * ***A pergunta nao e' «ha' 16 px?» — e' «o que esta' nesses 16 px?»***
 *
 *   *se for o **conteudo** (o hero, um cartao) ..... ha' buraco*
 *   *se for o **header** ou a **barra** .............. nao ha' buraco, e' folga*
 *   *se for o **fundo do .workspace** ............... nao ha' buraco, e' cor*
 *
 * *Por isso esta sonda le^ o `elementFromPoint` em `y = 112` (o meio da faixa)
 * em varios `x`, **com a pagina rolada e a barra colada** — *e diz o que esta'
 * la' em cada um.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const SONDAR = (y) => `(() => {
  const n = document.getElementById("category-nav");
  const h = document.querySelector(".topbar");
  if (!n || !h) return "sem barra ou header";
  const rn = n.getBoundingClientRect();
  const rh = h.getBoundingClientRect();
  const xs = [rn.left + 40, rn.left + rn.width * 0.25, rn.left + rn.width * 0.5, rn.left + rn.width * 0.75, rn.right - 60];
  const pontos = xs.map((x) => {
    const el = document.elementFromPoint(Math.round(x), ${y});
    if (!el) return { x: Math.round(x), quem: null };
    const dono = el.closest("#category-nav") ? "BARRA"
      : el.closest(".topbar") ? "HEADER"
      : el.closest(".route-view, main") ? "*** CONTEUDO ***"
      : el.className ? String(el.className).split(" ")[0] : el.tagName.toLowerCase();
    return { x: Math.round(x), quem: dono };
  });
  return {
    barra: { y: Math.round(rn.top), h: Math.round(rn.height) },
    header: { y: Math.round(rh.top), fim: Math.round(rh.top + rh.height) },
    faixa: { de: Math.round(rh.top + rh.height), ate: Math.round(rn.top) },
    emY${y}: pontos,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' HA BURACO ENTRE O HEADER E A BARRA?');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/yago o proprio"; "ok"');
  await espera(3400);
  await ev(cdp, 'rolar 600', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 600; return w.scrollTop; })()`);
  await espera(900);

  // *o meio da faixa entre o fim do header e o topo da barra*
  await ev(cdp, '1. onde esta cada coisa', `(() => {
    const n = document.getElementById("category-nav");
    const h = document.querySelector(".topbar");
    const rn = n.getBoundingClientRect();
    const rh = h.getBoundingClientRect();
    return { header: { y: Math.round(rh.top), fim: Math.round(rh.top + rh.height) },
             barra: { y: Math.round(rn.top), h: Math.round(rn.height) },
             faixaVazia: Math.round(rn.top - (rh.top + rh.height)) };
  })()`);

  // *o que está a 112 (meio da faixa, quando ela existe)*
  await ev(cdp, '2. em y=112 (a faixa)', SONDAR(112));
  // *e a 108, quase no fim do header*
  await ev(cdp, '3. em y=108', SONDAR(108));
  // *e a 118, quase no topo da barra*
  await ev(cdp, '4. em y=118', SONDAR(118));

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
