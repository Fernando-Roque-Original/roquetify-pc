/**
 * language: JavaScript (ESM) — o botao direito na playlist da sidebar
 * file: sondas/o-menu-da-playlist-na-sidebar.mjs
 *
 * ===========================================================================
 * O QUE SE MEDE, e NAO SE APAGA NADA
 * ===========================================================================
 *   1. dispara um `contextmenu` na 1.a playlist da sidebar
 *   2. le^ os itens do `#track-context-menu`
 *   3. fecha o menu
 *
 * ***Nenhum item e' clicado*** — *logo nenhuma playlist e' apagada nem
 * renomeada.*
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

  // *na Biblioteca, para a sidebar ter as playlists*
  location.hash = '#/library';
  await esperar(1400);

  const linhas = [...document.querySelectorAll('.sidebar-favorite')];
  out.linhasNaSidebar = linhas.length;
  if (!linhas.length) return { erro: 'nenhuma playlist na sidebar' };

  const alvo = linhas[0];
  out.oNome = (alvo.querySelector('strong') || {}).textContent || '?';
  const r = alvo.getBoundingClientRect();
  out.onde = { x: Math.round(r.left + 10), y: Math.round(r.top + 10) };

  // *disparar o contextmenu*
  const ev = new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: out.onde.x, clientY: out.onde.y,
  });
  alvo.dispatchEvent(ev);
  await esperar(500);

  const menu = document.querySelector('#track-context-menu');
  out.menuExiste = !!menu;
  out.menuVisivel = menu ? !menu.hidden : null;
  out.itens = menu
    ? [...menu.querySelectorAll('button')].map((b) => (b.textContent || '').trim())
    : [];
  out.posicao = menu ? { left: menu.style.left, top: menu.style.top } : null;

  // *fechar sem clicar*
  if (menu) { menu.hidden = true; menu.replaceChildren(); }

  out.focoNoPrimeiro = document.activeElement
    ? (document.activeElement.textContent || '').trim().slice(0, 30) : '-';
  return out;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(76));
  console.log(' O BOTAO DIREITO NA PLAYLIST DA SIDEBAR');
  console.log('='.repeat(76) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 40000,
  });
  if (r.exceptionDetails) {
    console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 300));
  }
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 300));
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('  as playlists na sidebar .. ' + v.linhasNaSidebar);
  console.log('  o alvo ................... «' + v.oNome + '»');
  console.log('  o menu existe ............ ' + v.menuExiste);
  console.log('  o menu visivel ........... ' + v.menuVisivel);
  console.log('  os itens ................. ' + JSON.stringify(v.itens));
  console.log('  a posicao ................ ' + JSON.stringify(v.posicao));

  console.log('\n' + '='.repeat(76));
  const temOsDois = v.itens.some((i) => /renomear/i.test(i)) && v.itens.some((i) => /excluir/i.test(i));
  if (v.menuVisivel && temOsDois) {
    console.log('  >>> O MENU ABRE COM «RENOMEAR PLAYLIST» E «EXCLUIR PLAYLIST».');
  } else {
    console.log('  >>> FALTA: ' + JSON.stringify(v.itens));
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
