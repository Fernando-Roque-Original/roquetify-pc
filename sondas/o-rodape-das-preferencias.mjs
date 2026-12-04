/**
 * language: JavaScript (ESM) — o rodapé das Preferências: onde está, e quem passa por baixo
 * file: sondas/o-rodape-das-preferencias.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * ***«mesmo erro no footter na aba preferencias a div do abrir no spotify esta
 * descolando e esta mostrando o conteudo — *esta com folga ali na parte de
 * baixo».***
 *
 * *O print mostra as bolinhas de cor **cortadas** e a frase «#F56BA8…» a passar
 * **por baixo** do rodapé opaco.*
 *
 * ***A suspeita, lida no CSS:***
 *
 *     L6554  .source-dialog form > .dialog-actions {
 *              margin-inline: -24px;
 *              margin-bottom: ***-24px***          <- sai do formulario pelo fundo
 *              padding: 14px 24px 24px;
 *              background: var(--raised);       <- opaco
 *            }
 *
 * O que esta sonda mede:
 *   1. o rodapé: rect, `background`, `position`, `margin`
 *   2. o `padding` de baixo do `form` — *e se ele corresponde 'a altura do rodapé*
 *   3. ***o fundo do formulário vs o fundo do rodapé*** *— *se o rodapé passa
 *      do formulário, ele esta' "descolado"*
 *   4. e quem está por baixo dele (com `elementFromPoint`)
 */

import fs from 'node:fs';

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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 160)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O RODAPE DAS PREFERENCIAS');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(500);
    document.querySelector("#source-settings")?.click();
    await esperar(1800);
    return { aberto: Boolean(document.querySelector("#source-dialog")?.open) };
  })()`);
  await espera(1200);

  await ev(cdp, '1. rolar ao fundo', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    d.scrollTop = d.scrollHeight;
    return { scrollTop: d.scrollTop, scrollHeight: d.scrollHeight, clientHeight: d.clientHeight };
  })()`);
  await espera(800);

  await ev(cdp, '2. o rodape e o form', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const ra = d.querySelector(".dialog-actions");
    if (!form || !ra) return "sem form ou sem dialog-actions";
    const rd = d.getBoundingClientRect(), rf = form.getBoundingClientRect(), rr = ra.getBoundingClientRect();
    const csa = getComputedStyle(ra), csf = getComputedStyle(form), csd = getComputedStyle(d);
    return {
      dialogo: { y: Math.round(rd.top), fundo: Math.round(rd.bottom), h: Math.round(rd.height), padding: csd.padding, overflowY: csd.overflowY },
      form: { y: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height), paddingBottom: csf.paddingBottom },
      acoes: {
        y: Math.round(rr.top), fundo: Math.round(rr.bottom), h: Math.round(rr.height),
        position: csa.position, bottom: csa.bottom, zIndex: csa.zIndex,
        margin: csa.margin, padding: csa.padding,
        background: csa.backgroundColor,
      },
      oRodapePassaDoForm: Math.round(rr.bottom - rf.bottom),
      oRodapePassaDoDialogo: Math.round(rr.bottom - rd.bottom),
      paddingDoFormCobreORodape: Math.round(parseFloat(csf.paddingBottom)) >= Math.round(rr.height),
    };
  })()`);

  await ev(cdp, '3. quem esta atras do rodape', `(() => {
    const d = document.querySelector("#source-dialog");
    const ra = d.querySelector(".dialog-actions");
    if (!ra) return "sem dialog-actions";
    const rr = ra.getBoundingClientRect();
    const y = Math.round(rr.top + 8);
    const xs = [Math.round(rr.left + 30), Math.round(rr.left + rr.width / 2), Math.round(rr.right - 30)];
    return xs.map((x) => {
      const el = document.elementFromPoint(x, Math.min(y, innerHeight - 2));
      return { x, quem: el ? (el.id || String(el.className) || el.tagName).toString().slice(0, 34) : null };
    });
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\rodape-preferencias.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
