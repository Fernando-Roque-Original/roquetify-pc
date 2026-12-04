/**
 * language: JavaScript (ESM) — o botao de fechar dos tres paineis, ABERTOS
 * file: sondas/os-fechares-dos-paineis.mjs
 *
 * ===========================================================================
 * O OPERADOR: «algumas abas estao sem botao de fechar»
 * ===========================================================================
 * *MEDIDO antes:* *os quatro paineis **tem** um elemento com `aria-label` a
 * dizer «Fechar …»* — *mas eu medi com o painel **fechado**, e o `rect` era
 * `{w:0, h:0}`.*
 *
 * ***E o equalizador provou que «ter no DOM» e «aparecer» sao coisas
 * diferentes:*** *ele tinha o botao, e o botao estava **debaixo da barra da
 * janela**.*
 *
 * O que esta sonda mede, em cada painel ABERTO:
 *   1. o rect do painel (esta' na tela?)
 *   2. o rect do botao de fechar (w/h > 0? dentro da tela?)
 *   3. e o `elementFromPoint` no CENTRO do botao — *quem esta' la' por cima?*
 *      *se nao for o proprio botao, o utilizador nao consegue clicar.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(30)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(30)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 230)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(30)} ${t && t.length > 460 ? t.slice(0, 460) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *O botao de fechar de um painel, medido com o painel aberto.* */
const MEDIR = (sel) => `(() => {
  const p = document.querySelector(${JSON.stringify(sel)});
  if (!p) return "*** o painel nao existe ***";
  const rp = p.getBoundingClientRect();
  const aberto = !p.hidden && rp.width > 0 && rp.height > 0;
  if (!aberto) return { aberto: false, hidden: p.hidden, rect: { w: Math.round(rp.width), h: Math.round(rp.height) } };
  const b = p.querySelector('[aria-label*="echar" i], [aria-label*="Fechar" i], .close, button');
  if (!b) return { aberto: true, temBotao: false };
  const rb = b.getBoundingClientRect();
  const cs = getComputedStyle(b);
  const cx = Math.round(rb.left + rb.width / 2);
  const cy = Math.round(rb.top + rb.height / 2);
  const quemEstaAcima = (cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight)
    ? document.elementFromPoint(cx, cy) : null;
  const clicavel = Boolean(quemEstaAcima && (quemEstaAcima === b || b.contains(quemEstaAcima)));
  return {
    aberto: true,
    painel: { x: Math.round(rp.left), y: Math.round(rp.top), w: Math.round(rp.width), h: Math.round(rp.height) },
    botao: { aria: b.getAttribute("aria-label"), x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height) },
    visivel: cs.display !== "none" && cs.visibility !== "hidden" && Number(cs.opacity) > 0.5,
    naTela: cx > 0 && cy > 0 && cx < innerWidth && cy < innerHeight,
    quemEstaAcima: quemEstaAcima ? (quemEstaAcima.id || quemEstaAcima.className || quemEstaAcima.tagName).toString().slice(0, 30) : null,
    clicavel,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O BOTAO DE FECHAR, COM O PAINEL ABERTO');
  console.log('='.repeat(94) + '\n');

  // ---- 1. a fila ----
  console.log('  ── a fila ──');
  await ev(cdp, 'abrir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    const b = document.querySelector("#queue-toggle") || [...document.querySelectorAll("button")].find((x) => /fila/i.test(x.getAttribute("aria-label") || x.title || ""));
    if (!b) return "sem botao para abrir a fila";
    b.click(); await esperar(1300);
    return "ok";
  })()`);
  await ev(cdp, '  #queue-panel', MEDIR('#queue-panel'));

  // ---- 2. os mais ouvidos ----
  console.log('\n  ── os mais ouvidos ──');
  await ev(cdp, 'fechar a fila e abrir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    [...document.querySelectorAll("button")].find((x) => /Fechar fila/i.test(x.getAttribute("aria-label") || ""))?.click();
    await esperar(600);
    const b = document.querySelector("#mais-ouvidos-abrir") || [...document.querySelectorAll("button")].find((x) => /mais ouvidos/i.test(x.getAttribute("aria-label") || x.title || x.textContent || ""));
    if (!b) return "sem botao para os mais ouvidos";
    b.click(); await esperar(1300);
    return "ok";
  })()`);
  await ev(cdp, '  #mais-ouvidos', MEDIR('#mais-ouvidos'));

  // ---- 3. as letras ----
  console.log('\n  ── as letras ──');
  await ev(cdp, 'fechar e abrir as letras', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    [...document.querySelectorAll("button")].find((x) => /Fechar os mais ouvidos/i.test(x.getAttribute("aria-label") || ""))?.click();
    await esperar(600);
    const b = document.querySelector("#lyrics-toggle") || [...document.querySelectorAll("button")].find((x) => /letra/i.test(x.getAttribute("aria-label") || x.title || ""));
    if (!b) return "sem botao para as letras";
    b.click(); await esperar(1500);
    return "ok";
  })()`);
  await ev(cdp, '  #lyrics-panel', MEDIR('#lyrics-panel'));

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
