/**
 * language: JavaScript (ESM) — o fundo da barra: o token `--base` é opaco?
 * file: sondas/o-token-base-da-barra.mjs
 *
 * ===========================================================================
 * A PERGUNTA CERTA, depois de tres tentativas erradas
 * ===========================================================================
 * *O `flex-wrap: wrap` resolveu a scrollbar (`scrollWidth === clientWidth`,
 * `overflowX: visible`).* ***Mas o print mostra a barra a atravessar o hero —
 * sem fundo.***
 *
 * *Todas as minhas tentativas assumiram que o problema era **largura** ou
 * **overflow**.* ***E se for o TOKEN?***
 *
 * *Se `--base`, neste tema, for uma cor **translucida** (ou um gradiente, ou
 * `transparent`), nenhuma correccao de layout resolve.*
 *
 * O que esta sonda mede:
 *   1. o `background-color`, `background-image` e `opacity` computados do
 *      `#category-nav`
 *   2. o valor CRU da variavel `--base` no elemento e no `:root`
 *   3. e a cor efectiva de um pixel — *com `elementFromPoint` atras da barra*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 520 ? t.slice(0, 520) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(92));
  console.log(' O FUNDO DA BARRA: layout, overflow, ou TOKEN?');
  console.log('='.repeat(92) + '\n');

  await ev(cdp, 'ir para a busca', 'location.hash = "#/search/iapo o proprio"; "ok"');
  await espera(3200);
  await ev(cdp, 'rolar 500', `(() => { const w = document.querySelector(".workspace") || document.scrollingElement; w.scrollTop = 500; return w.scrollTop; })()`);
  await espera(900);

  await ev(cdp, '1. o fundo da barra', `(() => {
    const n = document.getElementById("category-nav");
    if (!n) return "sem barra";
    const cs = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    return {
      rect: { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) },
      background_color: cs.backgroundColor,
      background_image: cs.backgroundImage,
      opacity: cs.opacity,
      z: cs.zIndex,
      overflowX: cs.overflowX,
      base_cru: cs.getPropertyValue("--base").trim(),
    };
  })()`);

  await ev(cdp, '2. o --base no :root', `(() => {
    const cs = getComputedStyle(document.documentElement);
    return { base: cs.getPropertyValue("--base").trim(), raised: cs.getPropertyValue("--raised").trim(), overlay: cs.getPropertyValue("--overlay").trim() };
  })()`);

  await ev(cdp, '3. quem o tema define', `(() => {
    // *o tema aplica variaveis no <html> ou no <body>?*
    const alvos = [document.documentElement, document.body];
    return alvos.map((el) => ({ quem: el.tagName.toLowerCase() + (el.className ? "." + el.className.split(" ")[0] : ""),
                                base: getComputedStyle(el).getPropertyValue("--base").trim() }));
  })()`);

  await ev(cdp, '4. e as cores do tema', `(() => {
    const nomes = ["--base", "--raised", "--soft", "--highlight", "--veu", "--veu-suave"];
    const cs = getComputedStyle(document.body);
    const out = {};
    for (const n of nomes) out[n] = cs.getPropertyValue(n).trim();
    return out;
  })()`);

  console.log('\n' + '='.repeat(92));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
