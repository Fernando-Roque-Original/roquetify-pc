/**
 * language: JavaScript (ESM) — prints das paginas, para olho humano
 * file: sondas/prints-das-paginas.mjs
 *
 * *Leva a app a cada rota, tira o print, e grava.* *E' a regua que nao mente.*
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

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  const rotas = ['home', 'search', 'library', 'history'];
  for (const rota of rotas) {
    await cdp.enviar('Runtime.evaluate', { expression: `location.hash = "#/${rota}"` });
    await new Promise((ok) => setTimeout(ok, 1500));
    // *rolar ao topo do contentor que rola*
    await cdp.enviar('Runtime.evaluate', {
      expression: `(() => { for (const e of document.querySelectorAll('*')) {
        if (e.scrollHeight > e.clientHeight + 40 && e.clientHeight > 200
            && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollTop = 0;
      } window.scrollTo(0, 0); })()`,
    });
    await new Promise((ok) => setTimeout(ok, 500));
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const nome = `backups/analise-visual/PAGINA-${rota}.png`;
    fs.writeFileSync(nome, Buffer.from(shot.data, 'base64'));
    console.log('  ' + nome.padEnd(48) + (fs.statSync(nome).size / 1024).toFixed(0) + ' KB');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
