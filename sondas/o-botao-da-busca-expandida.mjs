/**
 * language: JavaScript (ESM) — o botao da BUSCA EXPANDIDA: existe, muda de cor, muda a busca
 * file: sondas/o-botao-da-busca-expandida.mjs
 *
 * ===========================================================================
 * O QUE SE VERIFICA, e por esta ordem
 * ===========================================================================
 * *O operador:* ***«um botao que ativa a busca expandida … para confirmar que
 * esta ligado ele fica na cor do destaque; se estiver sem cor e' porque esta
 * desligado — *tipo o do cache*».***
 *
 *   1. o botao existe, e' visivel, e tem `aria-pressed="false"` no inicio
 *   2. **o desenho**: `background` e `color` com o botao desligado
 *   3. clicar -> `aria-pressed="true"` e o `background` passa a `var(--brand)`
 *   4. clicar outra vez -> volta a desligado
 *   5. e o **estado persiste** (o `localStorage`)
 *   6. e a busca envia `expandida=1` quando esta' ligado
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(28)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(28)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 180)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(28)} ${t && t.length > 520 ? t.slice(0, 520) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ESTADO = `(() => {
  const b = document.querySelector("#busca-expandida");
  if (!b) return "*** O BOTAO NAO EXISTE ***";
  const cs = getComputedStyle(b);
  const r = b.getBoundingClientRect();
  return {
    texto: (b.textContent || "").trim(),
    ariaPressed: b.getAttribute("aria-pressed"),
    rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    visivel: r.width > 0 && r.height > 0,
    background: cs.backgroundColor,
    color: cs.color,
    border: cs.border,
    borderRadius: cs.borderRadius,
    cursor: cs.cursor,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(96));
  console.log(' O BOTAO DA BUSCA EXPANDIDA');
  console.log('='.repeat(96) + '\n');

  // *garantir que comeca desligado*
  await ev(cdp, 'limpar o estado', `(() => { localStorage.removeItem("roquetify:busca-expandida"); location.reload(); return "reload"; })()`);
  await espera(6000);
  const cdp2 = await conectar(9333);
  await cdp2.enviar('Runtime.enable');
  await espera(1500);

  await ev(cdp2, '1. DESLIGADO', ESTADO);

  // *o `--brand` do tema, para comparar*
  await ev(cdp2, '  o --brand', `(() => getComputedStyle(document.documentElement).getPropertyValue("--brand").trim())()`);

  console.log('\n  ── clicar (vai recarregar) ──');
  await ev(cdp2, '2. clicar', `(() => { document.querySelector("#busca-expandida").click(); return "clicado"; })()`);
  await espera(6000);
  const cdp3 = await conectar(9333);
  await cdp3.enviar('Runtime.enable');
  await espera(1500);

  await ev(cdp3, '3. LIGADO depois do reload', ESTADO);
  await ev(cdp3, '  o localStorage', `(() => localStorage.getItem("roquetify:busca-expandida"))()`);

  const shot = await cdp3.enviar('Page.captureScreenshot', { format: 'png', clip: { x: 280, y: 34, width: 1200, height: 80, scale: 2 } }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\botao-busca-expandida.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n  ── clicar outra vez ──');
  await ev(cdp3, '4. desligar', `(() => { document.querySelector("#busca-expandida").click(); return "clicado"; })()`);
  await espera(6000);
  const cdp4 = await conectar(9333);
  await cdp4.enviar('Runtime.enable');
  await espera(1500);
  await ev(cdp4, '5. voltou a DESLIGADO?', ESTADO);
  await ev(cdp4, '  o localStorage', `(() => localStorage.getItem("roquetify:busca-expandida"))()`);

  console.log('\n' + '='.repeat(96));
  for (const c of [cdp, cdp2, cdp3, cdp4]) { try { c.ws.close(); } catch { /* ok */ } }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
