/**
 * language: JavaScript (ESM) — o rodape cobre o texto: os dois numeros que decidem
 * file: sondas/o-rodape-cobre-o-texto.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * ***«veja ai ainda esta bugado o footer, mostrando o fundo»***
 *
 * *O print mostra «Restaurar e recarregar» **cortado ao meio** logo abaixo do
 * rodape «Abrir no player Spotify».*
 *
 * ---------------------------------------------------------------------------
 * A PERGUNTA, e sao DOIS numeros
 * ---------------------------------------------------------------------------
 * *O `.dialog-actions:last-of-type` ficou `sticky; bottom: 0`.*
 * *E o `form` tem `padding-bottom: 99px`.*
 *
 * ***Um `sticky` ocupa o seu lugar NO FLUXO **e** cola. Entao:**
 *
 *   - se o `padding-bottom` de 99 **soma-se** ao rodape que ja' ocupa lugar ->
 *     ha’ uma faixa vazia no fim
 *   - se o rodape cola ao fundo do **dialogo** mas o form continua a passar ->
 *     o conteudo aparece por baixo
 *
 * O que esta sonda mede, com o dialogo rolado ao fim:
 *   1. o rect do rodape **ultimo** (y, fundo, altura)
 *   2. o rect do **form** (fundo) e o `padding-bottom` computado
 *   3. ***o ultimo filho do form ANTES do rodape*** — *o fundo dele contra o topo do rodape*
 *   4. o `scrollHeight` vs `clientHeight` do dialogo, e o `scrollTop` maximo
 *   5. quem esta' **por baixo** do rodape (`elementFromPoint` a 6 px do fundo)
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1000 ? t.slice(0, 1000) + '…' : t}`);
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
  console.log(' O RODAPE COBRE O TEXTO? (os dois numeros)');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const d = document.querySelector("#source-settings");
    if (!d) return "sem botao Preferencias";
    d.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true, ms: i * 300 };
    }
    return { aberto: false };
  })()`);
  await espera(1200);

  await ev(cdp, 'rolar ao fim', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    d.scrollTop = d.scrollHeight;
    return { scrollTop: d.scrollTop, scrollH: d.scrollHeight, clientH: d.clientHeight, max: d.scrollHeight - d.clientHeight };
  })()`);
  await espera(900);

  await ev(cdp, '1. o rodape ULTIMO', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    if (!form) return "sem form";
    const todos = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ra = todos[todos.length - 1];
    if (!ra) return "sem dialog-actions";
    const rd = d.getBoundingClientRect(), rf = form.getBoundingClientRect(), rr = ra.getBoundingClientRect();
    const cs = getComputedStyle(ra), csf = getComputedStyle(form), csd = getComputedStyle(d);
    return {
      quantosRodapes: todos.length,
      dialogo: { y: Math.round(rd.top), fundo: Math.round(rd.bottom), scrollTop: d.scrollTop, max: d.scrollHeight - d.clientHeight },
      form: { y: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height), paddingBottom: csf.paddingBottom },
      rodape: { y: Math.round(rr.top), fundo: Math.round(rr.bottom), h: Math.round(rr.height), position: cs.position, bottom: cs.bottom, background: cs.backgroundColor },
      diferencaFundoDoRodapeEDoDialogo: Math.round(rr.bottom - rd.bottom),
      diferencaFundoDoRodapeEDoForm: Math.round(rr.bottom - rf.bottom),
    };
  })()`);

  await ev(cdp, '2. o ultimo filho ANTES do rodape', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const filhos = [...form.children];
    const iRod = filhos.findIndex((el) => el.matches(".dialog-actions"));
    const antes = filhos.slice(0, iRod).reverse().find((el) => el.getBoundingClientRect().height > 0);
    const ra = [...form.querySelectorAll(":scope > .dialog-actions")].pop();
    if (!antes || !ra) return "sem irmao antes";
    const rb = antes.getBoundingClientRect(), rr = ra.getBoundingClientRect();
    return {
      antes: { tag: antes.className || antes.tagName, y: Math.round(rb.top), fundo: Math.round(rb.bottom), h: Math.round(rb.height), texto: (antes.textContent || "").trim().slice(0, 30) },
      rodapeTopo: Math.round(rr.top),
      sobraEntreEles: Math.round(rr.top - rb.bottom),
      oAntesFicaCortado: rb.bottom > rr.top + 1,
    };
  })()`);

  await ev(cdp, '3. quem esta por baixo do rodape', `(() => {
    const d = document.querySelector("#source-dialog");
    const ra = [...d.querySelectorAll("form > .dialog-actions")].pop();
    if (!ra) return "sem rodape";
    const rr = ra.getBoundingClientRect();
    const y = Math.round(rr.bottom - 4);
    const xs = [Math.round(rr.left + 40), Math.round(rr.left + rr.width / 2), Math.round(rr.right - 40)];
    return xs.map((x) => {
      const el = document.elementFromPoint(x, Math.min(Math.max(y, 1), innerHeight - 2));
      return { x, y, quem: el ? (el.id || String(el.className) || el.tagName).toString().slice(0, 32) : null };
    });
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\rodape-cobre-texto.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
