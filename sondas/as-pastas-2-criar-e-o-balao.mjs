/**
 * language: JavaScript (ESM) — criar a pasta, ver o balao, e limpar pelo id
 * file: sondas/as-pastas-2-criar-e-o-balao.mjs
 *
 * ===========================================================================
 * O FLUXO COMPLETO
 * ===========================================================================
 *   1. botao direito numa playlist -> «Criar pasta com esta playlist»
 *   2. o dialogo pede o nome -> escreve e Enter
 *   3. ***a pasta aparece NO LUGAR da playlist?***
 *   4. clicar na pasta -> o balao abre A' DIREITA dela?
 *   5. `Esc` fecha?
 *   6. ***limpar: apagar a pasta de teste PELO ID***
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';
const NOME = 'Pasta de teste';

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

const foto = async (cdp, nome) => {
  try {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/${nome}.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  } catch (e) { return 'falhou: ' + e.message; }
};

const CRIAR = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  location.hash = '#/library';
  await esperar(1300);

  const linhasAntes = [...document.querySelectorAll('.sidebar-favorites > *')].map((el) => ({
    tipo: el.dataset?.tipo || (el.classList.contains('sidebar-pasta') ? 'pasta' : 'playlist'),
    id: el.dataset?.id || null,
    nome: (el.querySelector('strong') || {}).textContent || null,
  }));

  // *a 2.a playlist — para a pasta ficar no MEIO e se ver o efeito*
  const alvo = [...document.querySelectorAll('.sidebar-favorites > *')]
    .filter((el) => el.dataset?.tipo !== 'pasta')[1]
    || document.querySelector('.sidebar-favorites > *');
  if (!alvo) return { erro: 'sem playlist' };

  const idDaPlaylist = alvo.dataset?.id;
  const r = alvo.getBoundingClientRect();
  alvo.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true, cancelable: true, view: window,
    clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18),
  }));
  await esperar(450);

  const item = [...document.querySelectorAll('#track-context-menu [role="menuitem"]')]
    .find((b) => /criar pasta/i.test(b.textContent || ''));
  if (!item) return { erro: 'sem item «Criar pasta»', itens: [...document.querySelectorAll('#track-context-menu [role="menuitem"]')].map((b) => b.textContent) };
  item.click();
  await esperar(700);

  // *o dialogo do nome*
  const dialogo = document.querySelector('#playlist-rename-dialog');
  const campo = document.querySelector('#playlist-rename-input');
  const tituloDialogo = (document.querySelector('#playlist-rename-dialog-title') || {}).textContent || '';
  const abriuDialogo = Boolean(dialogo?.open);
  if (!dialogo || !campo) return { erro: 'sem dialogo do nome', idDaPlaylist };

  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  setter.call(campo, ${JSON.stringify(NOME)});
  campo.dispatchEvent(new Event('input', { bubbles: true }));
  await esperar(150);
  dialogo.querySelector('form')?.requestSubmit();
  await esperar(900);

  const linhasDepois = [...document.querySelectorAll('.sidebar-favorites > *')].map((el) => ({
    tipo: el.dataset?.tipo || (el.classList.contains('sidebar-pasta') ? 'pasta' : 'playlist'),
    id: el.dataset?.id || null,
    nome: (el.querySelector('strong') || {}).textContent || null,
    contagem: (el.querySelector('small') || {}).textContent || null,
    mosaico: el.querySelectorAll('.sidebar-pasta-mosaico img').length,
  }));

  const pasta = linhasDepois.find((l) => l.tipo === 'pasta');
  return {
    idDaPlaylist,
    linhasAntes, linhasDepois,
    abriuDialogo, tituloDialogo, valorDoCampo: campo.value,
    aPasta: pasta || null,
    indiceDoAlvo: linhasAntes.findIndex((l) => l.id === idDaPlaylist),
    indiceDaPasta: linhasDepois.findIndex((l) => l.tipo === 'pasta'),
  };
})()
`;

const ABRIR_BALAO = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pasta = document.querySelector('.sidebar-pasta');
  if (!pasta) return { erro: 'sem pasta na sidebar' };
  const r = pasta.getBoundingClientRect();
  pasta.click();
  await esperar(700);

  const balao = document.querySelector('.balao-da-pasta');
  if (!balao) return { erro: 'o balao nao abriu', ariaExpanded: pasta.getAttribute('aria-expanded') };
  const rb = balao.getBoundingClientRect();
  const cs = getComputedStyle(balao);
  const itens = [...balao.querySelectorAll('.balao-da-pasta-item span')].map((s) => (s.textContent || '').trim());
  return {
    abriu: true,
    pasta: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), right: Math.round(r.right) },
    balao: { x: Math.round(rb.left), y: Math.round(rb.top), w: Math.round(rb.width), h: Math.round(rb.height) },
    paraOLado: rb.left >= r.right - 4,
    porBaixo: rb.top > r.bottom,
    titulo: (balao.querySelector('h2') || {}).textContent || '-',
    itens,
    fundo: cs.backgroundColor,
    sombra: cs.boxShadow.slice(0, 46),
    raio: cs.borderRadius,
    ariaExpanded: pasta.getAttribute('aria-expanded'),
  };
})()
`;

const FECHAR_ESC = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  (document.activeElement || document.body).dispatchEvent(
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
  );
  await esperar(700);
  const balao = document.querySelector('.balao-da-pasta');
  return {
    fechou: !balao || Number(getComputedStyle(balao).opacity) < 0.1,
    ariaExpanded: (document.querySelector('.sidebar-pasta') || {}).getAttribute?.('aria-expanded') ?? null,
  };
})()
`;

const LIMPAR = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  // ***apagar SO' a pasta de teste, PELO ID***
  const bruto = localStorage.getItem('roquetify:pastas');
  let dado = { pastas: [], ordem: [] };
  try { dado = JSON.parse(bruto || '{}'); } catch (e) { /* fica o vazio */ }
  const daSonda = (dado.pastas || []).filter((p) => p.nome === ${JSON.stringify(NOME)}).map((p) => p.id);
  if (!daSonda.length) return { nada: true };
  dado.pastas = (dado.pastas || []).filter((p) => !daSonda.includes(p.id));
  dado.ordem = (dado.ordem || []).filter((i) => !daSonda.includes(i.id));
  localStorage.setItem('roquetify:pastas', JSON.stringify(dado));
  await esperar(200);
  return { apagadas: daSonda, restam: (JSON.parse(localStorage.getItem('roquetify:pastas') || '{}').pastas || []).map((p) => p.nome) };
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 1200));

  console.log('='.repeat(82));
  console.log(' CRIAR A PASTA, ABRIR O BALAO, E LIMPAR PELO ID');
  console.log('='.repeat(82) + '\n');

  // ---------------------------------------------------------------- criar
  const c = await avalia(cdp, CRIAR);
  if (c.erro) { console.log('  ERRO a criar: ' + c.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }
  const v = c.ok;

  console.log('  1. CRIAR A PASTA PELO MENU');
  console.log('     o dialogo abriu ..... ' + v.abriuDialogo + '  «' + v.tituloDialogo + '»');
  console.log('     ANTES:');
  for (const l of v.linhasAntes) console.log(`       ${String(l.tipo).padEnd(9)} ${l.nome}`);
  console.log('     DEPOIS:');
  for (const l of v.linhasDepois) console.log(`       ${String(l.tipo).padEnd(9)} ${String(l.nome).padEnd(32)} ${l.contagem || ''}  mosaico=${l.mosaico ?? '-'}`);
  console.log(`     *** indice: a playlist estava em ${v.indiceDoAlvo}, a pasta ficou em ${v.indiceDaPasta} ***`);

  console.log('\n     print ..... ' + await foto(cdp, 'PASTAS-APP-2-CRIADA'));

  // ---------------------------------------------------------------- balao
  const b = await avalia(cdp, ABRIR_BALAO);
  if (b.erro) console.log('\n  2. ERRO no balao: ' + b.erro);
  else {
    const o = b.ok;
    console.log('\n  2. O BALAO');
    console.log('     abriu ............... ' + o.abriu);
    console.log('     a pasta ............. ' + JSON.stringify(o.pasta));
    console.log('     o balao ............. ' + JSON.stringify(o.balao));
    console.log('     *** a\' DIREITA ...... ' + o.paraOLado + ' ***');
    console.log('     por baixo ........... ' + o.porBaixo + '   (tem de ser false)');
    console.log('     o titulo ............ «' + o.titulo + '»');
    console.log('     os itens ............ ' + JSON.stringify(o.itens));
    console.log('     o fundo ............. ' + o.fundo);
    console.log('     a sombra ............ ' + o.sombra);
    console.log('     o raio .............. ' + o.raio);
    console.log('     o aria-expanded ..... ' + o.ariaExpanded);
    console.log('\n     print ..... ' + await foto(cdp, 'PASTAS-APP-3-BALAO'));
  }

  // ---------------------------------------------------------------- esc
  const e = await avalia(cdp, FECHAR_ESC);
  if (e.erro) console.log('\n  3. ERRO no Esc: ' + e.erro);
  else console.log('\n  3. O ESC ............... ' + e.ok.fechou + '   (aria-expanded ' + e.ok.ariaExpanded + ')');

  // ---------------------------------------------------------------- limpar
  const l = await avalia(cdp, LIMPAR);
  console.log('\n  4. LIMPEZA (pelo id)');
  if (l.erro) console.log('     ERRO: ' + l.erro);
  else if (l.ok.nada) console.log('     nada para apagar');
  else console.log('     apagadas .... ' + JSON.stringify(l.ok.apagadas) + '   restam: ' + JSON.stringify(l.ok.restam));

  console.log('\n' + '='.repeat(82));
  const ok = v.aPasta && b.ok?.paraOLado && !b.ok?.porBaixo && e.ok?.fechou;
  console.log(ok
    ? '  >>> A PASTA, O BALAO LATERAL E O ESC FUNCIONAM NO ROQUETIFY.'
    : '  >>> FALTA ALGO — *ver acima.*');

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
