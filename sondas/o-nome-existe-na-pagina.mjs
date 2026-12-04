/**
 * language: JavaScript (ESM) — o nome «Teste do sonda» existe na pagina depois de submeter?
 * file: sondas/o-nome-existe-na-pagina.mjs
 *
 * *As sondas anteriores liam o titulo por seletores adivinhados e davam
 * «undefined».* ***Agora procura-se o TEXTO no documento inteiro*** — *se o
 * nome estiver em qualquer sitio, gravou.*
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

const NOME = 'Teste do sonda 2026';

const PROCURAR = `
(nomeEscolhido) => {
  const corpo = document.body ? (document.body.innerText || '') : '';
  const achou = corpo.includes(nomeEscolhido);
  // *onde?*
  let onde = [];
  if (achou) {
    for (const e of document.querySelectorAll('h1, h2, h3, strong, .sidebar-library a, .sidebar-library strong, [class*="titulo"], [class*="title"]')) {
      const t = (e.textContent || '').trim();
      if (t === nomeEscolhido) onde.push(e.tagName + (e.id ? '#' + e.id : '') + '.' + (e.className || '').toString().slice(0, 20));
    }
  }
  return {
    hash: location.hash,
    achouNoTexto: achou,
    onde: onde.slice(0, 6),
    // *e o hash aponta para uma playlist?*
    eUmaPlaylist: /#\\/playlist\\//.test(location.hash),
    amostraDoTitulo: corpo.split('\\n').filter((l) => l.trim()).slice(0, 8),
  };
}
`;

const CRIAR_E_NOMEAR = `
async (nomeEscolhido) => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  location.hash = '#/library';
  await esperar(1400);

  const botao = document.querySelector('#sidebar-nova-playlist');
  if (!botao) return { erro: 'sem o +' };
  botao.click();
  await esperar(1800);

  const dlg = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input');
  if (!dlg || !campo) return { erro: 'sem dialogo ou campo' };

  campo.focus();
  campo.value = nomeEscolhido;
  campo.dispatchEvent(new Event('input', { bubbles: true }));

  const form = dlg.querySelector('form');
  if (form && form.requestSubmit) form.requestSubmit();
  await esperar(1500);

  return {
    dialogoFechou: dlg ? !dlg.open : null,
    hash: location.hash,
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(78));
  console.log(' O NOME FICA NA PAGINA? (procura no texto, nao em seletores)');
  console.log('='.repeat(78) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${CRIAR_E_NOMEAR})(${JSON.stringify(NOME)})`,
    returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  if (r.exceptionDetails) {
    console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 400));
  }
  const v = r.result.value;
  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 250));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  o dialogo fechou ... ' + v.dialogoFechou);
  console.log('  o hash ............. ' + v.hash);

  const r2 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${PROCURAR})(${JSON.stringify(NOME)})`,
    returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const p = r2.result.value;

  console.log('\n  o nome no texto .... ' + p.achouNoTexto);
  console.log('  onde apareceu ...... ' + JSON.stringify(p.onde));
  console.log('  e uma playlist? .... ' + p.eUmaPlaylist);
  console.log('  o texto do topo:'); 
  for (const l of (p.amostraDoTitulo || [])) console.log('    «' + l.slice(0, 60) + '»');

  console.log('\n' + '='.repeat(78));
  if (p.achouNoTexto) {
    console.log('  >>> O NOME FICOU GRAVADO (esta no texto da pagina).');
  } else {
    console.log('  >>> O nome NAO esta na pagina.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
