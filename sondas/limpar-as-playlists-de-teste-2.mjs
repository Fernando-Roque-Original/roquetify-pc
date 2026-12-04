/**
 * language: JavaScript (ESM) — limpa as playlists de teste pela chave certa
 * file: sondas/limpar-as-playlists-de-teste-2.mjs
 *
 * *A 1.a versao procurava `globalThis.getLibrary` — *que nao existe: as funcoes
 * vivem no `setupQoL`.*
 *
 * ***A chave esta' no `playlists.mjs`: `roquetify:playlists`.*** *E' essa que se
 * le^ e se grava.*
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

const TODAS = `
() => {
  const bruto = localStorage.getItem('roquetify:playlists');
  let lista = [];
  try { lista = JSON.parse(bruto || '[]'); } catch (e) { return { erro: 'JSON invalido', bruto: String(bruto).slice(0, 200) }; }
  return {
    chave: 'roquetify:playlists',
    total: Array.isArray(lista) ? lista.length : -1,
    nomes: Array.isArray(lista) ? lista.map((p) => p && p.nome) : [],
    // *as do teste — o nome que as sondas usaram, e o padrao «Nova playlist»*
    deTeste: Array.isArray(lista)
      ? lista.filter((p) => /^(teste do sonda|nova playlist)/i.test(String((p && p.nome) || '').trim()))
          .map((p) => ({ id: p.id, nome: p.nome, faixas: (p.faixas || []).length }))
      : [],
  };
}
`;

const LIMPAR = `
() => {
  const bruto = localStorage.getItem('roquetify:playlists');
  let lista = [];
  try { lista = JSON.parse(bruto || '[]'); } catch (e) { return { erro: 'JSON invalido' }; }
  if (!Array.isArray(lista)) return { erro: 'nao e array' };
  const antes = lista.length;
  const ficam = lista.filter((p) => !/^(teste do sonda|nova playlist)/i.test(String((p && p.nome) || '').trim()));
  localStorage.setItem('roquetify:playlists', JSON.stringify(ficam));
  return { antes, depois: ficam.length, saiu: antes - ficam.length, ficaram: ficam.map((p) => p.nome) };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(76));
  console.log(' LIMPAR AS PLAYLISTS DE TESTE (pela chave `roquetify:playlists`)');
  console.log('='.repeat(76) + '\n');

  const r1 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${TODAS})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  if (r1.exceptionDetails) {
    console.log('  excepcao: '
      + String(r1.exceptionDetails.exception && r1.exceptionDetails.exception.description).slice(0, 300));
  }
  const v1 = r1.result.value;
  if (!v1 || v1.erro) {
    console.log('  ' + String(JSON.stringify(v1)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  a chave ............ ' + v1.chave);
  console.log('  total de playlists . ' + v1.total);
  console.log('  os nomes ........... ' + JSON.stringify(v1.nomes).slice(0, 300));
  console.log('');
  if (!v1.deTeste.length) {
    console.log('  nenhuma playlist de teste — nada a fazer.');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }
  console.log('  as de teste:');
  for (const p of v1.deTeste) console.log('    «' + p.nome + '»  (' + p.faixas + ' faixas)');

  const r2 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${LIMPAR})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v2 = r2.result.value;
  console.log('\n  ' + JSON.stringify(v2).slice(0, 300));

  console.log('\n' + '='.repeat(76));
  if (v2 && v2.saiu > 0) {
    console.log('  >>> APAGADAS ' + v2.saiu + '.');
    console.log('      Ficaram: ' + JSON.stringify(v2.ficaram));
  } else {
    console.log('  >>> Nada foi apagado.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
