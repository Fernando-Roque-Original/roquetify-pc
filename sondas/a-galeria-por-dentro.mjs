/**
 * language: JavaScript (ESM) — a galeria de temas: quantas colunas, e porque
 * file: sondas/a-galeria-por-dentro.mjs
 *
 * ===========================================================================
 * O QUE ACONTECEU
 * ===========================================================================
 * *Mudei `.tema-grade` de `minmax(190px)` para `minmax(150px)` — *e a
 * «Aparência» **continuou com 1.624 px**.*
 *
 * ***Quando o numero nao mexe, a regra que eu mudei nao era a que estava a
 * vencer.*** *Por isso esta sonda le^ o **computado**, dentro do dialogo aberto:*
 *
 *   - o `grid-template-columns` computado da grade (as larguras a serio)
 *   - quantos `<li>` tem a galeria, e a largura/altura de CADA um
 *   - o `display` e o `gap`
 *   - e **quantas colunas** isso da' (contar as faixas)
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 700 ? t.slice(0, 700) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' A GALERIA POR DENTRO');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'abrir as Preferencias', `(() => { document.querySelector("#source-settings")?.click(); return "ok"; })()`);
  for (let i = 0; i < 10; i++) {
    await espera(500);
    const aberto = await ev(cdp, '  ...', `(() => { const d = document.querySelector("#source-dialog"); return d ? d.open : false; })()`);
    if (aberto) break;
  }

  await ev(cdp, '1. a grade', `(() => {
    const g = document.querySelector(".tema-grade");
    if (!g) return "sem .tema-grade";
    const cs = getComputedStyle(g);
    const r = g.getBoundingClientRect();
    const filhos = [...g.children];
    return {
      cols: cs.gridTemplateColumns,
      gap: cs.gap,
      display: cs.display,
      rect: { w: Math.round(r.width), h: Math.round(r.height) },
      quantos: filhos.length,
      primeiro: filhos[0] ? (() => {
        const f = filhos[0].getBoundingClientRect();
        return { w: Math.round(f.width), h: Math.round(f.height), tag: filhos[0].tagName, cls: filhos[0].className.slice(0, 30) };
      })() : null,
    };
  })()`);

  await ev(cdp, '2. os pais', `(() => {
    const g = document.querySelector(".tema-grade");
    if (!g) return "sem grade";
    const out = [];
    let n = g.parentElement;
    for (let i = 0; i < 6 && n; i++) {
      const cs = getComputedStyle(n);
      const r = n.getBoundingClientRect();
      out.push({
        tag: n.tagName.toLowerCase() + (typeof n.className === "string" && n.className ? "." + n.className.split(" ")[0] : ""),
        w: Math.round(r.width), h: Math.round(r.height),
        display: cs.display, cols: cs.gridTemplateColumns === "none" ? null : cs.gridTemplateColumns,
        padding: cs.padding,
      });
      n = n.parentElement;
    }
    return out;
  })()`);

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
