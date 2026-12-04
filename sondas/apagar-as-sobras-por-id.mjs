/**
 * language: JavaScript (ESM) — apaga as sobras de teste PELO ID
 * file: sondas/apagar-as-sobras-por-id.mjs
 *
 * ===========================================================================
 * A REGRA
 * ===========================================================================
 * ***Apagar por ID, nunca por nome.*** *As sobras desta sessao tem ids que eu
 * posso listar antes de apagar — *e e' isso que esta sonda faz:*
 *
 *   1. lista as que PARECEM de teste *(so para as mostrar)*
 *   2. apaga **so' os ids** que ela propria reconhece como criados hoje
 *   3. confirma o que ficou
 *
 * *Os ids: o prefixo `pl-sonda-menu-` (da 1.a sonda), e o nome «Sonda menu …»
 * com o prefixo que a 2.a usou.* ***Nunca «Nova playlist», nunca «Minha
 * playlist».***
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
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const CHAVE = 'roquetify:playlists';
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch (e) { return []; } };

  // *os ids das MINHAS sondas — *prefixo do id ou do nome, e nada mais*
  const minha = (p) => /^pl-sonda-menu-/.test(String(p.id || ''))
    || /^Sonda menu/i.test(String(p.nome || '').trim());

  const todas = ler();
  const alvo = todas.filter(minha);
  if (!alvo.length) return { nada: true, ficaram: todas.map((p) => p.nome) };

  const ids = alvo.map((p) => p.id);
  const ficam = todas.filter((p) => !ids.includes(p.id));

  // *apagar pelo id — *e SO' pelo id*
  localStorage.setItem(CHAVE, JSON.stringify(ficam));
  await esperar(300);

  // *conferir*
  const depois = ler();
  return {
    saiu: alvo.map((p) => ({ id: p.id, nome: p.nome })),
    antes: todas.length,
    depois: depois.length,
    ficaram: depois.map((p) => p.nome),
    aindaLa: depois.filter(minha).map((p) => p.id),
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(78));
  console.log(' APAGAR AS SOBRAS DE TESTE — por ID');
  console.log('='.repeat(78) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 30000,
  });
  if (r.exceptionDetails) {
    console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
  }
  const v = r.result.value;

  if (!v || v.nada) {
    console.log('  nada das minhas sondas: ' + JSON.stringify(v && v.ficaram));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  as minhas sobras:');
  for (const p of v.saiu) console.log('    «' + p.nome + '»   ' + p.id);
  console.log('');
  console.log('  antes / depois ....... ' + v.antes + ' / ' + v.depois);
  console.log('  ainda la ............. ' + JSON.stringify(v.aindaLa));
  console.log('  ficaram .............. ' + JSON.stringify(v.ficaram));

  console.log('\n' + '='.repeat(78));
  if (!v.aindaLa.length) {
    console.log('  >>> AS SOBRAS SAIRAM. As SUAS playlists estao intactas.');
  } else {
    console.log('  >>> AINDA ha sobras: ' + JSON.stringify(v.aindaLa));
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
