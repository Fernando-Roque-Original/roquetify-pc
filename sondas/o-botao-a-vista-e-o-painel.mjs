/**
 * language: JavaScript (ESM) — o botao «Mais ouvidos» a vista, e o painel aberto
 * file: sondas/o-botao-a-vista-e-o-painel.mjs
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

const MEDIR_BOTAO = `
() => {
  const b = document.querySelector('#mais-ouvidos-open');
  if (!b) return { erro: 'sem botao' };
  const r = b.getBoundingClientRect();
  const cs = getComputedStyle(b);
  // *o que esta' por baixo do ponto central do botao*
  const cx = Math.round(r.left + r.width / 2);
  const cy = Math.round(r.top + r.height / 2);
  const porBaixo = document.elementFromPoint(cx, cy);
  return {
    texto: (b.textContent || '').trim(),
    rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
    visivel: r.width > 0 && r.height > 0,
    cor: cs.color,
    fundo: cs.backgroundColor,
    borda: cs.borderColor,
    porBaixo: porBaixo ? (porBaixo.id || porBaixo.className || porBaixo.tagName) : 'nada',
    porBaixoE: porBaixo === b ? 'o proprio botao' : 'OUTRA COISA',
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
  console.log(' O BOTAO «MAIS OUVIDOS» A VISTA, E O PAINEL');
  console.log('='.repeat(72) + '\n');

  // ir para Recentes e ao topo
  await cdp.enviar('Runtime.evaluate', { expression: 'location.hash = "#/history"' });
  await new Promise((ok) => setTimeout(ok, 1600));
  await cdp.enviar('Runtime.evaluate', { expression: 'window.scrollTo(0, 0); document.querySelector("main")?.scrollTo?.(0, 0);' });
  await new Promise((ok) => setTimeout(ok, 700));

  const r1 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${MEDIR_BOTAO})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const b = r1.result.value;
  console.log('  o botao:');
  console.log('    texto ....... «' + (b.texto || '?') + '»');
  console.log('    rect ........ ' + JSON.stringify(b.rect));
  console.log('    visivel ..... ' + b.visivel);
  console.log('    cor ......... ' + b.cor);
  console.log('    fundo ....... ' + b.fundo);
  console.log('    por baixo ... ' + b.porBaixo + '  (' + b.porBaixoE + ')');

  // abrir o painel
  await cdp.enviar('Runtime.evaluate', {
    expression: `document.querySelector('#mais-ouvidos-open')?.click()`,
  });
  await new Promise((ok) => setTimeout(ok, 900));

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('backups/analise-visual/MAIS-OUVIDOS-TOPO.png', Buffer.from(shot.data, 'base64'));
  console.log('\n  o print ..... backups/analise-visual/MAIS-OUVIDOS-TOPO.png');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
