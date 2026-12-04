/**
 * language: JavaScript (ESM) — escolher «Personalizado» deixa o bloco cortado?
 * file: sondas/o-bloco-cortado-pela-vista.mjs
 *
 * ===========================================================================
 * A ULTIMA HIPOTESE, e a unica que falta
 * ===========================================================================
 * *A 1920 px o bloco esta' **DENTRO** da caixa (`saiPorBaixo: -585`) e nada o
 * atravessa (print `grupo-1920.png`).*
 *
 * ***Logo o «cortado» da imagem 1 do operador nao e' uma borda: e' a DOBRA DO
 * DIALOGO.*** *O `<dialog>` tem `overflow-y: auto` e a sua area visivel acaba
 * antes do bloco chegar.*
 *
 * *E o mecanismo e' este:*
 *
 *     ao escolher «Personalizado», o grupo passa de `hidden` a visivel
 *     -> o conteudo CRESCE 142 px
 *     -> e o `scrollTop` NAO acompanha
 *     -> o bloco nasce POR BAIXO da dobra, *cortado*
 *
 * O que esta sonda faz, **a 1920 x 1079** *(o tamanho da imagem 1):*
 *   1. abre as Preferências com o destaque em **Escuro**
 *   2. rola **ate' ao <select> «Destaque»** (onde o operador estava)
 *   3. muda para «Personalizado»
 *   4. mede: o rect do grupo vs o **fundo visivel** do dialogo (`clientHeight`)
 *      -> ***se o grupo ficar ABAIXO dessa linha, esta' cortado***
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(24)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O BLOCO FICA CORTADO PELA DOBRA DO DIALOGO?');
  console.log('='.repeat(98) + '\n');

  // *o tamanho da imagem 1*
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 1919, height: 1079, deviceScaleFactor: 1, mobile: false });
  await espera(1200);

  await ev(cdp, '1. destaque em Escuro', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2000);

  await ev(cdp, '2. rolar até ao «Destaque»', `(() => {
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (!sel) return "sem select";
    // *volta ao valor NAO personalizado (o do operador antes de mudar)*
    const naoCustom = [...sel.options].find((o) => o.value !== "custom");
    if (naoCustom) { sel.value = naoCustom.value; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    sel.scrollIntoView({ block: "center" });
    const d = document.querySelector("#source-dialog");
    return { valor: sel.value, scrollTop: Math.round(d.scrollTop) };
  })()`);
  await espera(1200);

  const antes = await ev(cdp, '3. ANTES de mudar', `(() => {
    const d = document.querySelector("#source-dialog");
    const rd = d.getBoundingClientRect();
    return {
      dialogo: { y: Math.round(rd.top), fundo: Math.round(rd.bottom), clientH: d.clientHeight },
      dobra: Math.round(rd.top + d.clientHeight),
      scrollTop: Math.round(d.scrollTop),
    };
  })()`);
  void antes;

  await ev(cdp, '4. mudar para Personalizado', `(() => {
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    sel.value = "custom";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return { agora: sel.value };
  })()`);
  await espera(1500);

  await ev(cdp, '5. DEPOIS — o bloco', `(() => {
    const d = document.querySelector("#source-dialog");
    const g = document.querySelector("#appearance-custom-group");
    const rd = d.getBoundingClientRect();
    const rg = g ? g.getBoundingClientRect() : null;
    const dobra = rd.top + d.clientHeight;
    return {
      dialogo: { y: Math.round(rd.top), fundo: Math.round(rd.bottom), clientH: d.clientHeight },
      dobra: Math.round(dobra),
      grupo: rg ? { y: Math.round(rg.top), fundo: Math.round(rg.bottom), h: Math.round(rg.height) } : null,
      scrollTop: Math.round(d.scrollTop),
      scrollH: d.scrollHeight,
      cortadoEmBaixo: rg ? Math.round(rg.bottom - dobra) : null,
      visivelAte: rg ? Math.round(Math.min(rg.bottom, dobra) - rg.top) + " de " + Math.round(rg.height) : null,
    };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\bloco-cortado.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
