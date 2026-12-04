/**
 * language: JavaScript (ESM) — as pastas na sidebar do Roquetify
 * file: sondas/as-pastas-na-sidebar.mjs
 *
 * ===========================================================================
 * O QUE SE MEDE, com o app a correr
 * ===========================================================================
 *   1. a sidebar desenha as playlists (a fila) como antes?
 *   2. o menu da playlist tem «Criar pasta com esta playlist»?
 *   3. ao criar, a pasta aparece NO LUGAR da playlist?
 *   4. ao clicar na pasta, o balao abre A' DIREITA dela?
 *   5. o `Esc` fecha?
 *   6. apagar a pasta devolve as playlists?
 *
 * ***Tudo por ID, e nada por nome*** — *a regra da ronda 25/10.*
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

const avalia = async (cdp, expr) => {
  try {
    const r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
    if (r.exceptionDetails) return { erro: String(r.exceptionDetails.exception?.description || '').slice(0, 300) };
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

const IR_PARA_BIBLIOTECA = `
(async () => {
  const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
  location.hash = '#/library';
  await esperar(1400);
  return { hash: location.hash };
})()
`;

const LER_A_SIDEBAR = `
(() => {
  const caixa = document.querySelector('.sidebar-favorites');
  if (!caixa) return { erro: 'sem .sidebar-favorites' };
  const linhas = [...caixa.children].map((el) => ({
    tipo: el.dataset?.tipo || (el.classList.contains('sidebar-pasta') ? 'pasta' : 'playlist'),
    id: el.dataset?.id || null,
    nome: (el.querySelector('strong') || {}).textContent || null,
    contagem: (el.querySelector('small') || {}).textContent || null,
    mosaico: el.querySelectorAll('.sidebar-pasta-mosaico img').length,
  }));
  return { linhas, vazio: caixa.querySelector('.sidebar-vazio')?.textContent || null };
})()
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 1200));

  console.log('='.repeat(80));
  console.log(' AS PASTAS NA SIDEBAR DO ROQUETIFY');
  console.log('='.repeat(80) + '\n');

  const ir = await avalia(cdp, IR_PARA_BIBLIOTECA);
  if (ir.erro) { console.log('  ERRO: ' + ir.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }

  const antes = await avalia(cdp, LER_A_SIDEBAR);
  if (antes.erro) { console.log('  ERRO a ler a sidebar: ' + antes.erro); try { cdp.ws.close(); } catch { /* ok */ } return; }

  console.log('  1. A SIDEBAR (a fila), antes de tudo');
  if (!antes.ok || !Array.isArray(antes.ok.linhas)) {
    console.log('     *** resposta inesperada: ' + JSON.stringify(antes.ok).slice(0, 300));
    try { cdp.ws.close(); } catch (e) { /* ok */ }
    return;
  }
  if (antes.ok.vazio) console.log('     vazia: «' + antes.ok.vazio + '»');
  for (const l of antes.ok.linhas) {
    console.log(`     ${String(l.tipo).padEnd(9)} ${String(l.nome || '?').padEnd(34)} ${String(l.contagem || '').padEnd(12)} mosaico=${l.mosaico}`);
  }
  console.log('\n     print ..... ' + await foto(cdp, 'PASTAS-APP-1-SIDEBAR'));

  // ---- 2. o menu de uma playlist tem «Criar pasta»? ----
  const menu = await avalia(cdp, `
    (async () => {
      const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const alvo = document.querySelector('.sidebar-favorites [data-tipo="playlist"], .sidebar-favorites .sidebar-favorite');
      if (!alvo) return { erro: 'sem playlist na sidebar' };
      const r = alvo.getBoundingClientRect();
      alvo.dispatchEvent(new MouseEvent('contextmenu', {
        bubbles: true, cancelable: true, view: window,
        clientX: Math.round(r.left + 60), clientY: Math.round(r.top + 18),
      }));
      await esperar(500);
      const m = document.querySelector('#track-context-menu');
      const itens = m ? [...m.querySelectorAll('button')].map((b) => (b.textContent || '').trim()) : [];
      if (m) { m.hidden = true; m.replaceChildren(); }
      return { abriu: !!m, itens, idDaPlaylist: alvo.dataset?.id || null };
    })()
  `);
  if (menu.erro) console.log('\n  2. ERRO no menu: ' + menu.erro);
  else {
    console.log('\n  2. O MENU DA PLAYLIST NA SIDEBAR');
    console.log('     abriu ............. ' + menu.ok.abriu);
    console.log('     os itens .......... ' + JSON.stringify(menu.ok.itens));
    console.log('     a playlist ........ ' + menu.ok.idDaPlaylist);
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
