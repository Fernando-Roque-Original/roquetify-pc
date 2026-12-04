/**
 * language: JavaScript (ESM) — porque o painel fica a 2822px e empurra o layout
 * file: sondas/porque-o-painel-quebra-o-layout.mjs
 *
 * ===========================================================================
 * O SINTOMA, medido
 * ===========================================================================
 *      o botao ......... y=384 baixo=428
 *      o painel ........ y=542   (devia ser ~436)
 *      css bottom ...... 2822.84px   <<< um valor ABSURDO
 *      a distancia ...... 114px      (devia ser 8)
 *
 * ***E o operador viu o layout QUEBRAR:*** *«ao abrir quebrou a lateral do app,
 * empurrou tudo e ficou errado la».*
 *
 * *Um `position: fixed` tem como referencia o **viewport** — *a nao ser que um
 * ancestral tenha `transform`, `filter`, `perspective` ou `contain`.*
 * ***Nesse caso o "fixed" passa a ser relativo a esse ancestral, e o layout
 * quebra.*** *MEDIR isso e' o primeiro passo.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(34)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' PORQUE O PAINEL QUEBRA O LAYOUT');
  console.log('='.repeat(88) + '\n');

  await ev(cdp, 'ir para Recentes', 'location.hash = "#/history"');
  await espera(1600);

  // ---- 1. os ancestrais do painel, e se algum tem transform/filter ----
  const anc = await ev(cdp, 'os ancestrais do painel', `(() => {
    const p = document.querySelector("#mais-ouvidos");
    if (!p) return { erro: "sem painel" };
    const out = [];
    let e = p.parentElement;
    let n = 0;
    while (e && n++ < 12) {
      const cs = getComputedStyle(e);
      const suspeito = cs.transform !== "none" || cs.filter !== "none"
        || cs.perspective !== "none" || cs.contain !== "none"
        || cs.backdropFilter !== "none" || cs.willChange !== "auto";
      if (suspeito) {
        out.push({
          tag: e.tagName, id: e.id, cls: (e.className || "").toString().slice(0, 30),
          transform: cs.transform.slice(0, 40),
          filter: cs.filter.slice(0, 20),
          contain: cs.contain,
          willChange: cs.willChange,
        });
      }
      e = e.parentElement;
    }
    return { pai: p.parentElement ? (p.parentElement.id || p.parentElement.className || p.parentElement.tagName) : null, suspeitos: out };
  })()`);
  void anc;

  // ---- 2. o layout ANTES e DEPOIS de abrir ----
  const antes = await ev(cdp, 'o layout com o painel FECHADO', `(() => {
    const p = document.querySelector("#mais-ouvidos");
    if (p && !p.hidden) document.querySelector("#mais-ouvidos-close")?.click();
    const main = document.querySelector("main") || document.querySelector(".workspace");
    const r = main?.getBoundingClientRect();
    return {
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      scrollHorizontal: document.documentElement.scrollWidth > window.innerWidth + 1,
      main: r ? { x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) } : null,
    };
  })()`);
  void antes;
  await espera(300);

  const depois = await ev(cdp, 'o layout com o painel ABERTO', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelector("#mais-ouvidos-open")?.click();
    await esperar(700);
    const p = document.querySelector("#mais-ouvidos");
    const main = document.querySelector("main") || document.querySelector(".workspace");
    const r = main?.getBoundingClientRect();
    const rp = p?.getBoundingClientRect();
    const cs = p ? getComputedStyle(p) : null;
    return {
      scrollW: document.documentElement.scrollWidth,
      innerW: window.innerWidth,
      scrollHorizontal: document.documentElement.scrollWidth > window.innerWidth + 1,
      main: r ? { x: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height) } : null,
      painel: rp ? { x: Math.round(rp.left), y: Math.round(rp.top), w: Math.round(rp.width), h: Math.round(rp.height) } : null,
      css: cs ? { position: cs.position, top: cs.top, left: cs.left, bottom: cs.bottom, right: cs.right, transform: cs.transform } : null,
      offsetParent: p?.offsetParent ? (p.offsetParent.id || p.offsetParent.className || p.offsetParent.tagName) : "BODY/HTML (o viewport)",
    };
  })()`);
  void depois;

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const fs = await import('node:fs');
    const p = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual/MAIS-OUVIDOS-QUEBRADO.png';
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  console.log('\n' + '='.repeat(88));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
