/**
 * language: JavaScript (ESM) — o «Escolher arquivo» sai da caixa. Porque?
 * file: sondas/o-escolher-arquivo-fora-da-caixa.mjs
 *
 * ===========================================================================
 * O OPERADOR, com print
 * ===========================================================================
 * ***«fora do centro da div ali do escolher o arquivo»*** e ***«MESMO ERRO NA ABA
 * PREFERENCIAS»***.
 *
 * *O que se ve^:*
 *
 *     + Escolher arquivo...  nenhum escolhido
 *     ^                                                           ^
 *     comeca em x≈18                       e o texto SAI da caixa em x≈545
 *
 * *E nas Preferências ha' uma **scrollbar horizontal** no fundo do dialogo.*
 *
 * ***As duas coisas sao a mesma familia:*** *um filho mais largo que o pai, num
 * contentor com `overflow`.*
 *
 * O que esta sonda faz, para cada um:
 *   1. o rect do pai e dos filhos, e **quem excede** o pai
 *   2. `display`, `padding`, `margin`, `width`, `box-sizing` computados
 *   3. o `scrollWidth` vs `clientWidth` de CADA contentor com `overflow`
 *      *— *inclusive os dialogos*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O «ESCOLHER ARQUIVO» FORA DA CAIXA');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir o Importar', `(async () => {
    const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));
    document.querySelectorAll("dialog[open]").forEach((d) => d.close && d.close());
    await esperar(400);
    const b = [...document.querySelectorAll("button")].find((x) => /importar/i.test(x.textContent || ""));
    if (!b) return "sem botao";
    b.click(); await esperar(1600);
    return "ok";
  })()`);
  await espera(1200);

  await ev(cdp, '1. o file-picker', `(() => {
    const f = document.querySelector(".file-picker");
    if (!f) return "sem .file-picker";
    const cs = getComputedStyle(f);
    const rf = f.getBoundingClientRect();
    const filhos = [...f.children].map((el) => {
      const r = el.getBoundingClientRect();
      const c = getComputedStyle(el);
      return { tag: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : ""),
               x: Math.round(r.left), w: Math.round(r.width), right: Math.round(r.right),
               excede: Math.round(r.right) > Math.round(rf.right) + 1,
               display: c.display, flex: c.flex, whiteSpace: c.whiteSpace, maxWidth: c.maxWidth };
    });
    return {
      picker: { x: Math.round(rf.left), w: Math.round(rf.width), right: Math.round(rf.right) },
      css: { display: cs.display, boxSizing: cs.boxSizing, padding: cs.padding, margin: cs.margin, width: cs.width, overflow: cs.overflow },
      filhos,
    };
  })()`);

  await ev(cdp, '2. o texto do picker', `(() => {
    const f = document.querySelector(".file-picker");
    if (!f) return "sem picker";
    const rf = f.getBoundingClientRect();
    const nos = [];
    const walk = (el) => {
      for (const n of el.childNodes) {
        if (n.nodeType === 3 && n.textContent.trim()) {
          const range = document.createRange(); range.selectNodeContents(n);
          const r = range.getBoundingClientRect();
          nos.push({ texto: n.textContent.trim().slice(0, 26), x: Math.round(r.left), right: Math.round(r.right), excede: Math.round(r.right) > Math.round(rf.right) + 1 });
        } else if (n.nodeType === 1) walk(n);
      }
    };
    walk(f);
    return { pickerRight: Math.round(rf.right), nos };
  })()`);

  // ---- 3. os contentores com overflow, e quem excede ----
  await ev(cdp, '3. contentores com overflow', `(() => {
    const d = document.querySelector("dialog[open]");
    if (!d) return "sem dialogo";
    const out = [];
    const todos = [d, ...d.querySelectorAll("*")];
    for (const el of todos) {
      const cs = getComputedStyle(el);
      if (cs.overflowX !== "auto" && cs.overflowX !== "scroll" && cs.overflowY !== "auto" && cs.overflowY !== "scroll") continue;
      if (el.scrollWidth > el.clientWidth + 1) {
        out.push({ quem: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
                   scrollW: el.scrollWidth, clientW: el.clientWidth, sobra: el.scrollWidth - el.clientWidth });
      }
    }
    return out.length ? out : "nenhum";
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
