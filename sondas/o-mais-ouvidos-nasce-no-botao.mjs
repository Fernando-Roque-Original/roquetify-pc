/**
 * language: JavaScript (ESM) — o painel «Mais ouvidos» nasce ao lado do botao?
 * file: sondas/o-mais-ouvidos-nasce-no-botao.mjs
 *
 * ===========================================================================
 * O RELATO, com print
 * ===========================================================================
 * ***«ao clicar no botao mais ouvidos a caixa de mais ouvida nasce la embaixo».***
 *
 * *O CSS tinha `bottom: calc(var(--dock-height) + 8px)` — *o molde do
 * `.tools-panel`, que vive no fundo.*
 *
 * O que se mede:
 *   1. a distancia vertical entre o botao e o painel *(tem de ser pequena)*
 *   2. o painel esta' DENTRO do ecra' (nem acima, nem abaixo)
 *   3. a distancia ao botao comparada com a distancia ao fundo da janela
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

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

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 190 ? t.slice(0, 190) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(88));
  console.log(' O «MAIS OUVIDOS» NASCE AO LADO DO BOTAO?');
  console.log('='.repeat(88) + '\n');

  await ev(cdp, 'ir para Recentes', 'location.hash = "#/history"');
  await espera(1600);
  await ev(cdp, 'rolar ao topo', `(() => {
    for (const e of document.querySelectorAll("*")) {
      if (e.scrollHeight > e.clientHeight + 40 && e.clientHeight > 200
          && /(auto|scroll)/.test(getComputedStyle(e).overflowY)) e.scrollTop = 0;
    }
    window.scrollTo(0, 0);
    return "ok";
  })()`);
  await espera(500);

  // *fechar se estiver aberto*
  await ev(cdp, 'garantir que esta fechado', `(() => {
    const p = document.querySelector("#mais-ouvidos");
    if (p && !p.hidden) document.querySelector("#mais-ouvidos-close")?.click();
    return p ? p.hidden : "sem painel";
  })()`);
  await espera(300);

  // *abrir*
  const abriu = await ev(cdp, 'clicar no botao e medir', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    const botao = document.querySelector("#mais-ouvidos-open");
    const painel = document.querySelector("#mais-ouvidos");
    if (!botao || !painel) return { erro: "sem botao ou painel" };
    botao.click();
    await esperar(600);
    const rb = botao.getBoundingClientRect();
    const rp = painel.getBoundingClientRect();
    const cs = getComputedStyle(painel);
    return {
      aberto: !painel.hidden,
      botao: { y: Math.round(rb.top), baixo: Math.round(rb.bottom), x: Math.round(rb.left), direita: Math.round(rb.right) },
      painel: { y: Math.round(rp.top), x: Math.round(rp.left), h: Math.round(rp.height), w: Math.round(rp.width), baixo: Math.round(rp.bottom) },
      // *a distancia do TOPO do painel ao FUNDO do botao*
      distanciaDoBotao: Math.round(rp.top - rb.bottom),
      // *e a distancia do painel ao FUNDO da janela*
      distanciaAoFundo: Math.round(window.innerHeight - rp.bottom),
      cssTop: cs.top, cssBottom: cs.bottom, cssLeft: cs.left,
      aJanela: window.innerHeight,
      contentoNaTela: rp.top >= 0 && rp.bottom <= window.innerHeight + 1,
    };
  })()`);

  if (abriu && !abriu.erro) {
    console.log('  o botao ............. ' + JSON.stringify(abriu.botao));
    console.log('  o painel ............ ' + JSON.stringify(abriu.painel));
    console.log('  o css ............... top=' + abriu.cssTop + ' bottom=' + abriu.cssBottom + ' left=' + abriu.cssLeft);
    console.log('  *** distancia ao BOTAO: ' + abriu.distanciaDoBotao + 'px ***');
    console.log('  *** distancia ao FUNDO: ' + abriu.distanciaAoFundo + 'px ***');
    console.log('  *** cabe na tela: ' + abriu.contentoNaTela + ' ***');
  } else if (abriu) {
    console.log('  ' + abriu.erro);
  }

  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/MAIS-OUVIDOS-NO-BOTAO.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  // *fechar*
  await ev(cdp, 'fechar', 'document.querySelector("#mais-ouvidos-close")?.click(); "ok"');

  console.log('\n' + '='.repeat(88));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
