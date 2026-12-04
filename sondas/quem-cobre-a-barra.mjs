/**
 * language: JavaScript (ESM) — QUEM sobe por cima da barra de filtros ao rolar
 * file: sondas/quem-cobre-a-barra.mjs
 *
 * ===========================================================================
 * O OPERADOR, AO ROLAR
 * ===========================================================================
 * *A imagem: o header fica no topo, a barra «Tudo · Musicas · Artistas…» cola
 * logo abaixo — *e os cartoes do resultado («VALETE», «KRESTO») aparecem **por
 * cima da barra**.*
 *
 * *`top: 122px` ja' esta' certo* — *o que falta e' o **empilhamento**.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA MEDE, e porque assim
 * ---------------------------------------------------------------------------
 *   1. o `background` computado da barra — *se for translucido, ja' explica*
 *   2. o `z-index` dela, e o `z-index` de cada elemento que se ve^ por cima
 *   3. ***`elementFromPoint` em 3 pontos DENTRO da barra*** (esquerda, meio,
 *      direita), com a pagina rolada — *se devolver um cartao, e' ele que esta'
 *      na frente*
 *   4. e o `stacking context` do `hero` — *`transform`/`filter`/`z-index`*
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
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 230)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 520 ? t.slice(0, 520) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(92));
  console.log(' QUEM COBRE A BARRA DE FILTROS AO ROLAR');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3500);

  // *rolar ate' a barra colar*
  await ev(cdp, 'rolar 500', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 500; return w.scrollTop; })()`);
  await espera(900);

  await ev(cdp, '1. a barra', `(() => {
    const n = document.getElementById("category-nav");
    if (!n) return "sem barra";
    const cs = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    return { rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
             background: cs.backgroundColor, z: cs.zIndex, pos: cs.position, opacity: cs.opacity };
  })()`);

  await ev(cdp, '2. quem esta na frente?', `(() => {
    const n = document.getElementById("category-nav");
    if (!n) return "sem barra";
    const r = n.getBoundingClientRect();
    const pontos = [
      { nome: "esquerda", x: Math.round(r.left + 40), y: Math.round(r.top + r.height / 2) },
      { nome: "meio", x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) },
      { nome: "direita", x: Math.round(r.right - 60), y: Math.round(r.top + r.height / 2) },
    ];
    return pontos.map((p) => {
      const el = document.elementFromPoint(p.x, p.y);
      const dono = el ? (el.closest("#category-nav") ? "CATEGORY-NAV" : (el.id || el.className || el.tagName).toString().slice(0, 34)) : null;
      const z = el ? getComputedStyle(el).zIndex : null;
      return { ponto: p.nome, naFrente: dono, z };
    });
  })()`);

  await ev(cdp, '3. o hero e a grade', `(() => {
    const alvos = [".hero-result", ".results-layout", ".result-grid", ".album-grid", ".search-hero"];
    const out = [];
    for (const sel of alvos) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const cs = getComputedStyle(el);
      out.push({ sel, z: cs.zIndex, pos: cs.position,
                 transform: cs.transform === "none" ? "none" : "TEM",
                 filter: cs.filter === "none" ? "none" : "TEM" });
    }
    return out;
  })()`);

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
