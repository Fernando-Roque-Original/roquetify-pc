/**
 * language: JavaScript (ESM) — o dialogo voltou a MODAL, e a barra?
 * file: sondas/o-voltou-a-ser-modal.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR DISSE, com duas imagens
 * ===========================================================================
 * ***«arrume, ficou muito ruim agora; *faz uma animacao e aparece. *Eu so'
 * queria que fosse uma guia que nem estava, mas arrumasse o problema.»***
 *
 * ***E ele tem razao:*** *com `show()` o `<dialog>` deixa de entrar na **top
 * layer** — *a pagina **nao escurece**, *a Home passa por fora do dialogo, *e o
 * `Esc`/foco preso desaparecem.*
 *
 * ***O `showModal()` ja' voltou*** (`app.js`), e o `::backdrop` tambem.
 *
 * O que esta sonda confirma:
 *   1. o dialogo esta' **`:modal`**
 *   2. a pagina **escurece** (o backdrop existe, com `rgba(0,0,0,.1)`)
 *   3. o `Esc` **fecha**
 *   4. e o que continua mal: *a pilha no botao maximizar, com o modal aberto*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 40000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  console.log(`  ${etiqueta.padEnd(22)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' VOLTOU A SER MODAL?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return { abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(800);

  await ev(cdp, '1. abrir as Preferências', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);

  await ev(cdp, '2. É modal? escurece?', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d || !d.open) return "nao abriu";
    const bd = getComputedStyle(d, "::backdrop");
    return {
      open: d.open,
      modal: d.matches(":modal"),
      backdrop: { display: bd.display, background: bd.backgroundColor, inset: bd.inset },
      temBefore: getComputedStyle(d, "::before").content !== "none" ? "*** ainda tem ::before ***" : "sem ::before",
    };
  })()`);

  await ev(cdp, '3. o Esc fecha?', `(async () => {
    const d = document.querySelector("#source-dialog");
    d.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await new Promise((ok) => setTimeout(ok, 400));
    return { open: d.open };
  })()`);

  await espera(600);
  await ev(cdp, '4. reabrir para o print', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\modal-de-volta.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
