/**
 * language: JavaScript (ESM) — o renomear grava?
 * file: sondas/o-renomear-grava.mjs
 *
 * ===========================================================================
 * O RELATO: «renomear as pastas e as playlists nao esta salvando»
 * ===========================================================================
 * *Duas hipoteses, e distinguem-se lendo o ARMAZENAMENTO antes e depois:*
 *
 *   1. ***o dialogo nao devolve o texto*** — *o `pedirTextoSimples` empresta o
 *      `#playlist-rename-dialog`, mas o handler do APP (`playlistRenameForm`)
 *      tambem esta' ligado ao `submit` daquele `<form>`.* *Dois handlers, e o
 *      do app pode ganhar — *e o do app le^ o `activeState`.*
 *   2. **grava, mas o saneador perde o campo.**  *Menos provavel: o
 *      `sanearPlaylists` lista o `nome`, e o `sanearPastas` idem.*
 *
 * *E meço as DUAS coisas separadamente: a playlist (pelo #179) e a pasta
 * (pelo menu da sidebar).*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

const avalia = async (cdp, expr) => {
  try {
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
    if (r.exceptionDetails) return { erro: String(r.exceptionDetails.exception?.description || '').slice(0, 400) };
    return { ok: r.result.value };
  } catch (e) { return { erro: String(e.message || e) }; }
};

// ------------------------------------------------------------------ PASTA
const RENOMEAR_PASTA = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const out = {};

  location.hash = '#/library';
  await esperar(1300);

  const lerPastas = () => { try { return JSON.parse(localStorage.getItem('roquetify:pastas') || '{}'); } catch (e) { return {}; } };

  // *1. criar uma pasta de teste pelo menu (para ter o que renomear)*
  const alvo = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
  if (!alvo) return { erro: 'sem playlist na sidebar' };
  const r = alvo.getBoundingClientRect();
  alvo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
  await esperar(450);
  const criar = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
    .find((b) => /criar pasta/i.test(b.textContent || ''));
  if (!criar) return { erro: 'sem «Criar pasta»' };
  criar.click();
  await esperar(700);

  const dialogo = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input');
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(campo, 'Antes');
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await esperar(120);
  dialogo.querySelector('form')?.requestSubmit();
  await esperar(900);

  const pasta = (lerPastas().pastas || [])[0];
  if (!pasta) return { erro: 'a pasta nao foi criada', armazem: lerPastas() };
  out.idDaPasta = pasta.id;
  out.nomeNoArmazemAntes = pasta.nome;
  out.nomeNaTelaAntes = (document.querySelector('.sidebar-pasta strong') || {}).textContent || null;

  // *2. renomear PELO MENU da sidebar*
  const linha = document.querySelector('.sidebar-pasta');
  const rr = linha.getBoundingClientRect();
  linha.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window,
    clientX: Math.round(rr.left + 60), clientY: Math.round(rr.top + 18) }));
  await esperar(450);
  const renomear = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
    .find((b) => /renomear/i.test(b.textContent || ''));
  if (!renomear) return { erro: 'sem «Renomear pasta»', out };
  renomear.click();
  await esperar(700);

  out.dialogoAbriu = Boolean(dialogo?.open);
  out.tituloDoDialogo = (document.querySelector('#playlist-rename-dialog-title') || {}).textContent || '';
  out.valorNoCampo = campo.value;

  // *3. escrever e submeter*
  setter.call(campo, 'Depois');
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await esperar(150);
  const form = dialogo.querySelector('form');
  out.quantosListenersDeSubmit = 'nao medivel';
  form.requestSubmit();
  await esperar(1000);

  out.dialogoFechou = !dialogo.open;
  const depois = (lerPastas().pastas || []).find((p) => p.id === pasta.id);
  out.nomeNoArmazemDepois = depois ? depois.nome : '(pasta sumiu)';
  out.nomeNaTelaDepois = (document.querySelector('.sidebar-pasta strong') || {}).textContent || null;
  out.gravou = out.nomeNoArmazemDepois === 'Depois';

  return out;
})()
`;

// --------------------------------------------------------------- PLAYLIST
const RENOMEAR_PLAYLIST = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const out = {};
  const lerPl = () => { try { return JSON.parse(localStorage.getItem('roquetify:playlists') || '[]'); } catch (e) { return []; } };

  const alvo = document.querySelector('.sidebar-favorites > *[data-tipo="playlist"]');
  if (!alvo) return { erro: 'sem playlist na sidebar' };
  const id = alvo.dataset.id;
  const antes = lerPl().find((p) => p.id === id);
  out.id = id;
  out.nomeAntes = antes ? antes.nome : '(nao achei no armazem)';

  // *o menu da playlist -> «Renomear playlist»*
  const r = alvo.getBoundingClientRect();
  alvo.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18) }));
  await esperar(450);
  const renomear = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
    .find((b) => /renomear playlist/i.test(b.textContent || ''));
  if (!renomear) return { erro: 'sem «Renomear playlist»' };
  renomear.click();
  await esperar(1500);   // *o handler navega e depois clica no botao*

  const dialogo = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input');
  out.hash = location.hash;
  out.dialogoAbriu = Boolean(dialogo?.open);
  out.tituloDoDialogo = (document.querySelector('#playlist-rename-dialog-title') || {}).textContent || '';
  out.valorNoCampo = campo?.value ?? null;
  if (!dialogo || !campo) return { erro: 'o dialogo nao abriu', out };

  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(campo, 'Nome novo da sonda');
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await esperar(150);
  dialogo.querySelector('form').requestSubmit();
  await esperar(1000);

  out.dialogoFechou = !dialogo.open;
  const depois = lerPl().find((p) => p.id === id);
  out.nomeDepois = depois ? depois.nome : '(sumiu)';
  out.gravou = out.nomeDepois === 'Nome novo da sonda';
  return out;
})()
`;

const LIMPAR = `
(() => {
  const d = JSON.parse(localStorage.getItem('roquetify:pastas') || '{}');
  const ids = (d.pastas || []).filter((p) => ['Antes', 'Depois'].includes(p.nome)).map((p) => p.id);
  if (!ids.length) return { nada: true };
  const pl = d.pastas.filter((p) => ids.includes(p.id)).flatMap((p) => p.playlists_internas || []);
  d.pastas = (d.pastas || []).filter((p) => !ids.includes(p.id));
  const ordem = [];
  for (const i of (d.ordem || [])) {
    if (ids.includes(i.id)) { for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: 'playlist', id: x }); continue; }
    ordem.push(i);
  }
  for (const x of pl) if (!ordem.some((y) => y.id === x)) ordem.push({ tipo: 'playlist', id: x });
  d.ordem = ordem;
  localStorage.setItem('roquetify:pastas', JSON.stringify(d));
  // *e o nome da playlist volta ao que era*
  const lp = JSON.parse(localStorage.getItem('roquetify:playlists') || '[]');
  const mudada = lp.find((p) => p.nome === 'Nome novo da sonda');
  if (mudada) { mudada.nome = 'Minha playlist'; localStorage.setItem('roquetify:playlists', JSON.stringify(lp)); }
  return { pastasApagadas: ids, playlistRestaurada: Boolean(mudada) };
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 1200));

  console.log('='.repeat(84));
  console.log(' O RENOMEAR GRAVA?');
  console.log('='.repeat(84) + '\n');

  // ------------------------------------------------------------------ PASTA
  const p = await avalia(cdp, RENOMEAR_PASTA);
  console.log('  1. RENOMEAR UMA PASTA (pelo menu da sidebar)');
  if (p.erro) console.log('     ERRO: ' + p.erro + (p.out ? '  ' + JSON.stringify(p.out) : ''));
  else {
    console.log('     o id ................. ' + p.idDaPasta);
    console.log('     no armazem ANTES ..... «' + p.nomeNoArmazemAntes + '»');
    console.log('     na tela ANTES ........ «' + p.nomeNaTelaAntes + '»');
    console.log('     o dialogo abriu ...... ' + p.dialogoAbriu + '  «' + p.tituloDoDialogo + '»');
    console.log('     o campo tinha ........ «' + p.valorNoCampo + '»');
    console.log('     o dialogo fechou ..... ' + p.dialogoFechou);
    console.log('     no armazem DEPOIS .... «' + p.nomeNoArmazemDepois + '»');
    console.log('     na tela DEPOIS ....... «' + p.nomeNaTelaDepois + '»');
    console.log('     *** GRAVOU .......... ' + p.gravou + ' ***');
  }

  // --------------------------------------------------------------- PLAYLIST
  const q = await avalia(cdp, RENOMEAR_PLAYLIST);
  console.log('\n  2. RENOMEAR UMA PLAYLIST (pelo menu)');
  if (q.erro) console.log('     ERRO: ' + q.erro + (q.out ? '  ' + JSON.stringify(q.out) : ''));
  else {
    console.log('     o id ................. ' + q.id);
    console.log('     o nome ANTES ......... «' + q.nomeAntes + '»');
    console.log('     o hash ............... ' + q.hash);
    console.log('     o dialogo abriu ...... ' + q.dialogoAbriu + '  «' + q.tituloDoDialogo + '»');
    console.log('     o campo tinha ........ «' + q.valorNoCampo + '»');
    console.log('     o dialogo fechou ..... ' + q.dialogoFechou);
    console.log('     o nome DEPOIS ........ «' + q.nomeDepois + '»');
    console.log('     *** GRAVOU .......... ' + q.gravou + ' ***');
  }

  // ------------------------------------------------------------------ limpar
  const l = await avalia(cdp, LIMPAR);
  console.log('\n  3. LIMPEZA — ' + JSON.stringify(l.ok ?? l.erro));

  console.log('\n' + '='.repeat(84));
  const pastaOk = p.ok?.gravou === true;
  const plOk = q.ok?.gravou === true;
  console.log('  a pasta grava ..... ' + pastaOk);
  console.log('  a playlist grava .. ' + plOk);
  console.log('');
  if (pastaOk && plOk) console.log('  >>> os dois gravam — *o defeito que o operador viu e\' outro.*');
  else if (!pastaOk && !plOk) console.log('  >>> NENHUM dos dois grava — *a causa e\' comum: o dialogo.*');
  else console.log('  >>> so\' um grava — *ver qual.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
