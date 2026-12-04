/**
 * language: JavaScript (ESM) — a BARRA escura atrás de «Cor personalizada»
 * file: sondas/a-barra-atras-do-rotulo.mjs
 *
 * ===========================================================================
 * O OPERADOR DISSE A CAUSA
 * ===========================================================================
 * ***«é porque quando o destaque esta em personalizado ele expande para mostrar
 * as bolinhas, e ai acaba conflitando as divs».***
 *
 * *E o print mostra:*
 *
 *     «Cor personalizada»  ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓  <- ***uma BARRA escura atras do texto***
 *     ●●●●●●●●●●●● [■] #FF8FC7
 *                                  ^ ***e a linha continua 'a direita, FORA da caixa***
 *
 * ---------------------------------------------------------------------------
 * PORQUE AS TRES SONDAS ANTERIORES FALHARAM
 * ---------------------------------------------------------------------------
 * *Elas olharam para **bordas** e **rects**, a `1920` de largura.*
 *
 * ***A janela do operador tem ~812 px*** *— *e a 812 px o `grid` de 3 colunas do
 * `.appearance-controls` tem um `@media` que o muda.*
 *
 * ***E faltava olhar para o `background`:*** *a barra escura e' alguem a **pintar**
 * uma faixa — *nao uma borda.*
 *
 * O que esta sonda faz, **na largura do operador:**
 *   1. `Emulation.setDeviceMetricsOverride` a **812 px**
 *   2. abre as Preferências e poe o destaque em «Personalizado»
 *   3. le^ o `background` de **cada** elemento da cadeia (grupo, seletor, rotulo, status)
 *   4. mede os rects e ve^ **quem sai da caixa**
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1500 ? t.slice(0, 1500) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A BARRA ESCURA — medida a 812 px (a largura do operador)');
  console.log('='.repeat(98) + '\n');

  // *1. a largura dele*
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 812, height: 1075, deviceScaleFactor: 1, mobile: false });
  await espera(1200);

  await ev(cdp, '1. abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2000);

  // *2. escolher «Personalizado» no <select>*
  await ev(cdp, '2. pôr o destaque em Personalizado', `(() => {
    const sel = document.querySelector("#appearance-accent") || document.querySelector('select[id*="accent"]');
    if (!sel) return { erro: "sem select de destaque", selects: [...document.querySelectorAll("select")].map((s) => s.id) };
    const antes = sel.value;
    sel.value = "custom";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return { antes, agora: sel.value };
  })()`);
  await espera(1500);

  // *3. o background de cada um*
  await ev(cdp, '3. a cadeia e os fundos', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (!g) return "sem grupo";
    const alvos = [
      [".appearance-controls", document.querySelector(".appearance-controls")],
      ["#appearance-custom-group", g],
      ["label[for=accent]", g.querySelector("label")],
      [".cor-seletor", g.querySelector(".cor-seletor")],
      [".cor-amostras", g.querySelector(".cor-amostras")],
      ["#appearance-custom-accent", g.querySelector("#appearance-custom-accent")],
      ["#appearance-custom-status", g.querySelector("#appearance-custom-status")],
      ["#source-dialog", document.querySelector("#source-dialog")],
    ];
    const rc = document.querySelector(".appearance-controls").getBoundingClientRect();
    return alvos.filter(([, el]) => el).map(([nome, el]) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        quem: nome,
        rect: { x: Math.round(r.left), right: Math.round(r.right), y: Math.round(r.top), h: Math.round(r.height) },
        bg: cs.backgroundColor,
        display: cs.display,
        gridColumn: cs.gridColumn,
        saiDaCaixa: Math.round(r.right - rc.right),
      };
    });
  })()`);

  // *4. e o estado do grupo*
  await ev(cdp, '4. o grupo está visível?', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    const cs = getComputedStyle(g);
    return { hidden: g.hidden, display: cs.display, gap: cs.gap, cols: cs.gridTemplateColumns, visible: g.getBoundingClientRect().width > 0 };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\barra-812.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
