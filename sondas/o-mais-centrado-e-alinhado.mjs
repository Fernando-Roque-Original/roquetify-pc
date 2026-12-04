/**
 * language: JavaScript (ESM) — o «+» alinhado E a caixa centrada (as duas)
 * file: sondas/o-mais-centrado-e-alinhado.mjs
 *
 * ===========================================================================
 * AS DUAS METADES, e a primeira correccao so' fez uma
 * ===========================================================================
 * *`align-items: baseline` **alinhou os glifos** (`+` e «Escolher» a `y=319`)*
 * *— ***mas colou o conteudo ao TOPO da caixa***:*
 *
 *     o picker .... y=318  h=44  ->  centro 340
 *     o conteudo .. y=319  h=22  ->  ***encostado ao topo***, 22 px vazios em baixo
 *
 * ***Porque `baseline` alinha pela linha de base do primeiro item, e a caixa de
 * `min-height: 44` cresce PARA BAIXO.***
 *
 * O que esta sonda mede, para cada estrategia:
 *   1. o `align-items` computado
 *   2. o `topo` e o `fundo` do conteudo contra o `topo` e o `fundo` da caixa
 *      — *a **folga em cima** e a **folga em baixo** tem de ser iguais*
 *   3. e o `y` do `+` contra o do «Escolher»
 *
 * *Assim decide-se com numeros, e nao por gosto.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 800 ? t.slice(0, 800) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Mede a folga em cima e em baixo do conteudo, e o alinhamento dos glifos.* */
const MEDIR = `(() => {
  const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0) || document.querySelector(".file-picker");
  if (!f) return "sem picker";
  const rf = f.getBoundingClientRect();
  const cs = getComputedStyle(f);
  const filhos = [...f.children].filter((el) => el.getBoundingClientRect().height > 0);
  if (!filhos.length) return "sem filhos";
  const tops = filhos.map((el) => el.getBoundingClientRect().top);
  const bots = filhos.map((el) => el.getBoundingClientRect().bottom);
  const topoConteudo = Math.min(...tops);
  const fundoConteudo = Math.max(...bots);
  return {
    alignItems: cs.alignItems,
    caixa: { topo: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height) },
    conteudo: { topo: Math.round(topoConteudo), fundo: Math.round(fundoConteudo), h: Math.round(fundoConteudo - topoConteudo) },
    folgaEmCima: Math.round(topoConteudo - rf.top),
    folgaEmBaixo: Math.round(rf.bottom - fundoConteudo),
    centrado: Math.abs((topoConteudo - rf.top) - (rf.bottom - fundoConteudo)) <= 1,
    yDoMais: Math.round(filhos[0].getBoundingClientRect().top),
    yDoEscolher: Math.round((filhos[1] || filhos[0]).getBoundingClientRect().top),
    alinhadosOsDois: Math.abs(filhos[0].getBoundingClientRect().top - (filhos[1] || filhos[0]).getBoundingClientRect().top) <= 2,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O «+» ALINHADO **E** A CAIXA CENTRADA');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(500);
    document.querySelector("#playlist-import-open")?.click();
    for (let i = 0; i < 20; i++) { await esperar(300); if (document.querySelector("#playlist-import-dialog")?.open) break; }
    document.querySelectorAll("dialog[open] details[open]").forEach((d) => (d.open = false));
    await esperar(600);
    const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    f?.scrollIntoView({ block: "center" });
    await esperar(800);
    return "ok";
  })()`);
  await espera(900);

  console.log('  ── 1. o estado actual (baseline) ──');
  await ev(cdp, '  medição', MEDIR);

  console.log('\n  ── 2. tentativa: `align-items: center` + `line-height` igual ──');
  await ev(cdp, '  aplicar', `(() => {
    const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem picker";
    f.style.alignItems = "center";
    [...f.children].forEach((el) => { el.style.lineHeight = "1"; el.style.display = "inline-flex"; el.style.alignItems = "center"; });
    return "ok";
  })()`);
  await espera(500);
  await ev(cdp, '  medição', MEDIR);

  console.log('\n  ── 3. e devolver ao estado do ficheiro ──');
  await ev(cdp, '  limpar o estilo inline', `(() => {
    const f = [...document.querySelectorAll("dialog[open] .file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem picker";
    f.removeAttribute("style");
    [...f.children].forEach((el) => el.removeAttribute("style"));
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
