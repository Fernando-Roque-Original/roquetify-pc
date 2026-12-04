/**
 * language: JavaScript (ESM) — TEXTO A PASSAR por baixo do rodape (opcao B)
 * file: sondas/o-texto-passa-por-baixo-do-rodape.mjs
 *
 * ===========================================================================
 * O OPERADOR, com print de perto
 * ===========================================================================
 * *O rodape «Abrir no player Spotify» esta' opaco — *e **por baixo dele** ve-se
 * `«arquivo MP3 — abre em qualquer leitor (recomprime: perde um pouco de
 * qualidade)»` e um `<select>`.*
 *
 * ***E o senhor respondeu `b`: TEXTO A PASSAR.***
 *
 * *MEDIDO antes:* *o `.dialog-actions` **visivel** tem `position: sticky` — *mas
 * o `getComputedStyle` devolveu `background: rgb(241,248,246)` (branco) num dos
 * rodapes, e o **tema** do dialogo e' escuro.*
 *
 * ***Logo ha' mais do que um `.dialog-actions` e ha' mais do que um fundo.***
 *
 * O que esta sonda faz:
 *   1. lista **todos** os `.dialog-actions` do dialogo aberto, com rect e fundo
 *   2. marca o que esta' **no ecra** e o que tem **texto por baixo**
 *   3. para o visivel: quem esta' nos seus 4 cantos (`elementFromPoint`)
 *   4. e mede o **espaco reservado** (o `padding-bottom` do form vs a altura dele)
 */

import fs from 'node:fs';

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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 160)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1100 ? t.slice(0, 1100) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O TEXTO A PASSAR POR BAIXO DO RODAPE');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await espera(500);
    document.querySelector("#source-settings")?.click();
    await esperar(1800);
    return { aberto: Boolean(document.querySelector("#source-dialog")?.open) };
  })()`);
  await espera(1000);

  // *rolar ate' ao fundo, que e' onde o operador viu o problema*
  await ev(cdp, 'rolar ao fundo', `(() => {
    const d = document.querySelector("#source-dialog");
    d.scrollTop = d.scrollHeight;
    return { scrollTop: d.scrollTop, scrollH: d.scrollHeight, clientH: d.clientHeight };
  })()`);
  await espera(900);

  await ev(cdp, '1. TODOS os .dialog-actions', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    return [...d.querySelectorAll(".dialog-actions")].map((el, i) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return {
        i,
        rect: { y: Math.round(r.top), fundo: Math.round(r.bottom), h: Math.round(r.height) },
        noEcra: r.bottom > 0 && r.top < innerHeight,
        position: cs.position, bottom: cs.bottom, zIndex: cs.zIndex,
        background: cs.backgroundColor, marginBottom: cs.marginBottom,
        texto: (el.textContent || "").trim().slice(0, 26),
      };
    });
  })()`);

  await ev(cdp, '2. o VISIVEL: quem esta nos cantos', `(() => {
    const d = document.querySelector("#source-dialog");
    const vis = [...d.querySelectorAll(".dialog-actions")]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter((x) => x.r.bottom > 0 && x.r.top < innerHeight && x.r.height > 0)
      .sort((a, b) => b.r.top - a.r.top)[0];
    if (!vis) return "nenhum rodape visivel";
    const { el, r } = vis;
    const cs = getComputedStyle(el);
    const pontos = [
      { nome: "canto sup-esq", x: Math.round(r.left + 8), y: Math.round(r.top + 4) },
      { nome: "canto sup-dir", x: Math.round(r.right - 8), y: Math.round(r.top + 4) },
      { nome: "MEIO", x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) },
      { nome: "*** JC ABRIR ***", x: Math.round(r.right - 60), y: Math.round(r.top + r.height / 2) },
    ];
    return {
      rodape: { y: Math.round(r.top), fundo: Math.round(r.bottom), h: Math.round(r.height), texto: (el.textContent || "").trim().slice(0, 26) },
      css: { position: cs.position, bottom: cs.bottom, zIndex: cs.zIndex, background: cs.backgroundColor, opacity: cs.opacity, isolation: cs.isolation },
      quem: pontos.map((p) => {
        const e2 = document.elementFromPoint(p.x, Math.min(Math.max(p.y, 1), innerHeight - 2));
        return { ponto: p.nome, quem: e2 ? (e2.id || String(e2.className) || e2.tagName).toString().slice(0, 30) : null };
      }),
    };
  })()`);

  await ev(cdp, '3. o espaco reservado', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const ra = [...d.querySelectorAll(".dialog-actions")]
      .map((el) => ({ el, r: el.getBoundingClientRect() }))
      .filter((x) => x.r.height > 0)
      .sort((a, b) => b.r.top - a.r.top)[0];
    if (!form || !ra) return "sem form ou rodape";
    const rf = form.getBoundingClientRect();
    const csf = getComputedStyle(form);
    return {
      form: { fundo: Math.round(rf.bottom), paddingBottom: csf.paddingBottom },
      rodape: { altura: Math.round(ra.r.height), topo: Math.round(ra.r.top) },
      rodapeEOTopoDoPadding: Math.round(rf.bottom - ra.r.height),
      reservadoChega: Math.round(parseFloat(csf.paddingBottom)) >= Math.round(ra.r.height) ? "sim" : "*** NAO ***",
    };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\rodape-b.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
