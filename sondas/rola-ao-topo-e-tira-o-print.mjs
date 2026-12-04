/**
 * language: JavaScript (ESM) — rola ao topo de verdade e tira o print
 * file: sondas/rola-ao-topo-e-tira-o-print.mjs
 */

import fs from 'node:fs';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const pag = lista.filter((t) => t.type === 'page');
  const alvo = pag.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || pag[0];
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
  });
  return { ws, enviar, alvo };
}

const ROLAR = `
() => {
  // *quem e' o contentor que rola? procuro um com scrollHeight > clientHeight*
  let rolador = null;
  for (const e of document.querySelectorAll('*')) {
    if (e.scrollHeight > e.clientHeight + 40 && e.clientHeight > 200) {
      const cs = getComputedStyle(e);
      if (/(auto|scroll)/.test(cs.overflowY)) { rolador = e; break; }
    }
  }
  const alvos = [document.scrollingElement, document.documentElement, document.body];
  if (rolador) alvos.push(rolador);
  const antes = alvos.map((e) => (e ? Math.round(e.scrollTop) : -1));
  for (const e of alvos) { if (e) e.scrollTop = 0; }
  // *e o botao volta ao sitio?*
  const b = document.querySelector('#mais-ouvidos-open');
  const r = b ? b.getBoundingClientRect() : null;
  return {
    rolador: rolador ? (rolador.id || rolador.className || rolador.tagName) : 'nenhum',
    antes,
    agoraY: r ? Math.round(r.top) : null,
    visivelNaTela: r ? (r.top >= 0 && r.bottom <= window.innerHeight) : false,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(72));
  console.log(' ROLAR AO TOPO E VER O BOTAO');
  console.log('='.repeat(72) + '\n');

  await cdp.enviar('Runtime.evaluate', { expression: 'location.hash = "#/history"' });
  await new Promise((ok) => setTimeout(ok, 1600));

  const r1 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${ROLAR})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v = r1.result.value;
  console.log('  o contentor que rola .. ' + v.rolador);
  console.log('  os scrollTop antes .... ' + JSON.stringify(v.antes));
  console.log('  o botao agora em y .... ' + v.agoraY);
  console.log('  visivel na tela ....... ' + v.visivelNaTela);

  await new Promise((ok) => setTimeout(ok, 500));
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('backups/analise-visual/RECENTES-TOPO.png', Buffer.from(shot.data, 'base64'));
  console.log('\n  o print ..... backups/analise-visual/RECENTES-TOPO.png');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
