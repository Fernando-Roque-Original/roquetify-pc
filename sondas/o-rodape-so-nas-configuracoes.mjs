/**
 * language: JavaScript (ESM) — o rodapé «Abrir no player Spotify» só nas Configurações
 * file: sondas/o-rodape-so-nas-configuracoes.mjs
 *
 * ===========================================================================
 * O OPERADOR, com o print das Preferências
 * ===========================================================================
 * ***«tem que retirar esse botao abrir no player spotify da aba preferencias ne».***
 *
 * ***E tem razão:*** *o botão age sobre o campo `#spotify-link`, que vive nas
 * **Configurações**.* *Nas Preferências era um botão sem assunto.*
 *
 * ---------------------------------------------------------------------------
 * O QUE FOI FEITO, E O DEFEITO QUE APARECEU PELO CAMINHO
 * ---------------------------------------------------------------------------
 *   `app.js` ....... `mostrarAbaDasPreferencias()` poe `hidden` no rodape
 *                    quando a aba é `preferencias`
 *   `styles.css` ... ***`.dialog-actions[hidden] { display: none; }`***
 *
 * *Sem essa segunda linha, o `hidden` **nao funcionava**:* *o `.dialog-actions`
 * declara `display: flex` (L6593), e o `hidden` do browser e' um `display: none`
 * de **especificidade zero** — *perde para qualquer `display` de autor.*
 * *(O mesmo ja' tinha acontecido com o `.pref-aba[hidden]` no mesmo dia.)*
 *
 * O que esta sonda mede, **nas duas abas**:
 *   1. o rodapé `#spotify-link-open`: `hidden`, `display` computado, e o rect
 *   2. e a altura visível de cada aba — *para se ver que o conteúdo respira*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 600 ? t.slice(0, 600) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const d = document.querySelector("#source-dialog");
  const b = document.querySelector("#spotify-link-open");
  const rb = b ? b.getBoundingClientRect() : null;
  const cs = b ? getComputedStyle(b) : null;
  const aba = [...d.querySelectorAll(".pref-aba")].find((el) => !el.hidden);
  const rd = aba ? aba.getBoundingClientRect() : null;
  return {
    aba: d.dataset.aba,
    rodape: b ? {
      hidden: b.closest(".dialog-actions").hidden,
      display: cs.display,
      visivel: rb.width > 0 && rb.height > 0,
      y: Math.round(rb.top),
    } : "*** o botao nao existe ***",
    alturaDaAbaVisivel: rd ? Math.round(rd.height) : null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(96));
  console.log(' O RODAPÉ «Abrir no player Spotify» — só nas Configurações');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'fechar tudo', `(() => { document.querySelectorAll("dialog[open]").forEach((x) => x.close()); return "ok"; })()`);
  await espera(600);

  console.log('  ── 1. PREFERÊNCIAS ──');
  await ev(cdp, 'abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(1600);
  await ev(cdp, 'o rodapé', MEDIR);

  const shot1 = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot1?.data) {
    const c1 = process.env.TEMP + '\\pref-sem-o-botao.png';
    fs.writeFileSync(c1, Buffer.from(shot1.data, 'base64'));
    console.log('  print: ' + c1);
  }

  await ev(cdp, 'fechar', `(() => { document.querySelector("#source-dialog").close(); return "ok"; })()`);
  await espera(600);

  console.log('\n  ── 2. CONFIGURAÇÕES ──');
  await ev(cdp, 'abrir', `(() => { document.querySelector("#source-configuracoes").click(); return "ok"; })()`);
  await espera(1600);
  await ev(cdp, 'o rodapé', MEDIR);

  const shot2 = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot2?.data) {
    const c2 = process.env.TEMP + '\\config-com-o-botao.png';
    fs.writeFileSync(c2, Buffer.from(shot2.data, 'base64'));
    console.log('  print: ' + c2);
  }

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
