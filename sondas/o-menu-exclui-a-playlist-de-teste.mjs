/**
 * language: JavaScript (ESM) — excluir pelo menu da sidebar, numa playlist DE TESTE
 * file: sondas/o-menu-exclui-a-playlist-de-teste.mjs
 *
 * ===========================================================================
 * A REGRA QUE APRENDI HOJE
 * ===========================================================================
 * ***Uma sonda que apaga dados apaga por ID, e nunca por nome.***
 *
 * *Esta sonda:*
 *   1. cria uma playlist de teste e **guarda o id dela**
 *   2. clica em «Excluir playlist» no menu, com o `confirm` respondido `true`
 *   3. confirma que **so' esse id** saiu — *e que os outros continuam*
 *   4. no fim, garante que a de teste nao ficou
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
  const out = { passos: [] };
  const dizer = (m) => out.passos.push(m);

  const CHAVE = 'roquetify:playlists';
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch (e) { return []; } };
  const gravar = (l) => localStorage.setItem(CHAVE, JSON.stringify(l));

  // ---- 1. criar a de teste, GUARDANDO O ID ----
  const antes = ler();
  const idTeste = 'pl-sonda-menu-' + Date.now();
  gravar([...antes, { id: idTeste, nome: 'Sonda menu (apagar)', faixas: [], criadaEm: new Date().toISOString() }]);
  dizer('criei ' + idTeste + '  (a lista tinha ' + antes.length + ', ficou ' + ler().length + ')');

  // *a sidebar tem de a mostrar.*
  // *Escrever no localStorage NAO avisa o app — *o render corre noutro
  // evento.* *Por isso recarrega-se: o arranque desenha a sidebar do zero.*
  out.precisaRecarregar = true;
  try { sessionStorage.setItem('sonda-id-de-teste', idTeste); } catch (e) { /* ignora */ }
  location.reload();
  return out;
  const linhas = [...document.querySelectorAll('.sidebar-favorite')];
  dizer('a sidebar mostra ' + linhas.length + ' playlists');

  // ---- 2. achar a linha DELA (pelo href com o id) ----
  const minha = linhas.find((l) => (l.getAttribute('href') || '').includes(encodeURIComponent(idTeste)));
  if (!minha) {
    out.erro = 'a linha da playlist de teste nao esta na sidebar';
    return out;
  }
  dizer('a linha dela foi encontrada');

  // *abrir o menu pelo botao direito*
  const r = minha.getBoundingClientRect();
  minha.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 10), clientY: Math.round(r.top + 10),
  }));
  await esperar(500);
  const menu = document.querySelector('#track-context-menu');
  const itens = menu ? [...menu.querySelectorAll('button')].map((b) => (b.textContent || '').trim()) : [];
  dizer('o menu abriu com ' + JSON.stringify(itens));

  // ---- 3. clicar em «Excluir», com o confirm a responder SIM ----
  const original = window.confirm;
  let perguntou = null;
  window.confirm = (msg) => { perguntou = msg; return true; };
  const botaoExcluir = menu
    ? [...menu.querySelectorAll('button')].find((b) => /excluir/i.test(b.textContent || ''))
    : null;
  if (!botaoExcluir) { window.confirm = original; out.erro = 'sem botao Excluir'; return out; }
  botaoExcluir.click();
  await esperar(1200);
  window.confirm = original;

  dizer('o confirm perguntou: «' + String(perguntou).slice(0, 80) + '»');
  dizer('o hash agora: ' + location.hash);

  // ---- 4. so' esse id saiu? ----
  const depois = ler();
  out.resultado = {
    idDeTeste: idTeste,
    antes: antes.length,
    depois: depois.length,
    saiuOTeste: !depois.some((p) => p.id === idTeste),
    osOutrosFicaram: antes.filter((p) => p.id !== idTeste)
      .every((p) => depois.some((d) => d.id === p.id)),
    nomesQueFicaram: depois.map((p) => p.nome),
  };

  // ---- 5. rede de seguranca: se ficou, apagar pelo ID ----
  if (!out.resultado.saiuOTeste) {
    gravar(ler().filter((p) => p.id !== idTeste));
    dizer('rede de seguranca: apaguei o id de teste');
  }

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
  console.log(' EXCLUIR PELO MENU — numa playlist de TESTE, por id');
  console.log('='.repeat(80) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 60000,
  });
  if (r.exceptionDetails) {
    console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 400));
  }
  const v = r.result.value;

  if (!v || v.erro) {
    console.log('  ' + String(JSON.stringify(v)).slice(0, 300));
    for (const p of (v && v.passos) || []) console.log('  ' + p);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  for (const p of v.passos) console.log('  ' + p);

  console.log('\n  o resultado:');
  console.log('    o id de teste ....... ' + v.resultado.idDeTeste);
  console.log('    antes / depois ...... ' + v.resultado.antes + ' / ' + v.resultado.depois);
  console.log('    o teste saiu ........ ' + v.resultado.saiuOTeste);
  console.log('    os outros ficaram ... ' + v.resultado.osOutrosFicaram);
  console.log('    ficaram ............. ' + JSON.stringify(v.resultado.nomesQueFicaram));

  console.log('\n' + '='.repeat(80));
  if (v.resultado.saiuOTeste && v.resultado.osOutrosFicaram) {
    console.log('  >>> O MENU EXCLUI A PLAYLIST CERTA — *e so\' ela.*');
  } else {
    console.log('  >>> PROBLEMA: saiu=' + v.resultado.saiuOTeste
      + '  osOutrosFicaram=' + v.resultado.osOutrosFicaram);
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
