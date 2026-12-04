/**
 * language: JavaScript (ESM) — que elemento e' o disco, e o `--pulso` existe?
 * file: sondas/onde-vive-o-pulso.mjs
 */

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

const FUNCAO = `
() => {
  const saida = { elementos: [], comPulso: [] };
  for (const e of document.querySelectorAll('*')) {
    const cls = typeof e.className === 'string' ? e.className : '';
    if (cls && /vitrine|capa|aro|disco/i.test(cls)) {
      saida.elementos.push(cls.slice(0, 60));
    }
    const v = e.style && e.style.getPropertyValue ? e.style.getPropertyValue('--pulso') : '';
    if (v) saida.comPulso.push((cls || e.id || e.tagName).slice(0, 50) + ' = ' + v);
  }
  saida.varCss = getComputedStyle(document.documentElement).getPropertyValue('--pulso');
  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Page.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  const v = r.result.value;

  console.log('  os elementos da vitrine/capa:');
  for (const e of (v.elementos || []).slice(0, 20)) console.log('    ' + e);
  console.log('\n  os que tem `--pulso` no style:');
  if (!v.comPulso || !v.comPulso.length) console.log('    (nenhum)');
  else for (const e of v.comPulso) console.log('    ' + e);
  console.log('\n  o `--pulso` na raiz ... ' + (v.varCss || '(vazio)'));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
