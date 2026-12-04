/**
 * language: JavaScript (ESM) — quem pinta a caixa cinzenta do «Escolher arquivo»
 * file: sondas/quem-pinta-a-caixa-do-escolher.mjs
 *
 * ===========================================================================
 * A CONTRADICAO
 * ===========================================================================
 * *MEDIDO:*
 *
 *     o file-picker .... x=675  w=555  right=***1230***
 *     os tres filhos ..... right = 707, 865, ***974***  -> todos dentro
 *
 * ***E o print mostra o texto a sair pela direita da caixa.***
 *
 * ***Logo ou a caixa que se ve^ NAO e' o `.file-picker` do Importar
 * (`playlist-import-dialog`), ou o print e' de outro dialogo.***
 *
 * *Note-se:* *as Preferencias tem OUTRO `.file-picker`* — *o «Escolher backup…»* —
 * *e a sonda anterior apanhou-o primeiro (`w:0`, escondido).*
 *
 * O que esta sonda faz, com o Importar aberto:
 *   1. lista **todos** os `.file-picker` da pagina, com o dialogo a que pertencem
 *   2. para o visivel: quem esta' no meio, junto ao bordo direito, e no bordo
 *   3. e o `background` computado de cada um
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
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
  console.log(' QUEM PINTA A CAIXA DO «ESCOLHER ARQUIVO»');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(500);
    const b = [...document.querySelectorAll("button")].find((x) => /importar/i.test(x.textContent || ""));
    if (!b) return "sem botao";
    b.click(); await esperar(1800);
    return "ok";
  })()`);
  await espera(1400);

  await ev(cdp, '1. TODOS os .file-picker', `(() => {
    return [...document.querySelectorAll(".file-picker")].map((f, i) => {
      const r = f.getBoundingClientRect();
      const d = f.closest("dialog");
      const cs = getComputedStyle(f);
      return {
        i,
        dialogo: d ? d.id : "(fora de dialogo)",
        dialogoAberto: d ? d.open : null,
        texto: (f.textContent || "").trim().slice(0, 30),
        rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), right: Math.round(r.right) },
        visivel: r.width > 0,
        background: cs.backgroundColor,
        border: cs.border,
      };
    });
  })()`);

  await ev(cdp, '2. o que esta no bordo direito', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const f = [...d.querySelectorAll(".file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem file-picker visivel";
    const r = f.getBoundingClientRect();
    const y = Math.round(r.top + r.height / 2);
    const pontos = [
      { nome: "esquerda+10", x: Math.round(r.left + 10) },
      { nome: "meio", x: Math.round(r.left + r.width / 2) },
      { nome: "direita-10", x: Math.round(r.right - 10) },
      { nome: "*** alem do bordo ***", x: Math.round(r.right + 30) },
    ];
    return pontos.map((p) => {
      const el = document.elementFromPoint(p.x, y);
      return { ponto: p.nome, x: p.x, quem: el ? (el.id || el.className || el.tagName).toString().slice(0, 34) : null,
               bg: el ? getComputedStyle(el).backgroundColor : null };
    });
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\escolher-arquivo.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
