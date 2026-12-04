/**
 * language: JavaScript (ESM) — o X do equalizador, medido e fotografado
 * file: sondas/o-x-do-equalizador.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE, e porque nao basta medir uma vez
 * ===========================================================================
 * *O operador:* ***«FALTOU O BOTAO DE X no equalizador».***
 *
 * ***E eu ja' tinha dado esse botao por bom uma vez*** *— *a 1a medicao dizia
 * «visivel, clicavel, dentro do painel» — *e media um rect de **16 x 35 px**.*
 *
 * > ### ***«16 px de largura e' uma fatia, nao um botao que se veja e se acerte.»***
 *
 * O que esta sonda mede, e desta vez olha para o que importa:
 *   1. o rect do botao — *e se chega aos `44x44` do resto do app*
 *   2. o rect do `<svg>` — *o icone desenha, ou e' um traco?*
 *   3. `elementFromPoint` no **CENTRO** do botao
 *   4. e um **print** do painel, para se ver o X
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
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 55000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(28)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(28)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 230)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(28)} ${t && t.length > 400 ? t.slice(0, 400) + '…' : t}`);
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
  console.log(' O X DO EQUALIZADOR');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'abrir o equalizador', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    const b = [...document.querySelectorAll("button")].find((x) => /equalizador/i.test(x.getAttribute("aria-label") || x.title || ""));
    if (!b) return "sem botao para abrir";
    b.click();
    await esperar(1400);
    return "ok";
  })()`);
  await espera(1200);

  const r = await ev(cdp, '1. o botao e o icone', `(() => {
    const p = document.querySelector("#eq-panel");
    if (!p) return "sem painel";
    const rp = p.getBoundingClientRect();
    const b = document.querySelector("#eq-close");
    if (!b) return { painel: { y: Math.round(rp.top) }, semBotao: true };
    const rb = b.getBoundingClientRect();
    const svg = b.querySelector("svg");
    const rs = svg ? svg.getBoundingClientRect() : null;
    const cs = getComputedStyle(b);
    const cx = Math.round(rb.left + rb.width / 2);
    const cy = Math.round(rb.top + rb.height / 2);
    const quem = document.elementFromPoint(cx, cy);
    return {
      painel: { y: Math.round(rp.top), h: Math.round(rp.height) },
      botao: { x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height) },
      icone: rs ? { w: Math.round(rs.width), h: Math.round(rs.height) } : null,
      display: cs.display, cor: cs.color,
      quemEstaNoCentro: quem ? (quem.id || quem.tagName).toString().slice(0, 24) : null,
      clicavel: Boolean(quem && (quem === b || b.contains(quem))),
    };
  })()`);
  void r;

  // *print da zona do painel*
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', clip: { x: 1440, y: 100, width: 480, height: 300, scale: 2 } }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\x-do-equalizador.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log(`  print: ${caminho}`);
  }

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
