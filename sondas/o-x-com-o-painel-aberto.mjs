/**
 * language: JavaScript (ESM) — o X do equalizador, COM O PAINEL ABERTO (a serio)
 * file: sondas/o-x-com-o-painel-aberto.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA E' DIFERENTE DAS OUTRAS
 * ===========================================================================
 * *Duas tentativas anteriores falharam por **nao abrirem o painel** e medirem
 * `w:0 h:0` como se fosse um defeito.*
 *
 * ***Esta espera ate' o painel estar realmente aberto*** *e, se nao abrir,
 * **diz o motivo e para**.* *Nao mede lixo.*
 *
 * E mede o que interessa ao operador, que disse apenas:* ***«FALTOU O BOTAO DE X
 * no equalizador»*** *— *logo:*
 *
 *   1. o painel esta' aberto? (`hidden === false` e `w/h > 0`)
 *   2. o `#eq-close` existe, e com que rect?
 *   3. o `<svg>` do X desenha, ou e' um traco?
 *   4. `elementFromPoint` no CENTRO do botao devolve-o?
 *   5. **print recortado** do canto superior direito do painel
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 180)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 430 ? t.slice(0, 430) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ABERTO = `(() => {
  const p = document.querySelector("#eq-panel");
  if (!p) return { existe: false };
  const r = p.getBoundingClientRect();
  return { existe: true, hidden: p.hidden, w: Math.round(r.width), h: Math.round(r.height), aberto: !p.hidden && r.width > 0 && r.height > 0 };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(92));
  console.log(' O X DO EQUALIZADOR — com o painel ABERTO');
  console.log('='.repeat(92) + '\n');

  // ---- 0. fechar tudo o que possa interferir ----
  await ev(cdp, 'limpar a tela', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    ["#queue-panel", "#mais-ouvidos", "#eq-panel"].forEach((s) => {
      const el = document.querySelector(s);
      if (el && !el.hidden) el.hidden = true;
    });
    return "ok";
  })()`);
  await espera(600);

  // ---- 1. encontrar E CLICAR no botao de abrir ----
  await ev(cdp, '1. clique no abridor', `(() => {
    const candidatos = [...document.querySelectorAll("button")];
    const b = candidatos.find((x) => /Abrir equalizador/i.test(x.getAttribute("aria-label") || x.title || ""));
    if (!b) return { erro: "sem botao", amostra: candidatos.slice(0, 6).map((x) => (x.getAttribute("aria-label") || x.title || x.textContent || "").trim().slice(0, 24)) };
    b.click();
    return { clicou: (b.getAttribute("aria-label") || b.title || "").slice(0, 40) };
  })()`);

  // ---- 2. esperar ate' abrir (ate' 6 s) ----
  let estado = null;
  for (let i = 0; i < 12; i++) {
    await espera(500);
    estado = await ev(cdp, `  espera ${i + 1}`, ABERTO);
    if (estado?.aberto) break;
  }
  if (!estado?.aberto) {
    console.log('\n  *** O PAINEL NAO ABRIU — nao ha o que medir ***');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  // ---- 3. medir o botao e o icone ----
  const r = await ev(cdp, '2. o botao e o icone', `(() => {
    const b = document.querySelector("#eq-close");
    if (!b) return { temBotao: false };
    const rb = b.getBoundingClientRect();
    const svg = b.querySelector("svg");
    const rs = svg ? svg.getBoundingClientRect() : null;
    const cs = getComputedStyle(b);
    const cx = Math.round(rb.left + rb.width / 2);
    const cy = Math.round(rb.top + rb.height / 2);
    const quem = document.elementFromPoint(cx, cy);
    return {
      rect: { x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height) },
      icone: rs ? { w: Math.round(rs.width), h: Math.round(rs.height) } : null,
      display: cs.display, cor: cs.color,
      noCentro: quem ? (quem === b ? "o proprio botao" : (quem.id || quem.tagName).toString().slice(0, 26)) : null,
      clicavel: Boolean(quem && (quem === b || b.contains(quem))),
    };
  })()`);
  void r;

  // ---- 4. print do canto superior direito do painel ----
  const painel = await ev(cdp, '3. o painel', `(() => {
    const p = document.querySelector("#eq-panel");
    const r = p.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  })()`);
  if (painel) {
    const shot = await cdp.enviar('Page.captureScreenshot', {
      format: 'png',
      clip: { x: painel.x, y: painel.y, width: painel.w, height: Math.min(160, painel.h), scale: 2 },
    }).catch(() => null);
    if (shot?.data) {
      const caminho = process.env.TEMP + '\\x-equalizador-aberto.png';
      fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
      console.log('  print: ' + caminho);
    }
  }

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
