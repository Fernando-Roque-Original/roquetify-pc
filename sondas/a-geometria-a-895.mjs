/**
 * language: JavaScript (ESM) — a geometria a 895 x 1032 (o tamanho da imagem do operador)
 * file: sondas/a-geometria-a-895.mjs
 *
 * ===========================================================================
 * A CONTRADICAO QUE FALTA RESOLVER
 * ===========================================================================
 * ***A 1920 x 1032 (`o-fieldset-fecha-antes.mjs`):***
 *
 *     o fieldset ... y=-574  -> ***1014***   (h=1588)
 *     o grupo ...... y=286   ->  428
 *     ***grupoSaiDoFieldsetPorBaixo: -585***   (dentro)
 *
 * ***Mas a imagem do operador (895 x 1032) mostra a borda de baixo da caixa a
 * passar ENTRE o «Destaque» e a «Cor personalizada».***
 *
 * > *«E' como se tivessem duas divs uma em cima da outra.»*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ
 * ---------------------------------------------------------------------------
 * *Repete a medição **exatamente a 895 x 1032**, com o bloco rolado ao centro,
 * e responde a tres perguntas:*
 *
 *   1. o grupo sai por baixo do fieldset?  (`> 0` = sai)
 *   2. e o **fieldset pinta a borda de baixo** onde?  *-> `rect.fundo`*
 *   3. ***o `scrollTop` do dialogo`*** *— *se o fieldset comecar muito acima do
 *      topo, a borda e' desenhada la' em cima e o conteudo passa por cima*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 40000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1400 ? t.slice(0, 1400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const GEOMETRIA = `(() => {
  const d = document.querySelector("#source-dialog");
  const f = document.querySelector(".appearance-controls");
  const g = document.querySelector("#appearance-custom-group");
  if (!d || !f || !g) return "faltam";
  const rf = f.getBoundingClientRect(), rg = g.getBoundingClientRect(), rd = d.getBoundingClientRect();
  return {
    janela: { w: innerWidth, h: innerHeight },
    dialogo: { y: Math.round(rd.top), centroVisivel: Math.round(rd.top + d.clientHeight), clientH: d.clientHeight, scrollTop: Math.round(d.scrollTop), scrollH: d.scrollHeight },
    fieldset: { y: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height), x: Math.round(rf.left), right: Math.round(rf.right) },
    grupo: { y: Math.round(rg.top), fundo: Math.round(rg.bottom), h: Math.round(rg.height), x: Math.round(rg.left), right: Math.round(rg.right) },
    grupoSai: Math.round(rg.bottom - rf.bottom),
    grupoComecaDepois: Math.round(rg.top - rf.top),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A GEOMETRIA A 895 x 1032 — o tamanho da imagem do operador');
  console.log('='.repeat(98) + '\n');

  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 895, height: 1032, deviceScaleFactor: 1, mobile: false });
  await espera(1500);

  await ev(cdp, '1. abrir + Personalizado', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => { try { x.close(); } catch {} });
    document.querySelector("#source-settings").click();
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (sel) { sel.value = "custom"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    return "ok";
  })()`);
  await espera(2200);

  await ev(cdp, '2. rolar até ao «Destaque»', `(() => {
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    sel?.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(900);

  await ev(cdp, '3. a geometria', GEOMETRIA);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\geometria-895.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
