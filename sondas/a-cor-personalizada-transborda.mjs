/**
 * language: JavaScript (ESM) — o bloco «Cor personalizada» transborda a caixa
 * file: sondas/a-cor-personalizada-transborda.mjs
 *
 * ===========================================================================
 * O OPERADOR, com o print das Preferências
 * ===========================================================================
 * ***«em preferencias arrumar essa linha errada entre as bolas de seleçao do
 * destaque; *melhorar aquilo ali, ta meio errado o alinhamento das divs».***
 *
 * *O que o print mostra:*
 *
 *     «Destaque» · «Personalizado» ▼
 *        as 12 bolinhas ...... ***centradas, a ultrapassar o bordo direito***
 *        «Cor personalizada» .. o texto 'a esquerda
 *        o quadrado rosa + «#F56BA8» .... ***centrados, a sair pela direita***
 *
 *     ─── a caixa «Aparência» termina 'a esquerda ───
 *
 * ***Logo o bloco das cores esta' mais largo do que a celula que o contem.***
 *
 * O que esta sonda mede, caixa a caixa:
 *   1. o `.appearance-controls` (o `<fieldset>` com `grid-template-columns: repeat(3, …)`)
 *   2. o `.appearance-custom-group` — *rect, `grid-column`, `justify-self`, `width`*
 *   3. ***se ele transborda o pai*** (`right` dele > `right` do pai)
 *   4. e o `.cor-amostra` de cada bolinha, *para ver a grelha que as dispoe*
 */

import fs from 'node:fs';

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
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const campo = document.querySelector(".appearance-controls");
  const grupo = document.querySelector(".appearance-custom-group");
  if (!campo || !grupo) return "sem .appearance-controls ou .appearance-custom-group";
  const rc = campo.getBoundingClientRect();
  const rg = grupo.getBoundingClientRect();
  const cg = getComputedStyle(grupo);
  const cc = getComputedStyle(campo);
  const bolinhas = [...grupo.querySelectorAll(".cor-amostra")].slice(0, 14).map((el) => {
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left), w: Math.round(r.width) };
  });
  // *a grelha que DISPOE as bolinhas*
  const grelha = grupo.querySelector(".cor-amostra")?.parentElement;
  const cgr = grelha ? getComputedStyle(grelha) : null;
  return {
    caixa: { x: Math.round(rc.left), right: Math.round(rc.right), w: Math.round(rc.width), cols: cc.gridTemplateColumns, display: cc.display },
    grupo: {
      x: Math.round(rg.left), right: Math.round(rg.right), w: Math.round(rg.width), h: Math.round(rg.height),
      gridColumn: cg.gridColumn, justifySelf: cg.justifySelf, display: cg.display,
      width: cg.width, margin: cg.margin, padding: cg.padding,
      transborda: Math.round(rg.right - rc.right),
    },
    grelhaDasBolinhas: cgr ? { display: cgr.display, cols: cgr.gridTemplateColumns, gap: cgr.gap, justify: cgr.justifyContent, w: Math.round(grelha.getBoundingClientRect().width) } : null,
    bolinhas,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(98));
  console.log(' O BLOCO «Cor personalizada» — transborda?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);

  await ev(cdp, '1. as caixas', MEDIR);

  // *e o print centrado no bloco*
  await ev(cdp, 'rolar até ao bloco', `(() => {
    const g = document.querySelector(".appearance-custom-group");
    g?.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(900);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\cor-personalizada.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
