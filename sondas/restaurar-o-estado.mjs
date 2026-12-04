/**
 * language: JavaScript (ESM) — restaurar o nome da playlist, e confirmar que o resto esta' limpo
 * file: sondas/restaurar-o-estado.mjs
 *
 * *As sondas do renomear trocaram o nome da playlist. Aqui ele volta ao que era,
 * e o estado das PASTAS fica a vista.*
 *
 * ***Nada e' apagado por nome — *so' se repoe um nome que a sonda mudou.***
 */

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

const EXPR = `
(() => {
  const NOMES_DE_SONDA = ['Sonda ve', 'Sonda excepcao', 'Sonda instantes', 'Nome da sonda passo a passo', 'Nome novo da sonda'];
  const l = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  const consertadas = [];
  for (const p of l) {
    if (NOMES_DE_SONDA.includes(p.nome)) {
      consertadas.push(p.nome);
      p.nome = 'Minha playlist';
    }
  }
  if (consertadas.length) localStorage.setItem('roquetify:playlists', JSON.stringify(l));

  const d = JSON.parse(localStorage.getItem('roquetify:pastas') || '{}');
  return {
    nomesConsertados: consertadas,
    playlists: l.map((p) => p.nome),
    pastas: (d.pastas || []).map((p) => p.nome),
    ordem: (d.ordem || []).length,
  };
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(70));
  console.log(' RESTAURAR O ESTADO');
  console.log('='.repeat(70) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: EXPR, returnByValue: true, timeout: 20000,
  }).catch((e) => ({ __erro: e.message }));

  if (r.__erro || r.exceptionDetails) {
    console.log('  ERRO: ' + (r.__erro || String(r.exceptionDetails?.exception?.description || '').slice(0, 200)));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  const v = r.result.value;
  console.log('  nomes consertados .... ' + JSON.stringify(v.nomesConsertados));
  console.log('  as playlists ......... ' + JSON.stringify(v.playlists));
  console.log('  as pastas ............ ' + JSON.stringify(v.pastas));
  console.log('  itens na ordem ....... ' + v.ordem);

  await cdp.enviar('Page.reload', { ignoreCache: false }).catch(() => {});
  console.log('\n  a pagina recarregou — *o estado esta\' limpo*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
