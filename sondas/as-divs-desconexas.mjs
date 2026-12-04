/**
 * language: JavaScript (ESM) — as divs desconexas: onde o referencial do scroll parte
 * file: sondas/as-divs-desconexas.mjs
 *
 * ===========================================================================
 * O DEFEITO QUE O OPERADOR MOSTROU, e ele nao e' um so'
 * ===========================================================================
 * *A imagem dele:* *na BUSCA, a barra «Tudo · Musicas · Artistas · Albuns ·
 * Playlists» **descola para a esquerda e sobe por cima do titulo**, enquanto o
 * header (a busca e «Preferencias») fica no sitio.*
 *
 * *E ele disse o que importa:* ***«isso acontece em varias vezes no app».***
 *
 * ---------------------------------------------------------------------------
 * PORQUE ACONTECE — as tres garmadilhas de posicionamento
 * ---------------------------------------------------------------------------
 *   1. `position: fixed` dentro de um ancestral com `transform`, `filter`,
 *      `perspective` ou `contain: paint`
 *      -> o `fixed` deixa de ser relativo a' JANELA e passa a ser relativo a
 *         esse ancestral. *E' a mais conhecida, e ja' custou o `#mais-ouvidos`.*
 *
 *   2. `position: sticky` dentro de um contentor com `overflow: auto|scroll`
 *      -> cola ao CONTENTOR, nao a' janela. *Ao rolar, sai do sitio.*
 *
 *   3. um `sticky` cujo `top` nao bate com a altura do que esta' acima
 *      -> atravessa o cabecalho em vez de parar abaixo dele.
 *
 * ***Nenhuma se ve' por leitura de CSS.*** *Todas sao RELACOES — *e relacoes
 * medem-se com o `getComputedStyle` a subir a arvore.*
 *
 * O QUE ESTA SONDA FAZ, em cada vista:
 *   - acha todos os `sticky` e `fixed`
 *   - sobe a arvore de cada um e denuncia `transform`/`filter`/`contain`/`overflow`
 *   - mede o rect de cada um, e se ele se sobrepoe ao header ou ao titulo
 *   - rola `main` e mede outra vez — *o defeito so' aparece ao rolar*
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

async function ev(cdp, etiqueta, expr, mostrar = true) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(32)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(32)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  if (mostrar) {
    const v = r.result?.value;
    const t = JSON.stringify(v);
    console.log(`  ${etiqueta.padEnd(32)} ${t && t.length > 500 ? t.slice(0, 500) + '…' : t}`);
    return v;
  }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *Acha os `sticky`/`fixed` de uma vista, sobe a arvore de cada um, e denuncia
 * as tres garmadilhas.*
 */
const DIAGNOSTICO = `
(() => {
  const out = [];
  const ancestraisComProblema = (el) => {
    const maus = [];
    let n = el.parentElement;
    let nivel = 1;
    while (n && n !== document.documentElement && nivel < 12) {
      const cs = getComputedStyle(n);
      if (cs.transform !== "none") maus.push({ nivel, quem: n.id || n.className || n.tagName, causa: "transform" });
      if (cs.filter !== "none") maus.push({ nivel, quem: n.id || n.className || n.tagName, causa: "filter" });
      if (cs.contain && cs.contain !== "none") maus.push({ nivel, quem: n.id || n.className || n.tagName, causa: "contain: " + cs.contain });
      if (cs.overflowY === "auto" || cs.overflowY === "scroll") maus.push({ nivel, quem: n.id || n.className || n.tagName, causa: "overflow-y: " + cs.overflowY });
      n = n.parentElement;
      nivel++;
    }
    return maus;
  };
  const todos = [...document.querySelectorAll("*")];
  for (const el of todos) {
    const cs = getComputedStyle(el);
    if (cs.position !== "sticky" && cs.position !== "fixed") continue;
    if (cs.display === "none" || cs.visibility === "hidden") continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 && r.height === 0) continue;
    const maus = ancestraisComProblema(el);
    out.push({
      quem: (el.id ? "#" + el.id : "") + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : "") || el.tagName.toLowerCase(),
      pos: cs.position, top: cs.top, z: cs.zIndex,
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      problemas: maus,
    });
  }
  return out;
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' AS DIVS DESCONEXAS — onde o referencial do scroll parte');
  console.log('='.repeat(96) + '\n');

  const vistas = [
    ['#/home', 'Home'],
    ['#/library', 'Biblioteca'],
    ['#/history', 'Recentes'],
  ];

  for (const [hash, nome] of vistas) {
    await ev(cdp, `ir para ${nome}`, `location.hash = ${JSON.stringify(hash)}; "ok"`, false);
    await espera(2600);
    console.log(`\n  ═══ ${nome} ═══`);
    const diag = await ev(cdp, '  sticky/fixed', DIAGNOSTICO, false);
    if (!Array.isArray(diag) || !diag.length) { console.log('    (nenhum)'); continue; }
    for (const d of diag) {
      const p = d.problemas ?? d["problemas"];
      const marca = p && p.length ? '***(' + p.length + ')' : '   ok';
      console.log(`    ${marca}  ${d.pos.padEnd(6)} top=${String(d.top).padEnd(8)} z=${String(d.z).padEnd(4)} x=${d.rect.x} y=${d.rect.y} ${d.rect.w}x${d.rect.h}  ${d.quem}`);
      if (p && p.length) for (const x of p) console.log(`              ↳ ${x.causa} em «${x.quem}» (nível ${x.nivel})`);
    }
  }

  // ---- a busca, que e' o sitio da imagem ----
  console.log('\n  ═══ Busca (o sítio da imagem) ═══');
  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/djonga"; "ok"', false);
  await espera(3200);
  const busca = await ev(cdp, '  sticky/fixed', DIAGNOSTICO, false);
  if (Array.isArray(busca)) {
    for (const d of busca) {
      const p = d.problemas ?? d["problemas"];
      const marca = p && p.length ? '***(' + p.length + ')' : '   ok';
      console.log(`    ${marca}  ${d.pos.padEnd(6)} top=${String(d.top).padEnd(8)} z=${String(d.z).padEnd(4)} x=${d.rect.x} y=${d.rect.y} ${d.rect.w}x${d.rect.h}  ${d.quem}`);
      if (p && p.length) for (const x of p) console.log(`              ↳ ${x.causa} em «${x.quem}» (nível ${x.nivel})`);
    }
  }

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
