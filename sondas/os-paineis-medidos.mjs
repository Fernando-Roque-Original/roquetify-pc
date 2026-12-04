/**
 * language: JavaScript (ESM) — os paineis: quem fecha, quem fica por cima, quem rola
 * file: sondas/os-paineis-medidos.mjs
 *
 * ===========================================================================
 * O QUE O OPERADOR APONTOU, e o que se mede de cada um
 * ===========================================================================
 *
 *   «algumas abas estao sem botao de fechar, e algumas estao sobrepostas»
 *   «aba do equalizador esta sem botao de fechar e esta sendo tbm sobreposto
 *    ali pelo header»
 *   «barra de preferencias deixando o espaco em baixo rolar ali»
 *   «textos sem alinhamento com caixas e dentro de divs»
 *
 * ***Nada disto se corrige por leitura.*** *Cada um e' uma RELACAO entre duas
 * caixas — *e relacao mede-se com `getBoundingClientRect`, `z-index` e
 * `scrollHeight`.*
 *
 * O que esta sonda devolve, por painel:
 *   - existe? esta' visivel?
 *   - tem um botao de fechar *(`[aria-label*=echar]`, `.close`, `×`)*?
 *   - o rect e o `z-index`
 *   - e se ele se SOBREPOE ao header (`.topbar`, `header`)
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 200));
    }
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Descreve uma caixa: rect, z-index, e se bate no header.* */
const CAIXA = `
  (sel) => {
    const el = typeof sel === "string" ? document.querySelector(sel) : sel;
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const header = document.querySelector(".topbar, header, #topbar");
    const hr = header ? header.getBoundingClientRect() : null;
    const sobrepoeHeader = hr ? (r.top < hr.bottom && r.bottom > hr.top && r.left < hr.right && r.right > hr.left) : null;
    const fechar = el.querySelector('[aria-label*="echar" i], .close, .dialog-close, [data-fechar]');
    return {
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      zIndex: cs.zIndex, position: cs.position, overflowY: cs.overflowY,
      scrollH: el.scrollHeight, clientH: el.clientHeight,
      sobra: el.scrollHeight - el.clientHeight,
      temBotaoFechar: Boolean(fechar),
      botaoFechar: fechar ? (fechar.getAttribute("aria-label") || fechar.className || "?").slice(0, 40) : null,
      sobrepoeHeader,
    };
  }`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(96));
  console.log(' OS PAINEIS, MEDIDOS');
  console.log('='.repeat(96) + '\n');

  // ---- 0. a janela ----
  await ev(cdp, '0. a janela', `({ w: window.innerWidth, h: window.innerHeight })`);

  // ---- 1. o header ----
  await ev(cdp, '1. o header', `(${CAIXA})(".topbar, header, #topbar")`);

  // ---- 2. os dialogos ----
  console.log('\n  2. OS DIALOGOS (cada um a abrir)');
  for (const [id, botao] of [
    ['#source-dialog', '#source-settings'],
    ['#eq-panel', '#extension-actions button[title*="qualiz"], #eq-toggle, [data-eq]'],
  ]) {
    await ev(cdp, `abrir ${id}`, `(() => {
      document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
      const b = document.querySelector(${JSON.stringify(botao)});
      if (!b) return "*** sem botao para abrir ***";
      b.click();
      return "ok: " + (b.getAttribute("aria-label") || b.textContent || "").trim().slice(0, 30);
    })()`);
    await espera(1200);
    await ev(cdp, id, `(${CAIXA})(${JSON.stringify(id)})`);
  }

  // ---- 3. os paineis flutuantes (fila, balão) ----
  console.log('\n  3. OS PAINEIS FLUTUANTES');
  await ev(cdp, 'fechar tudo', `(() => { document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close()); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); return "ok"; })()`);
  await espera(600);
  for (const sel of ['#queue-panel', '#mais-ouvidos', '.balao-da-pasta']) {
    await ev(cdp, sel, `(${CAIXA})(${JSON.stringify(sel)})`);
  }

  // ---- 4. a barra de preferencias ----
  console.log('\n  4. A BARRA DE PREFERENCIAS');
  await ev(cdp, 'reabrir as Preferencias', `(() => { document.querySelector("#source-settings")?.click(); return "ok"; })()`);
  await espera(1200);
  await ev(cdp, 'o form/dialogo', `(${CAIXA})("#source-form")`);
  await ev(cdp, 'o <dialog>', `(${CAIXA})("#source-dialog")`);
  await ev(cdp, 'as seccoes e a sobra', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    const filhos = [...d.querySelectorAll("fieldset")].map((f) => ({
      legend: (f.querySelector("legend") || {}).textContent?.trim().slice(0, 24),
      h: Math.round(f.getBoundingClientRect().height),
    }));
    return { camposets: filhos, dialogScroll: d.scrollHeight, dialogClient: d.clientHeight, sobra: d.scrollHeight - d.clientHeight };
  })()`);

  // ---- 5. os textos desalinhados do Importar ----
  console.log('\n  5. O «IMPORTAR PLAYLIST»');
  await ev(cdp, 'fechar e abrir o importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(400);
    const b = [...document.querySelectorAll("button")].find((x) => /importar/i.test(x.textContent || ""));
    if (!b) return "*** sem botao Importar ***";
    b.click();
    await esperar(1200);
    return "ok";
  })()`);
  await espera(1200);
  await ev(cdp, 'as caixas do formulario', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo aberto";
    const alvos = [...d.querySelectorAll("p, label, input[type=file], .file-picker, button")].slice(0, 10);
    return alvos.map((el) => {
      const r = el.getBoundingClientRect();
      return { tag: el.tagName.toLowerCase(), cls: (el.className || "").slice(0, 22),
               x: Math.round(r.left), w: Math.round(r.width),
               texto: (el.textContent || el.value || "").trim().slice(0, 34) };
    });
  })()`);

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
