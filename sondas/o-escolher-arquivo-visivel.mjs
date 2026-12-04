/**
 * language: JavaScript (ESM) — o «Escolher arquivo» VISIVEL: rola ate' ele e mede
 * file: sondas/o-escolher-arquivo-visivel.mjs
 *
 * ===========================================================================
 * O ERRO DA SONDA ANTERIOR
 * ===========================================================================
 * *`elementFromPoint` devolveu **`null`** nos quatro pontos do `.file-picker`,*
 * *e eu quase li isso como um defeito.*
 *
 * ***O `y` era `1319`, e a janela tem `1032`.*** *O elemento estava **abaixo do
 * ecra** — *porque o tutorial «Configuracao inicial do aplicativo Spotify» estava
 * aberto e empurrava tudo para baixo.*
 *
 * ***`elementFromPoint` devolve `null` para coordenadas fora do viewport — *nao
 * para um elemento escondido.***
 *
 * O que esta sonda faz:
 *   1. rola o **dialogo** ate' o `.file-picker` ficar no centro
 *   2. mede outra vez: o rect do picker, dos tres filhos, e o que esta' no bordo
 *   3. tira um **print recortado** da zona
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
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
  console.log(' O «ESCOLHER ARQUIVO» — agora NO ECRA');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(500);
    // *pelo ID, e nao por texto: *havia varios botoes com «Importar»*
    const b = document.querySelector("#playlist-import-open");
    if (!b) return { erro: "sem #playlist-import-open" };
    b.click();
    for (let i = 0; i < 20; i++) {
      await esperar(300);
      const d = document.querySelector("#playlist-import-dialog");
      if (d && d.open) return { aberto: true, ms: i * 300 };
    }
    return { aberto: false };
  })()`);
  await espera(1200);

  // *1. FECHAR O TUTORIAL, que e' o que empurra tudo para baixo*
  await ev(cdp, 'fechar o tutorial', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const det = [...d.querySelectorAll("details[open]")];
    det.forEach((x) => (x.open = false));
    return { fechados: det.length };
  })()`);
  await espera(800);

  // *2. rolar o dialogo ate' o picker*
  await ev(cdp, 'rolar ate o picker', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const f = [...d.querySelectorAll(".file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem picker";
    f.scrollIntoView({ block: "center" });
    const r = f.getBoundingClientRect();
    return { y: Math.round(r.top), h: Math.round(r.height), noEcra: r.top > 0 && r.bottom < innerHeight };
  })()`);
  await espera(900);

  // *3. medir outra vez*
  const r = await ev(cdp, '1. o picker e os filhos', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const f = [...d.querySelectorAll(".file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    if (!f) return "sem picker";
    const rf = f.getBoundingClientRect();
    const cs = getComputedStyle(f);
    const y = Math.round(rf.top + rf.height / 2);
    const pontos = [Math.round(rf.left + 10), Math.round(rf.left + rf.width / 2), Math.round(rf.right - 10), Math.round(rf.right + 30)]
      .map((x) => ({ x, quem: (() => { const el = document.elementFromPoint(x, y); return el ? (el.id || String(el.className) || el.tagName).slice(0, 30) : null; })() }));
    return {
      picker: { x: Math.round(rf.left), y: Math.round(rf.top), w: Math.round(rf.width), right: Math.round(rf.right), h: Math.round(rf.height) },
      css: { display: cs.display, border: cs.border, borderRadius: cs.borderRadius, background: cs.backgroundColor, overflow: cs.overflow },
      filhos: [...f.children].map((el) => {
        const rr = el.getBoundingClientRect();
        return { tag: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : ""),
                 x: Math.round(rr.left), w: Math.round(rr.width), right: Math.round(rr.right),
                 excede: Math.round(rr.right) > Math.round(rf.right) + 1 };
      }),
      pontos,
    };
  })()`);
  void r;

  const zona = await ev(cdp, '2. a zona', `(() => {
    const d = document.querySelector("dialog[open]");
    const f = [...d.querySelectorAll(".file-picker")].find((el) => el.getBoundingClientRect().width > 0);
    const rf = f.getBoundingClientRect();
    return { x: Math.round(rf.left - 20), y: Math.round(rf.top - 20), w: Math.round(rf.width + 40), h: Math.round(rf.height + 40) };
  })()`);

  if (zona && typeof zona === 'object') {
    const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png', clip: { ...zona, scale: 2 } }).catch(() => null);
    if (shot?.data) {
      const caminho = process.env.TEMP + '\\escolher-arquivo-zona.png';
      fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
      console.log('  print: ' + caminho);
    }
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
