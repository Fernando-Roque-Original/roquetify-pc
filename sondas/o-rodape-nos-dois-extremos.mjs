/**
 * language: JavaScript (ESM) — o rodape nos DOIS extremos do scroll
 * file: sondas/o-rodape-nos-dois-extremos.mjs
 *
 * ===========================================================================
 * O OPERADOR: «o footer desgruda ao rolar pra cima»
 * ===========================================================================
 * *Ja' se sabe (medido em `a-ordem-do-form.mjs`):*
 *
 *     o form tem 18 filhos
 *     «Abrir no player Spotify» e' o filho **17** — ***o ultimo***
 *     ***0 irmaos depois dele*** · `position: sticky` · casa `:last-of-type`
 *
 * ***Logo a ordem NAO e' o problema.*** *O `sticky` esta' bem declarado.*
 *
 * ---------------------------------------------------------------------------
 * A HIPOTESE, e como se testa
 * ---------------------------------------------------------------------------
 * *`position: sticky; bottom: 0` cola enquanto o elemento **ainda nao chegou ao
 * seu lugar no fluxo**.* *Quando o scroll chega perto do fim, ele **volta** ao
 * lugar natural — *e se esse lugar nao for o fundo do dialogo, o rodape «desgruda».*
 *
 * *Logo mede-se em **tres** posicoes:*
 *
 *     1. scroll no TOPO ........ o que se ve (o rodape nao deve estar a vista)
 *     2. scroll no MEIO ........ o rodape deve estar colado ao fundo do dialogo
 *     3. scroll no FIM ......... o rodape no lugar natural
 *
 * *E compara-se, em cada uma:*
 *     - `rodape.fundo` vs `dialogo.fundo`   → ***tem de ser ~0 em todas***
 *     - `scrollTop`, `maxScroll`, `stickyTop` (o `top` computado)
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const MEDIR = `(() => {
  const d = document.querySelector("#source-dialog");
  if (!d) return "sem dialogo";
  const form = d.querySelector("form");
  const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
  const ra = acoes[acoes.length - 1];
  if (!ra) return "sem rodape";
  const rd = d.getBoundingClientRect(), rf = form.getBoundingClientRect(), rr = ra.getBoundingClientRect();
  const cs = getComputedStyle(ra);
  return {
    scroll: d.scrollTop,
    max: d.scrollHeight - d.clientHeight,
    dialogo: { y: Math.round(rd.top), fundo: Math.round(rd.bottom), h: Math.round(rd.height) },
    form: { y: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height) },
    rodape: { y: Math.round(rr.top), fundo: Math.round(rr.bottom), h: Math.round(rr.height) },
    distanciaAoFundoDoDialogo: Math.round(rr.bottom - rd.bottom),
    posicao: cs.position, bottom: cs.bottom,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' O RODAPE NOS TRES EXTREMOS');
  console.log('='.repeat(96) + '\n');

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

  for (const [nome, fracao] of [['TOPO', 0], ['MEIO', 0.5], ['FIM', 1]]) {
    console.log(`\n  ── ${nome} ──`);
    await ev(cdp, 'rolar', `(() => {
      const d = document.querySelector("#source-dialog");
      d.scrollTop = Math.round((d.scrollHeight - d.clientHeight) * ${fracao});
      return d.scrollTop;
    })()`);
    await espera(700);
    const m = await ev(cdp, '  medição', MEDIR);
    if (m && typeof m === 'object') {
      const dist = m.distanciaAoFundoDoDialogo;
      const marca = Math.abs(dist) <= 2 ? '*** COLADO ***' : (dist > 0 ? `*** FLUTUA ${dist} ACIMA ***` : `*** PASSA ${-dist} ABAIXO ***`);
      console.log(`  ${marca}`);
    }
  }

  // *print no estado do MEIO (onde o operador viu o defeito)*
  await ev(cdp, 'rolar 60%', `(() => { const d = document.querySelector("#source-dialog"); d.scrollTop = Math.round((d.scrollHeight - d.clientHeight) * 0.6); return d.scrollTop; })()`);
  await espera(700);
  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\rodape-no-meio.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
