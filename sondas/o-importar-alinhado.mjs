/**
 * language: JavaScript (ESM) — o Importar alinhado? medido e fotografado
 * file: sondas/o-importar-alinhado.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR VIU
 * ===========================================================================
 * *Com print:*
 *
 *     [ ]                                      <- o checkbox SOZINHO numa linha
 *     Importar uma lista publica do Spotify…   <- em NEGRITO, .78rem, e a sair da caixa
 *
 * ***E o texto do aviso a sair pela esquerda*** *— *por causa do `padding-left: 0`
 * que eu tinha posto no `.tutorial-corpo`.*
 *
 * O que se mede agora:
 *   1. o `<label>` da opção: `display`, `font-size`, `font-weight`, `max-width`
 *   2. o rect do checkbox e o rect do TEXTO — *estão lado a lado?*
 *   3. o rect dos parágrafos do Importar — *todos na MESMA esquerda?*
 *   4. e um print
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 180)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 560 ? t.slice(0, 560) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(92));
  console.log(' O IMPORTAR, ALINHADO?');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(400);
    const b = [...document.querySelectorAll("button")].find((x) => /importar/i.test(x.textContent || ""));
    if (!b) return "sem botao";
    b.click();
    await esperar(1600);
    return "ok";
  })()`);
  await espera(1200);

  await ev(cdp, '1. o label da opção', `(() => {
    const l = document.querySelector(".public-playlist-option");
    if (!l) return "sem .public-playlist-option";
    const cs = getComputedStyle(l);
    const rl = l.getBoundingClientRect();
    const input = l.querySelector("input");
    const ri = input ? input.getBoundingClientRect() : null;
    // *o texto e' um no de texto — mede-se com um Range*
    const no = [...l.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    let rt = null;
    if (no) { const range = document.createRange(); range.selectNodeContents(no); rt = range.getBoundingClientRect(); }
    return {
      display: cs.display, fontSize: cs.fontSize, fontWeight: cs.fontWeight, maxWidth: cs.maxWidth, gap: cs.gap,
      label: { x: Math.round(rl.left), w: Math.round(rl.width), h: Math.round(rl.height) },
      checkbox: ri ? { x: Math.round(ri.left), y: Math.round(ri.top), w: Math.round(ri.width) } : null,
      texto: rt ? { x: Math.round(rt.left), y: Math.round(rt.top), w: Math.round(rt.width) } : null,
      ladoALado: (ri && rt) ? (Math.abs(ri.top - rt.top) < 30 && rt.left > ri.right) : null,
    };
  })()`);

  await ev(cdp, '2. todos os filhos do dialogo', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const itens = [...d.querySelectorAll("p, label, .file-picker, .tutorial-aviso")].slice(0, 12);
    return itens.map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
               x: Math.round(r.left), w: Math.round(r.width) };
    });
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\importar-alinhado.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
