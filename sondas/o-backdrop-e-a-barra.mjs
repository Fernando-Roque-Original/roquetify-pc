/**
 * language: JavaScript (ESM) — o `::backdrop` do dialogo cobre a barra da janela?
 * file: sondas/o-backdrop-e-a-barra.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' PROVADO
 * ===========================================================================
 * ***MEDIDO (`quem-apanha-o-maximizar.mjs`):***
 *
 *     com o dialogo FECHADO ... janela-minimizar «path» · maximizar «svg» · fechar «path»
 *     com as Preferencias ABERTAS ... os tres devolvem ***#source-dialog***   (tapado: true)
 *
 * *E a causa:* *`#source-dialog` com `:modal = true` e' **top layer** — *acima de
 * qualquer `z-index`, inclusive do `200` da `#janela-barra`.*
 *
 * ---------------------------------------------------------------------------
 * O QUE FALTA SABER: o `::backdrop` tambem tapa?
 * ---------------------------------------------------------------------------
 * *O `<dialog>` tem um `::backdrop` que cobre o **viewport inteiro**.* *Se ele
 * tambem cobrir a faixa de 34 px da barra, entao baixar o `dialog` **nao basta** —
 * *o backdrop continua a apanhar o clique.*
 *
 * O que esta sonda faz, **sem mexer em nada:**
 *   1. le^ o `::backdrop` computado do `#source-dialog` (`inset`, `top`, `position`)
 *   2. e testa, **em tres pontos** da barra (y=8, y=16, y=30), o que esta' no topo
 *      com o dialogo aberto — *o botao, o dialogo, ou `null` (o backdrop, que nao
 *      e' elemento)*
 *
 * *Se os tres pontos devolverem `null`, o `::backdrop` esta' a apanhar — *e a
 * cura tem de passar por **baixar o backdrop** ou por **nao usar `:modal`**.*
 */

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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1300 ? t.slice(0, 1300) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O `::backdrop` E A BARRA DA JANELA');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2000);

  await ev(cdp, '1. o ::backdrop', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    const bd = getComputedStyle(d, "::backdrop");
    return {
      position: bd.position, inset: bd.inset, top: bd.top, left: bd.left,
      width: bd.width, height: bd.height, background: bd.backgroundColor,
      display: bd.display, zIndex: bd.zIndex,
    };
  })()`);

  await ev(cdp, '2. o que há na faixa da barra', `(() => {
    const barra = document.querySelector("#janela-barra");
    const rb = barra ? barra.getBoundingClientRect() : null;
    const xs = [20, Math.round(innerWidth - 120), Math.round(innerWidth - 30)];
    const ys = [4, 8, 16, 30];
    const out = [];
    for (const y of ys) {
      const linha = { y, pontos: [] };
      for (const x of xs) {
        const el = document.elementFromPoint(x, y);
        linha.pontos.push({
          x,
          quem: el ? (el.id ? "#" + el.id : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase())) : "*** null (BACKDROP) ***",
        });
      }
      out.push(linha);
    }
    return { barra: rb ? { y: Math.round(rb.top), h: Math.round(rb.height) } : null, xs, linhas: out };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
