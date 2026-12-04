/**
 * language: JavaScript (ESM) — repoe o tema gravado
 * file: sondas/repoe-o-tema.mjs
 *
 * *A sonda `os-botoes-nos-doze-temas.mjs` troca o `data-theme` oito vezes e
 * **nao repoe** — *logo deixa o app no ultimo tema medido (`retroblur`).*
 *
 * *Esta sonda le a preferencia gravada e poe-la de volta.*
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

const LE = `
() => {
  const achados = [];
  for (const k of Object.keys(localStorage)) {
    const v = localStorage.getItem(k);
    if (/tema|theme/i.test(k)) achados.push(k + ' = ' + String(v).slice(0, 80));
  }
  return {
    atributo: document.documentElement.getAttribute('data-theme'),
    chaves: achados,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${LE})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v = r.result.value;
  console.log('  o `data-theme` agora ... ' + (v.atributo || '(nenhum — o `dark`)'));
  console.log('  as chaves de tema:');
  if (!v.chaves.length) console.log('    (nenhuma no localStorage)');
  else for (const c of v.chaves) console.log('    ' + c);

  // *voltar ao que estava gravado: recarregar a pagina faz o app ler a preferencia*
  await cdp.enviar('Page.enable');
  await cdp.enviar('Page.reload', { ignoreCache: false });
  await new Promise((ok) => setTimeout(ok, 4000));

  const r2 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${LE})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v2 = r2.result.value;
  console.log('\n  depois do reload ..... ' + (v2.atributo || '(nenhum — o `dark`)'));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
