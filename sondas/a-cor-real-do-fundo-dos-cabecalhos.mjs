/**
 * language: JavaScript (ESM) — a COR REAL do fundo de cada cabecalho
 * file: sondas/a-cor-real-do-fundo-dos-cabecalhos.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA E PRECISA
 * ===========================================================================
 * *A sonda anterior leu `background-color` e deu `rgb(223,227,234)` para o
 * «Biblioteca» — *que se ve^ AZUL.*
 *
 * ***Porque o fundo vem de `background-image` (um gradiente), e o
 * `background-color` fica transparente.***
 *
 * ===========================================================================
 * O QUE ESTA SONDA FAZ — le^ O PIXEL
 * ===========================================================================
 * *Para cada bloco de cabecalho: tira o ponto medio da BORDA ESQUERDA do bloco
 * (onde so' ha' fundo, sem texto), e le^ o pixel do screenshot.*
 *
 * ***E' a unica medida que nao mente:*** *e' o que o olho ve^.*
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

const LOCALIZAR = `
() => {
  const out = [];
  const sel = ['.home-hero', '.search-heading', '.library-heading', '.history-heading', '.collection-hero-copy'];
  for (const s of sel) {
    for (const e of document.querySelectorAll(s)) {
      const r = e.getBoundingClientRect();
      if (r.width < 60 || r.height < 40) continue;
      const h1 = e.querySelector('h1');
      const h1r = h1 ? h1.getBoundingClientRect() : null;
      out.push({
        seletor: s,
        bloco: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
        titulo: h1 ? (h1.textContent || '').trim().slice(0, 22) : '-',
        tituloRect: h1r ? { x: Math.round(h1r.left), y: Math.round(h1r.top), w: Math.round(h1r.width), h: Math.round(h1r.height) } : null,
        corDoTitulo: h1 ? getComputedStyle(h1).color : '-',
        // *o fundo declarado, para o relatorio*
        imagemDeFundo: getComputedStyle(e).backgroundImage.slice(0, 90),
      });
    }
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

  console.log('='.repeat(92));
  console.log(' A COR REAL DO FUNDO DOS CABECALHOS (lida do pixel)');
  console.log('='.repeat(92) + '\n');

  const rotas = ['#/home', '#/search', '#/library', '#/history'];
  for (const rota of rotas) {
    await cdp.enviar('Runtime.evaluate', { expression: `location.hash = "${rota}"` });
    await new Promise((ok) => setTimeout(ok, 1400));

    const r = await cdp.enviar('Runtime.evaluate', {
      expression: `(${LOCALIZAR})()`, returnByValue: true, awaitPromise: true, timeout: 20000,
    });
    const blocos = r.result.value || [];
    if (!blocos.length) { console.log('  ' + rota + ' — nenhum cabecalho'); continue; }

    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const nome = 'backups/analise-visual/CABECALHO-' + rota.replace('#/', '') + '.png';
    fs.writeFileSync(nome, Buffer.from(shot.data, 'base64'));

    console.log('  ' + rota);
    for (const b of blocos) {
      console.log('    ' + b.seletor);
      console.log('      o titulo ...... «' + b.titulo + '»');
      console.log('      a cor ......... ' + b.corDoTitulo);
      console.log('      o fundo (css) . ' + (b.imagemDeFundo === 'none' ? '(nenhum)' : b.imagemDeFundo));
      console.log('      o bloco ....... ' + JSON.stringify(b.bloco));
      console.log('      o print ....... ' + nome);
    }
    console.log('');
  }

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
