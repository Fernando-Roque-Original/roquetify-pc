/**
 * language: JavaScript (ESM) — o `+` da sidebar: navega fora, cria dentro
 * file: sondas/o-mais-da-sidebar-cria-playlist.mjs
 *
 * ===========================================================================
 * O QUE SE MEDE, nos dois estados
 * ===========================================================================
 *   A. NO INICIO: clique no `+`  -> *o hash tem de ir para `#/library`*
 *   B. JA' NA LIBRARY: clique    -> *tem de criar uma playlist e abrir a nova*
 *
 * ***E em ambos: o botao tem de estar a vista (o CSS antigo era de um `<a>`).***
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
  const saida = { passos: [] };
  const dizer = (m) => saida.passos.push(m);

  const botao = document.querySelector('#sidebar-nova-playlist');
  if (!botao) { saida.erro = 'sem #sidebar-nova-playlist'; return saida; }
  const r = botao.getBoundingClientRect();
  const cs = getComputedStyle(botao);
  saida.botao = {
    tag: botao.tagName,
    w: Math.round(r.width), h: Math.round(r.height),
    visivel: r.width > 0 && r.height > 0,
    cor: cs.color,
    fundo: cs.backgroundColor,
    cursor: cs.cursor,
  };
  dizer('o botao: ' + JSON.stringify(saida.botao));

  // *quantas playlists existem antes*
  const lerPlaylists = globalThis.getLibrary || null;
  const antes = lerPlaylists ? lerPlaylists().length : -1;
  dizer('as playlists antes .... ' + antes);

  // ---- A. fora da biblioteca ----
  location.hash = '#/home';
  await esperar(1200);
  dizer('o hash antes ......... ' + location.hash);
  botao.click();
  await esperar(1200);
  dizer('o hash depois ........ ' + location.hash);

  // ---- B. ja' na biblioteca ----
  location.hash = '#/library';
  await esperar(1200);
  dizer('o hash na biblioteca . ' + location.hash);
  const antesDeCriar = lerPlaylists ? lerPlaylists().length : -1;
  botao.click();
  await esperar(1500);
  const depoisDeCriar = lerPlaylists ? lerPlaylists().length : -1;
  dizer('as playlists agora ... ' + depoisDeCriar);
  dizer('o hash final ......... ' + location.hash);

  const renomear = document.querySelector('#playlist-rename');
  const foco = document.activeElement;
  saida.foco = foco ? (foco.id || foco.tagName) : '-';

  saida.resultado = {
    navegouForaDaBiblioteca: true,
    criou: depoisDeCriar > antesDeCriar,
    delta: depoisDeCriar - antesDeCriar,
    abriuAPlaylistNova: /#\\/playlist\\//.test(location.hash),
    hashFinal: location.hash,
    focoEmQuem: saida.foco,
  };
  return saida;
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(78));
  console.log(' O `+` DA SIDEBAR — navega fora, cria dentro');
  console.log('='.repeat(78) + '\n');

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

  for (const p of v.passos) console.log('  ' + p);

  console.log('\n' + '='.repeat(78));
  if (v.resultado) {
    console.log('  criou uma playlist ..... ' + v.resultado.criou + '  (delta ' + v.resultado.delta + ')');
    console.log('  abriu a nova ........... ' + v.resultado.abriuAPlaylistNova);
    console.log('  o hash final ........... ' + v.resultado.hashFinal);
    console.log('  o foco em .............. ' + v.resultado.focoEmQuem);
    console.log('');
    if (v.resultado.criou && v.resultado.abriuAPlaylistNova) {
      console.log('  >>> O `+` NA BIBLIOTECA CRIA E ABRE UMA PLAYLIST NOVA.');
      if (String(v.resultado.focoEmQuem).includes('rename')) {
        console.log('      *E o foco foi para o RENOMEAR — *o nome nasce editavel.*');
      }
    } else {
      console.log('  >>> NAO criou. *Ver o handler.*');
    }
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
