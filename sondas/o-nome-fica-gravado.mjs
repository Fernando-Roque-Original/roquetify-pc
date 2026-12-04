/**
 * language: JavaScript (ESM) — o nome escrito no dialogo FICA gravado?
 * file: sondas/o-nome-fica-gravado.mjs
 *
 * ===========================================================================
 * O QUE FALTAVA PROVAR
 * ===========================================================================
 * *A sonda anterior provou que o `+`, na Biblioteca, cria a playlist e abre o
 * dialogo com o nome seleccionado.*
 *
 * ***Mas ela fechava o dialogo sem submeter.*** *Ou seja: **nao provou que o
 * nome escolhido fica gravado** — *que e' o «e tudo mais» do pedido.*
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ
 * ===========================================================================
 *   1. clica no `+` (na Biblioteca)
 *   2. escreve um nome de teste no campo
 *   3. submete o form (como o Enter faria)
 *   4. le o titulo da playlist na pagina — *e a barra lateral*
 *   5. RECARREGA a pagina e confirma que o nome sobreviveu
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
  if (!dlg || !campo) return { erro: 'sem dialogo ou campo', aberto: dlg ? dlg.open : null };

  const antes = { hash: location.hash, aberto: dlg.open, valor: campo.value };

  // *escrever o nome, como o utilizador faria*
  campo.focus();
  campo.value = nomeEscolhido;
  campo.dispatchEvent(new Event('input', { bubbles: true }));

  // *submeter — o mesmo que o Enter*
  const form = dlg.querySelector('form');
  let submeteu = false;
  if (form) {
    submeteu = form.requestSubmit ? (form.requestSubmit(), true) : (form.submit(), true);
  }
  await esperar(1200);

  const titulo = document.querySelector('#playlist-title, .collection-hero-copy h1, .playlist-hero h1');
  const naSidebar = [...document.querySelectorAll('.sidebar-library a, .sidebar-library strong, nav a')]
    .map((e) => (e.textContent || '').trim())
    .filter((t) => t.includes('Teste do sonda'));

  return {
    antes, submeteu,
    hashDepois: location.hash,
    dialogoFechou: dlg ? !dlg.open : null,
    tituloNaPagina: titulo ? (titulo.textContent || '').trim() : '(sem titulo)',
    apareceuNaSidebar: naSidebar.length > 0,
  };
}
`;

const LER_DEPOIS = `
async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  await esperar(1500);
  const titulo = document.querySelector('#playlist-title, .collection-hero-copy h1, .playlist-hero h1');
  return {
    hash: location.hash,
    tituloNaPagina: titulo ? (titulo.textContent || '').trim() : '(sem titulo)',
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
  console.log(' O NOME ESCRITO FICA GRAVADO?');
  console.log('='.repeat(78) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${CRIAR_E_NOMEAR})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  const v = r.result.value;

  if (r.exceptionDetails) {
    console.log('  excepcao: ' + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 400));
  }
  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 300));
    if (r.exceptionDetails) console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  antes: hash ....... ' + v.antes.hash);
  console.log('  antes: dialogo .... ' + v.antes.aberto + '   campo «' + v.antes.valor + '»');
  console.log('  submeteu .......... ' + v.submeteu);
  console.log('  o dialogo fechou .. ' + v.dialogoFechou);
  console.log('  o hash depois ..... ' + v.hashDepois);
  console.log('  o titulo na pagina  «' + v.tituloNaPagina + '»');
  console.log('  na barra lateral .. ' + v.apareceuNaSidebar);

  // *e agora recarregar — o nome sobrevive?*
  const dlgAntes = await cdp.enviar('Runtime.evaluate', {
    expression: 'location.href', returnByValue: true, awaitPromise: true, timeout: 10000,
  });
  const url = dlgAntes.result.value;

  await cdp.enviar('Page.reload', { ignoreCache: false });
  await new Promise((ok) => setTimeout(ok, 5000));

  const r2 = await cdp.enviar('Runtime.evaluate', {
    expression: `(${LER_DEPOIS})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v2 = r2.result.value;

  console.log('\n  DEPOIS DE RECARREGAR:');
  console.log('  o hash ............ ' + v2.hash);
  console.log('  o titulo .......... «' + v2.tituloNaPagina + '»');

  console.log('\n' + '='.repeat(78));
  const gravou = v.tituloNaPagina === NOME;
  const sobreviveu = v2.tituloNaPagina === NOME;
  if (gravou && sobreviveu) {
    console.log('  >>> O NOME FICA GRAVADO E SOBREVIVE AO RELOAD.');
  } else if (gravou) {
    console.log('  >>> Gravou na tela, mas NAO sobreviveu ao reload.');
  } else {
    console.log('  >>> O nome NAO ficou gravado.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
