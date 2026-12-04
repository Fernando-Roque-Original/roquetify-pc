/**
 * language: JavaScript (ESM) — recarrega sem cache e mede o `#offline-filter`
 * file: sondas/recarrega-e-mede-o-offline.mjs
 *
 * *O browser estava num estado inconsistente: o `data-theme` dizia `dark`, mas
 * o `--brand` medido era o do `paper` (`#F56BA8`, quando o `dark` e' `#1ed760`).*
 *
 * ***Sinal de que o CSS e os atributos estavam desalinhados por sondas
 * anteriores.*** *Este ficheiro recarrega com `ignoreCache` e mede de novo.*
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

const MEDIR = `
() => {
  const raiz = getComputedStyle(document.documentElement);
  const b = document.querySelector('#offline-filter');
  const cs = b ? getComputedStyle(b) : null;
  return {
    tema: document.documentElement.getAttribute('data-theme') || 'dark',
    text: raiz.getPropertyValue('--text').trim(),
    brand: raiz.getPropertyValue('--brand').trim(),
    ligado: b ? b.getAttribute('aria-pressed') : 'sem botao',
    cor: cs ? cs.color : '-',
    fundo: cs ? cs.backgroundColor : '-',
    folhas: document.styleSheets.length,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');

  await cdp.enviar('Page.reload', { ignoreCache: true });
  console.log('  a recarregar sem cache...');
  await new Promise((ok) => setTimeout(ok, 6000));

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${MEDIR})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v = r.result.value;

  console.log('\n  o tema ....... ' + v.tema);
  console.log('  `--text` ..... ' + v.text);
  console.log('  `--brand` .... ' + v.brand);
  console.log('  as folhas .... ' + v.folhas);
  console.log('');
  console.log('  #offline-filter:');
  console.log('    ligado ...... ' + v.ligado);
  console.log('    cor ......... ' + v.cor);
  console.log('    fundo ....... ' + v.fundo);

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
