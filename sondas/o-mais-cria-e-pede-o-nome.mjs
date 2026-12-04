/**
 * language: JavaScript (ESM) — o `+` cria E ABRE o dialogo do nome
 * file: sondas/o-mais-cria-e-pede-o-nome.mjs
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
  const out = {};

  // *na Biblioteca*
  location.hash = '#/library';
  await esperar(1400);
  out.hashNaBiblioteca = location.hash;

  const botao = document.querySelector('#sidebar-nova-playlist');
  if (!botao) return { erro: 'sem o +' };
  botao.click();
  await esperar(1800);

  out.hashFinal = location.hash;
  const dlg = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input') || dlg?.querySelector('input');
  out.dialogoAberto = dlg ? dlg.open : 'sem dialogo';
  out.valorDoCampo = campo ? campo.value : 'sem campo';
  out.selecionado = campo ? (campo.selectionStart === 0 && campo.selectionEnd === (campo.value || '').length) : null;
  out.focoEm = document.activeElement ? (document.activeElement.id || document.activeElement.tagName) : '-';
  out.tituloDoDialogo = (document.querySelector('#playlist-rename-dialog-title') || {}).textContent || '-';

  // *fechar para nao deixar o dialogo aberto*
  if (dlg && dlg.open) dlg.close();
  return out;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(80));
  console.log(' O `+` NA BIBLIOTECA — cria, abre e PEDE O NOME');
  console.log('='.repeat(80) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o hash na biblioteca .... ' + v.hashNaBiblioteca);
  console.log('  o hash final ............ ' + v.hashFinal);
  console.log('  o dialogo aberto ........ ' + v.dialogoAberto);
  console.log('  o titulo do dialogo ..... «' + v.tituloDoDialogo + '»');
  console.log('  o valor do campo ........ «' + v.valorDoCampo + '»');
  console.log('  o texto seleccionado .... ' + v.selecionado);
  console.log('  o foco em ............... ' + v.focoEm);

  console.log('\n' + '='.repeat(80));
  const ok = v.dialogoAberto === true && v.selecionado === true;
  if (ok) {
    console.log('  >>> CRIA, ABRE a playlist nova E ABRE o dialogo com o nome');
    console.log('      todo seleccionado — *escrever substitui «Nova playlist».*');
  } else if (v.dialogoAberto === true) {
    console.log('  >>> O dialogo abre, mas o texto NAO esta seleccionado.');
  } else {
    console.log('  >>> O dialogo NAO abriu.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
