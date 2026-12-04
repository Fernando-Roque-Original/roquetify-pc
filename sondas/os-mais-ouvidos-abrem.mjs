/**
 * language: JavaScript (ESM) — os «Mais ouvidos» abrem e mostram os artistas?
 * file: sondas/os-mais-ouvidos-abrem.mjs
 */

import fs from 'node:fs';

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

const ESTADO = `
() => {
  const p = document.querySelector('#mais-ouvidos');
  const s = document.querySelector('#history-stats');
  const b = document.querySelector('#mais-ouvidos-open');
  return {
    botaoExiste: !!b,
    ariaExpanded: b ? b.getAttribute('aria-expanded') : '-',
    painelExiste: !!p,
    painelAberto: p ? !p.hidden : null,
    statsFilhos: s ? s.children.length : -1,
    painelTextLen: p ? (p.textContent || '').trim().length : 0,
    fundo: p ? getComputedStyle(p).backgroundColor : '-',
    amostra: p ? (p.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 140) : '',
  };
}
`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await new Promise((ok) => setTimeout(ok, 600));

  console.log('='.repeat(76));
  console.log(' OS «MAIS OUVIDOS»');
  console.log('='.repeat(76) + '\n');

  // ir para a pagina Recentes
  await cdp.enviar('Runtime.evaluate', { expression: 'location.hash = "#/history"' });
  await new Promise((ok) => setTimeout(ok, 1800));

  const antes = await cdp.enviar('Runtime.evaluate', {
    expression: `(${ESTADO})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  console.log('  ANTES do clique:');
  console.log('    ' + JSON.stringify(antes.result.value));

  // clicar no botao
  const clique = await cdp.enviar('Runtime.evaluate', {
    expression: `(() => { const b = document.querySelector('#mais-ouvidos-open'); if (!b) return 'sem botao'; b.click(); return 'cliquei'; })()`,
    returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  console.log('\n  o clique .... ' + clique.result.value);
  await new Promise((ok) => setTimeout(ok, 900));

  const depois = await cdp.enviar('Runtime.evaluate', {
    expression: `(${ESTADO})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
  });
  const v = depois.result.value;
  console.log('\n  DEPOIS do clique:');
  console.log('    o painel aberto ..... ' + v.painelAberto);
  console.log('    o aria-expanded ..... ' + v.ariaExpanded);
  console.log('    os filhos do stats .. ' + v.statsFilhos);
  console.log('    o fundo do painel ... ' + v.fundo);
  console.log('    o texto no painel ... ' + v.painelTextLen + ' caracteres');
  console.log('    a amostra ........... «' + v.amostra + '»');

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync('backups/analise-visual/MAIS-OUVIDOS.png', Buffer.from(shot.data, 'base64'));
  console.log('\n  o print ..... backups/analise-visual/MAIS-OUVIDOS.png');

  console.log('\n' + '='.repeat(76));
  if (v.painelAberto === true && v.statsFilhos > 0) {
    console.log('  >>> O PAINEL ABRE E TEM O CONTEUDO.');
  } else if (v.painelAberto === true) {
    console.log('  >>> O painel abre, mas o `#history-stats` esta VAZIO.');
  } else {
    console.log('  >>> O painel NAO abriu.');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
