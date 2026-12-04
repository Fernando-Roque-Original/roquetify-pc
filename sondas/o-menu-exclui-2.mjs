/**
 * language: JavaScript (ESM) — o menu exclui pelo caminho REAL do app
 * file: sondas/o-menu-exclui-2.mjs
 *
 * ===========================================================================
 * PORQUE UMA 2.a SONDA
 * ===========================================================================
 * *A 1.a escrevia a playlist de teste directo no `localStorage` — *e a sidebar
 * nao a mostrava.*
 *
 * ***Porque escrever no `localStorage` NAO avisa o app:*** *o render corre
 * noutro evento.* *E um reload a meio complica a sonda.*
 *
 * ===========================================================================
 * O FLUXO REAL, de ponta a ponta
 * ===========================================================================
 *   1. cria pelo caminho do app: `+` -> dialogo -> nome -> Enter
 *   2. le^ o ID do `localStorage` *(a playlist que acabou de nascer)*
 *   3. abre o menu com o botao direito na linha DELA *(pelo href com o id)*
 *   4. clica em «Excluir playlist», com o `confirm` a responder SIM
 *   5. confirma que **so' esse id** saiu
 *
 * ***Apaga por ID, e mais nada.***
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
  const NOME = 'Sonda menu ' + Date.now();

  const antes = ler();
  const idsAntes = new Set(antes.map((p) => p.id));
  dizer('a lista tinha ' + antes.length + ' playlists');

  // ---- 1. criar PELO CAMINHO DO APP ----
  location.hash = '#/library';
  await esperar(1500);
  document.querySelector('#sidebar-nova-playlist')?.click();
  await esperar(1800);
  const dlg = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input');
  if (!dlg || !campo) { out.erro = 'sem dialogo'; return out; }
  campo.focus();
  campo.value = NOME;
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  dlg.querySelector('form')?.requestSubmit?.();
  await esperar(1500);
  dizer('criei «' + NOME + '» pelo +');

  // ---- 2. o ID e' o que NAO estava antes ----
  const depoisDeCriar = ler();
  const nova = depoisDeCriar.find((p) => !idsAntes.has(p.id));
  if (!nova) { out.erro = 'nao achei a playlist nova'; return out; }
  const idTeste = nova.id;
  dizer('o id dela: ' + idTeste);

  // ---- 3. abrir o menu na linha DELA ----
  const linhas = [...document.querySelectorAll('.sidebar-favorite')];
  dizer('a sidebar mostra ' + linhas.length + ' playlists');
  const minha = linhas.find((l) => (l.getAttribute('href') || '').includes(encodeURIComponent(idTeste)));
  if (!minha) {
    out.erro = 'a linha dela nao esta na sidebar';
    gravar(ler().filter((p) => p.id !== idTeste));
    dizer('rede de seguranca: apaguei pelo id');
    return out;
  }
  const r = minha.getBoundingClientRect();
  minha.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 10), clientY: Math.round(r.top + 10),
  }));
  await esperar(500);
  const menu = document.querySelector('#track-context-menu');
  const itens = menu ? [...menu.querySelectorAll('button')].map((b) => (b.textContent || '').trim()) : [];
  dizer('o menu abriu com ' + JSON.stringify(itens));

  // ---- 4. «Excluir», com o confirm a SIM ----
  const confirmOriginal = window.confirm;
  let perguntou = null;
  window.confirm = (msg) => { perguntou = msg; return true; };
  const botao = menu ? [...menu.querySelectorAll('button')].find((b) => /excluir/i.test(b.textContent || '')) : null;
  if (!botao) { window.confirm = confirmOriginal; out.erro = 'sem botao Excluir'; return out; }
  botao.click();
  await esperar(1500);
  window.confirm = confirmOriginal;
  dizer('o confirm perguntou: «' + String(perguntou).slice(0, 90) + '»');

  // ---- 5. so' esse id saiu? ----
  const depois = ler();
  out.resultado = {
    idDeTeste: idTeste,
    antes: antes.length,
    depois: depois.length,
    saiuOTeste: !depois.some((p) => p.id === idTeste),
    osOutrosFicaram: antes.every((p) => depois.some((d) => d.id === p.id)),
    nomesQueFicaram: depois.map((p) => p.nome),
  };

  if (!out.resultado.saiuOTeste) {
    gravar(ler().filter((p) => p.id !== idTeste));
    dizer('rede de seguranca: apaguei pelo id');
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

  console.log('='.repeat(82));
  console.log(' O MENU EXCLUI — pelo caminho real, e por id');
  console.log('='.repeat(82) + '\n');

  const r = await cdp.enviar('Runtime.evaluate', {
    expression: `(${FUNCAO})()`, returnByValue: true, awaitPromise: true, timeout: 90000,
  });
  if (r.exceptionDetails) {
    console.log('  excepcao: '
      + String(r.exceptionDetails.exception && r.exceptionDetails.exception.description).slice(0, 400));
  }
  const v = r.result.value;

  if (!v) {
    console.log('  sem resposta');
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  for (const p of (v.passos || [])) console.log('  ' + p);
  if (v.erro) {
    console.log('\n  ERRO: ' + v.erro);
    try { cdp.ws.close(); } catch { /* ok */ }
    return;
  }

  console.log('\n  o resultado:');
  console.log('    antes / depois ...... ' + v.resultado.antes + ' / ' + v.resultado.depois);
  console.log('    o teste saiu ........ ' + v.resultado.saiuOTeste);
  console.log('    os outros ficaram ... ' + v.resultado.osOutrosFicaram);
  console.log('    ficaram ............. ' + JSON.stringify(v.resultado.nomesQueFicaram));

  console.log('\n' + '='.repeat(82));
  if (v.resultado.saiuOTeste && v.resultado.osOutrosFicaram) {
    console.log('  >>> O MENU EXCLUI A PLAYLIST CERTA — *e so\' ela, e as outras ficam.*');
  } else {
    console.log('  >>> PROBLEMA: saiu=' + v.resultado.saiuOTeste
      + '  osOutrosFicaram=' + v.resultado.osOutrosFicaram);
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
