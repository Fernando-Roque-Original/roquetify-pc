/**
 * language: JavaScript (ESM) — a regra do `top` que a legenda RECEBE
 * file: sondas/a-regra-do-top-da-legenda.mjs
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

const MEDIR = `
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const painel = document.querySelector('#lyrics-panel');
  const barra = document.querySelector('.janela-barra');
  if (!painel) return { erro: 'sem #lyrics-panel' };

  // *abrir pelo proprio elemento — o hidden e' o que o handler tambem muda*
  painel.hidden = false;
  await esperar(400);

  const cs = getComputedStyle(painel);
  const rp = painel.getBoundingClientRect();
  const rb = barra ? barra.getBoundingClientRect() : null;
  const h2 = painel.querySelector('h2');
  const rh = h2 ? h2.getBoundingClientRect() : null;
  const raiz = getComputedStyle(document.documentElement);

  const out = {
    varDaBarra: raiz.getPropertyValue('--altura-da-barra-da-janela').trim(),
    topCalculado: cs.top,
    barra: rb ? { h: Math.round(rb.height), bottom: Math.round(rb.bottom) } : 'sem barra',
    painel: { top: Math.round(rp.top), h: Math.round(rp.height), w: Math.round(rp.width) },
    tituloTop: rh ? Math.round(rh.top) : '-',
    tituloAbaixoDaBarra: (rh && rb) ? rh.top >= rb.bottom : null,
    painelAbaixoDaBarra: rb ? rp.top >= rb.bottom : null,
  };

  // *fechar de novo*
  painel.hidden = true;
  return out;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(74));
  console.log(' A REGRA DO `top` QUE A LEGENDA RECEBE');
  console.log('='.repeat(74) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${MEDIR})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a variavel da barra .. ' + (v.varDaBarra || '(vazia)'));
  console.log('  o `top` calculado ... ' + v.topCalculado);
  console.log('  a barra .............. ' + JSON.stringify(v.barra));
  console.log('  o painel ............. ' + JSON.stringify(v.painel));
  console.log('  o titulo em y ........ ' + v.tituloTop);
  console.log('');
  console.log('  o painel abaixo da barra .. ' + v.painelAbaixoDaBarra);
  console.log('  o titulo abaixo da barra .. ' + v.tituloAbaixoDaBarra);

  console.log('\n' + '='.repeat(74));
  if (v.tituloAbaixoDaBarra === true) {
    console.log('  >>> CORRIGIDO: o titulo comeca depois da barra.');
  } else {
    console.log('  >>> AINDA CORTA.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
