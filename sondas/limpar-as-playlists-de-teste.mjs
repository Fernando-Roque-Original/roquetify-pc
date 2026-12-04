/**
 * language: JavaScript (ESM) — limpa as playlists de teste que as sondas criaram
 * file: sondas/limpar-as-playlists-de-teste.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * *As sondas `o-mais-cria-e-pede-o-nome.mjs` e `o-nome-existe-na-pagina.mjs`
 * criaram playlists a serio no armazenamento do app.*
 *
 * ***Uma sonda que cria dados tem de os apagar.*** *Foi o mesmo erro da sonda
 * dos temas, que deixou o app no `retroblut`.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 *   1. lista as playlists e mostra as que PARECEM de teste
 *   2. apaga-as — *so as com o nome de teste, e diz quais*
 *   3. confirma o que sobrou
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

const LISTAR = `
() => {
  const ler = globalThis.getLibrary;
  const salvar = globalThis.saveLibrary;
  if (typeof ler !== 'function' || typeof salvar !== 'function') {
    return { erro: 'sem getLibrary/saveLibrary', temGet: typeof ler, temSave: typeof salvar };
  }
  const todas = ler();
  // *as de teste: o nome que a sonda usou, ou o padrao «playlist #N» criado por ela*
  const DE_TESTE = [/^teste do sonda/i, /^nova playlist$/i];
  const alvo = todas.filter((p) => DE_TESTE.some((re) => re.test(String(p.nome || '').trim())));
  return {
    total: todas.length,
    nomes: todas.map((p) => p.nome),
    vaoSair: alvo.map((p) => ({ id: p.id, nome: p.nome, faixas: (p.faixas || []).length })),
  };
}
`;

const APAGAR = `
() => {
  const ler = globalThis.getLibrary;
  const salvar = globalThis.saveLibrary;
  if (typeof ler !== 'function' || typeof salvar !== 'function') return { erro: 'sem getLibrary/saveLibrary' };
  const todas = ler();
  const DE_TESTE = [/^teste do sonda/i, /^nova playlist$/i];
  const ficam = todas.filter((p) => !DE_TESTE.some((re) => re.test(String(p.nome || '').trim())));
  const saiu = todas.length - ficam.length;
  if (saiu > 0) salvar(ficam);
  return {
    antes: todas.length,
    depois: ler().length,
    saiu,
    ficaram: ler().map((p) => p.nome),
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(74));
  console.log(' LIMPAR AS PLAYLISTS DE TESTE');
  console.log('='.repeat(74) + '\n');

  const r1 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${LISTAR})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  if (r1.exceptionDetails) {
    console.log('  excepcao: '
      + String(r1.exceptionDetails.exception && r1.exceptionDetails.exception.description).slice(0, 300));
  }
  const v1 = r1.result.value;
  if (!v1) {
    console.log('  sem resposta');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  ' + JSON.stringify(v1).slice(0, 400));
  if (v1.erro) {
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  if (!v1.vaoSair.length) {
    console.log('\n  nada para apagar.');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('');
  console.log('  vao sair:');
  for (const p of v1.vaoSair) console.log('    «' + p.nome + '»  (' + p.faixas + ' faixas)  ' + p.id);

  const r2 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${APAGAR})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v2 = r2.result.value;
  console.log('\n  ' + JSON.stringify(v2).slice(0, 300));

  console.log('\n' + '='.repeat(74));
  if (v2 && v2.saiu > 0) {
    console.log('  >>> APAGADAS ' + v2.saiu + '. Ficaram: ' + JSON.stringify(v2.ficaram));
  } else {
    console.log('  >>> Nada foi apagado.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
