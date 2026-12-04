/**
 * language: JavaScript (ESM) — o rodape em VINTE posicoes de scroll
 * file: sondas/o-rodape-em-vinte-posicoes.mjs
 *
 * ===========================================================================
 * O OPERADOR: «o footer desgruda ao rolar pra cima»
 * ===========================================================================
 * *As medicoes anteriores usaram tres posicoes fixas (0%, 50%, 100%) e deram
 * sempre `-25`* — *que se provou ser o `padding: 24px` + `border: 1px` do
 * dialogo, nao um defeito do rodape.*
 *
 * ***Mas «desgruda ao rolar» e' um fenomeno CONTINUO.*** *Logo mede-se em vinte
 * pontos, e olha-se a **variacao** da distancia:*
 *
 *   - se a distancia for **constante** ....... e' layout (padding/borda)
 *   - se **mudar** com o scroll .............. e' o `sticky` a soltar
 *
 * *E — decisivo — regista-se o **scrollTop** em que o rodape deixa de colar,
 * comparando-o com o ponto em que ele **entra em vista** pela primeira vez.*
 *
 * Uma tabela dos 20 pontos diz tudo de uma vez, sem eu adivinhar.
 */

import fs from 'node:fs';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas.find((p) => (p.url || '').includes('41730')) || paginas[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const d = document.querySelector("#source-dialog");
  if (!d) return null;
  const form = d.querySelector("form");
  const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
  const ra = acoes[acoes.length - 1];
  if (!ra) return null;
  const rd = d.getBoundingClientRect(), rr = ra.getBoundingClientRect();
  const clientFundo = rd.top + d.clientHeight - (parseFloat(getComputedStyle(d).borderBottomWidth) || 0);
  return {
    scroll: Math.round(d.scrollTop),
    rodapeTopo: Math.round(rr.top),
    rodapeFundo: Math.round(rr.bottom),
    visto: rr.bottom > rd.top && rr.top < rd.bottom,
    desvioAoBordoDeConteudo: Math.round(rr.bottom - clientFundo),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(94));
  console.log(' O RODAPE EM VINTE POSICOES DE SCROLL');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const b = document.querySelector("#source-settings");
    if (b) b.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true };
    }
    return { aberto: false };
  })()`);
  await espera(1500);

  const max = await ev(cdp, 'o scroll máximo', `(() => { const d = document.querySelector("#source-dialog"); return d.scrollHeight - d.clientHeight; })()`);
  if (!max) { console.log('  *** sem dialogo ***'); return; }

  console.log('  scroll   rodapé.topo  rodapé.fundo   visível   desvio ao bordo');
  console.log('  ' + '─'.repeat(70));

  const desvios = [];
  const visiveis = [];
  for (let i = 0; i <= 19; i++) {
    const alvo = Math.round((max * i) / 19);
    await ev(cdp, null, `(() => { const d = document.querySelector("#source-dialog"); d.scrollTop = ${alvo}; return d.scrollTop; })()`);
    await espera(120);
    const m = await ev(cdp, null, MEDIR);
    if (!m) continue;
    desvios.push(m.desvioAoBordoDeConteudo);
    if (m.visto) visiveis.push(m.scroll);
    const marca = m.visto ? '' : ' (fora de vista)';
    console.log(`  ${String(m.scroll).padStart(5)}   ${String(m.rodapeTopo).padStart(9)}  ${String(m.rodapeFundo).padStart(10)}   ${String(m.visto).padEnd(7)}  ${String(m.desvioAoBordoDeConteudo).padStart(6)}${marca}`);
  }

  const unicos = [...new Set(desvios)];
  console.log(`\n  ***desvios distintos: ${unicos.length} · valores: [${unicos.join(', ')}]***`);
  console.log(`  ***${unicos.length === 1 ? 'CONSTANTE → é layout, não sticky' : 'VARIA → é o sticky a soltar-se'}***`);
  if (visiveis.length) console.log(`  ***primeiro scroll em que o rodapé aparece: ${visiveis[0]}***`);

  // *print nos extremos*
  for (const [nome, frac] of [['topo', 0], ['fim', 1]]) {
    await ev(cdp, null, `(() => { const d = document.querySelector("#source-dialog"); d.scrollTop = Math.round((d.scrollHeight - d.clientHeight) * ${frac}); return d.scrollTop; })()`);
    await espera(500);
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', clip: { x: 600, y: 0, width: 720, height: 1032, scale: 1 } }).catch(() => null);
    if (shot?.data) {
      const caminho = process.env.TEMP + `\\rodape-${nome}.png`;
      fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
      console.log(`  print ${nome}: ${caminho}`);
    }
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
