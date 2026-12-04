/**
 * language: JavaScript (ESM) — os 976 px do fieldset que NAO sao a galeria
 * file: sondas/os-976-px-do-fieldset.mjs
 *
 * ===========================================================================
 * A CONTA QUE NAO FECHAVA
 * ===========================================================================
 * *MEDIDO:*
 *
 *     a galeria `.tema-galeria` ..... 621 x *** 650 ***
 *     o `fieldset.appearance` ...... 655 x *** 1.624 ***   <- 976 px a mais
 *
 * ***Logo ha' 976 px dentro do fieldset que nao sao a galeria.***
 *
 * *E o `fieldset` e' `display: grid` com `repeat(3, minmax(0,1fr))` — *logo os
 * filhos sao **celulas** dessa grade.*

 * O que esta sonda devolve:
 *   - cada filho DIRECTO do fieldset: tag, rect, coluna, altura
 *   - quem ocupa mais altura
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
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' OS 976 px DO FIELDSET');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'abrir as Preferencias', `(() => { document.querySelector("#source-settings")?.click(); return "ok"; })()`);
  await espera(2500);

  await ev(cdp, '1. os filhos DIRECTOS', `(() => {
    const f = document.querySelector("fieldset.appearance-controls");
    if (!f) return "sem fieldset";
    const rf = f.getBoundingClientRect();
    return {
      fieldset: { w: Math.round(rf.width), h: Math.round(rf.height) },
      filhos: [...f.children].map((el) => {
        const r = el.getBoundingClientRect();
        return {
          tag: el.tagName.toLowerCase() + (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : ""),
          y: Math.round(r.top - rf.top), w: Math.round(r.width), h: Math.round(r.height),
          texto: (el.textContent || "").trim().slice(0, 40),
        };
      }),
    };
  })()`);

  await ev(cdp, '2. o interior da galeria', `(() => {
    const g = document.querySelector(".tema-galeria");
    if (!g) return "sem galeria";
    const rg = g.getBoundingClientRect();
    return {
      galeria: { h: Math.round(rg.height) },
      filhos: [...g.children].map((el) => {
        const r = el.getBoundingClientRect();
        return { tag: el.tagName.toLowerCase() + (el.className ? "." + el.className.split(" ")[0] : ""), w: Math.round(r.width), h: Math.round(r.height) };
      }),
      netos: (() => {
        const li = g.querySelector(".tema-grade li");
        return li ? [...li.children].map((el) => {
          const r = el.getBoundingClientRect();
          return { tag: el.tagName.toLowerCase() + (el.className ? "." + String(el.className).split(" ")[0] : ""), w: Math.round(r.width), h: Math.round(r.height), texto: (el.textContent || "").trim().slice(0, 22) };
        }) : null;
      })(),
    };
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
