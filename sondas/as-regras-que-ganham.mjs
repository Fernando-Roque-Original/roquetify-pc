/**
 * language: JavaScript (ESM) — `CSS.getMatchedStylesForNode`: a AUTORIDADE
 * file: sondas/as-regras-que-ganham.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA E' DIFERENTE DE TODAS AS OUTRAS
 * ===========================================================================
 * *Ja' tentei tres caminhos para descobrir quem poe `position: sticky` no rodape
 * do meio:*
 *
 *   1. ler o CSS a mao ................ achou candidatas, mas nao o vencedor
 *   2. `el.matches(selector)` em todas as regras ... devolveu `[]` *(varredura
 *      que nao desce aos `@media` como deve)*
 *   3. contar regras ................. 917 vs 1022 -> *numero enganador:
 *      `cssRules.length` so conta o TOPO, nao o dentro dos `@media`*
 *
 * ***O caminho certo e' o do proprio DevTools: `CSS.getMatchedStylesForNode`.***
 * *Ele devolve, por ordem de cascata, **as regras que casam** com o no', com
 * ficheiro, linha e **o valor que ganhou** marcado.*
 *
 * *Nao ha' adivinhacao: e' o motor do Chrome a dizer quem ganha.*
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
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('DOM.enable');
  await cdp.enviar('CSS.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' AS REGRAS QUE REALMENTE GANHAM (CSS.getMatchedStylesForNode)');
  console.log('='.repeat(96) + '\n');

  // *abrir as Preferencias*
  await ev(cdp, 'abrir as Preferências', `(async () => {
    const b = document.querySelector("#source-settings");
    if (b) b.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true };
    }
    return { aberto: false };
  })()`);
  await espera(1500);

  // *marcar os dois rodapes com um id temporario para os encontrar no DOM*
  await ev(cdp, 'marcar os rodapes', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    acoes.forEach((el, i) => el.setAttribute("data-diag", "rod" + i));
    return acoes.map((el, i) => ({ i, texto: (el.textContent || "").trim().slice(0, 22), position: getComputedStyle(el).position }));
  })()`).then((v) => {
    if (v) for (const x of v) console.log(`  marcado: rod${x.i}  «${x.texto}»  position=${x.position}`);
  });

  for (const qual of ['rod0', 'rod1']) {
    console.log(`\n  ══════════ ${qual} ══════════`);

    const doc = await cdp.enviar('DOM.getDocument', { depth: -1 }).catch(() => null);
    if (!doc) { console.log('    *** DOM.getDocument falhou ***'); continue; }
    const raiz = doc.root.nodeId;

    const alvoNo = await cdp.enviar('DOM.querySelector', { nodeId: raiz, selector: `[data-diag="${qual}"]` }).catch(() => null);
    if (!alvoNo || !alvoNo.nodeId) { console.log('    *** no\' nao encontrado ***'); continue; }

    const estilos = await cdp.enviar('CSS.getMatchedStylesForNode', { nodeId: alvoNo.nodeId }).catch((e) => { console.log('    *** ' + e.message + ' ***'); return null; });
    if (!estilos) continue;

    // *procurar a declaracao de `position` em cada regra que casa*
    let achou = 0;
    for (const entrada of estilos.matchedCSSRules || []) {
      const regra = entrada.rule;
      if (!regra || !regra.style) continue;
      const pos = (regra.style.cssProperties || []).find((p) => p.name === 'position');
      if (!pos) continue;
      achou++;
      const origem = regra.styleSheetId || (regra.origin ? regra.origin : '?');
      console.log(`    · ${String(regra.selectorList?.text || '?').slice(0, 78)}`);
      console.log(`        position = ${pos.value}   ${pos.disabled ? '(desactivada)' : ''}   ${pos.implicit ? '(implicita)' : ''}`);
      console.log(`        origem: ${regra.origin}  ·  folha: ${origem}`);
    }
    if (!achou) console.log('    (nenhuma regra que casa declara `position`)');

    // *e as regras herdadas/inline*
    const inline = (estilos.inlineStyle?.cssProperties || []).find((p) => p.name === 'position');
    if (inline) console.log(`    · INLINE: position = ${inline.value}`);

    console.log(`    ▸ computed: ${await ev(cdp, '', `getComputedStyle(document.querySelector('[data-diag="${qual}"]')).position`)}`);
  }

  // *limpar a marca*
  await ev(cdp, 'limpar', `(() => { document.querySelectorAll("[data-diag]").forEach((el) => el.removeAttribute("data-diag")); return "ok"; })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
