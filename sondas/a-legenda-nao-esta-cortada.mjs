/**
 * language: JavaScript (ESM) — a legenda nasce ABAIXO da barra da janela?
 * file: sondas/a-legenda-nao-esta-cortada.mjs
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

const ABRIR = `
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const b = document.querySelector('#lyrics-toggle');
  if (b && b.getAttribute('aria-pressed') !== 'true') { b.click(); await esperar(800); }
  const p = document.querySelector('#lyrics-panel') || document.querySelector('.lyrics-panel');
  const barra = document.querySelector('.janela-barra');
  if (!p) return { erro: 'sem painel da letra' };
  const rp = p.getBoundingClientRect();
  const rb = barra ? barra.getBoundingClientRect() : null;
  const h2 = p.querySelector('h2');
  const rh = h2 ? h2.getBoundingClientRect() : null;
  return {
    barra: rb ? { h: Math.round(rb.height), fundo: Math.round(rb.bottom) } : 'sem barra',
    painel: { top: Math.round(rp.top), right: Math.round(rp.right), h: Math.round(rp.height) },
    titulo: rh ? { top: Math.round(rh.top), texto: (h2.textContent || '').trim() } : 'sem h2',
    escondido: p.hidden,
    // *o titulo esta' ABAIXO do fundo da barra?*
    tituloAbaixoDaBarra: (rh && rb) ? rh.top >= rb.bottom : null,
    // *e o painel?*
    painelAbaixoDaBarra: rb ? rp.top >= rb.bottom : null,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(74));
  console.log(' A LEGENDA NASCE ABAIXO DA BARRA DA JANELA?');
  console.log('='.repeat(74) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${ABRIR})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a barra da janela ... ' + JSON.stringify(v.barra));
  console.log('  o painel da letra ... ' + JSON.stringify(v.painel));
  console.log('  o titulo «Letra» .... ' + JSON.stringify(v.titulo));
  console.log('  o painel escondido .. ' + v.escondido);
  console.log('');
  console.log('  o painel abaixo da barra .. ' + v.painelAbaixoDaBarra);
  console.log('  o titulo abaixo da barra .. ' + v.tituloAbaixoDaBarra);

  await new Promise((ok) => setTimeout(ok, 500));
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('backups/analise-visual/LEGENDA-CORRIGIDA.png', Buffer.from(shot.data, 'base64'));
  console.log('\n  o print ..... backups/analise-visual/LEGENDA-CORRIGIDA.png');

  console.log('\n' + '='.repeat(74));
  if (v.tituloAbaixoDaBarra === true) {
    console.log('  >>> O titulo esta\' ABAIXO da barra: nao ha\' corte.');
  } else {
    console.log('  >>> AINDA CORTA: o titulo comeca antes do fim da barra.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
