/**
 * language: JavaScript (ESM) — o `bottom`, `margin` e `padding` que GANHAM no rodape
 * file: sondas/os-valores-que-ganham.mjs
 *
 * ===========================================================================
 * NOVE TENTATIVAS, E O NUMERO NAO MEXE
 * ===========================================================================
 * *O rodape «Abrir no player Spotify» fica em `y=556` · `fundo=639`*
 * ***em todas as vinte posicoes de scroll e depois de todas as minhas mudancas:***
 *
 *     margin-bottom: -24px ....... tirei -> 556
 *     padding-bottom: 99/16/0 .... mudou -> 556
 *     :last-of-type .............. casa -> 556
 *     position: static ........... resolveu o i=0, nao o 556
 *
 * ***Logo o `556` nao vem de nenhuma dessas.***
 *
 * ---------------------------------------------------------------------------
 * A FERRAMENTA QUE RESOLVE, e nao a minha leitura
 * ---------------------------------------------------------------------------
 * *`CSS.getMatchedStylesForNode` devolve, para cada propriedade, **todas** as
 * regras que casam — e marca se o valor foi aplicado ou sobreposto.*
 *
 * *Aqui procura-se por: `position`, `bottom`, `margin-bottom`, `padding-bottom`,
 * `height`, `max-height`, `top`* — *e imprime-se **todas** as regras que os
 * declaram, com o valor e a folha de origem.*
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

const PROPS = ['position', 'bottom', 'top', 'margin-bottom', 'margin-top', 'padding-bottom', 'height', 'max-height', 'align-self', 'flex'];

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('DOM.enable');
  await cdp.enviar('CSS.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(98));
  console.log(' OS VALORES QUE GANHAM NO RODAPE (CSS.getMatchedStylesForNode)');
  console.log('='.repeat(98) + '\n');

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

  // *marcar o rodape final*
  await ev(cdp, 'marcar', `(() => {
    const d = document.querySelector("#source-dialog");
    const acoes = [...d.querySelectorAll("form > .dialog-actions")];
    const ra = acoes[acoes.length - 1];
    ra.setAttribute("data-diag", "rodape");
    const cs = getComputedStyle(ra);
    const rod = ra.getBoundingClientRect();
    const dd = d.getBoundingClientRect();
    return {
      y: Math.round(rod.top), fundo: Math.round(rod.bottom),
      dialogoY: Math.round(dd.top), dialogoFundo: Math.round(dd.bottom),
      COMPUTADO: {
        position: cs.position, bottom: cs.bottom, top: cs.top,
        marginBottom: cs.marginBottom, paddingBottom: cs.paddingBottom,
        height: cs.height, maxHeight: cs.maxHeight, alignSelf: cs.alignSelf, flex: cs.flex,
      },
    };
  })()`).then((v) => {
    if (!v) return;
    console.log(`  o rodape: y=${v.y} fundo=${v.fundo}  ·  o dialogo: y=${v.dialogoY} fundo=${v.dialogoFundo}`);
    console.log('  computado: ' + JSON.stringify(v.COMPUTADO, null, 0) + '\n');
  });

  const doc = await cdp.enviar('DOM.getDocument', { depth: -1 }).catch(() => null);
  if (!doc) { console.log('  *** DOM.getDocument falhou ***'); return; }
  const no = await cdp.enviar('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-diag="rodape"]' }).catch(() => null);
  if (!no || !no.nodeId) { console.log('  *** nó não encontrado ***'); return; }

  const estilos = await cdp.enviar('CSS.getMatchedStylesForNode', { nodeId: no.nodeId }).catch((e) => { console.log('  *** ' + e.message + ' ***'); return null; });
  if (!estilos) return;

  console.log('  ── TODAS as regras que casam, e o que declaram de relevante ──\n');
  let n = 0;
  for (const entrada of estilos.matchedCSSRules || []) {
    const regra = entrada.rule;
    if (!regra || !regra.style) continue;
    const props = (regra.style.cssProperties || []).filter((p) => PROPS.includes(p.name));
    if (!props.length) continue;
    n++;
    console.log(`  · ${String(regra.selectorList?.text || '?').slice(0, 84)}`);
    for (const p of props) {
      const flags = [p.disabled ? 'DESACTIVADA' : '', p.implicit ? 'implicita' : '', p.text ? '(texto)' : ''].filter(Boolean).join(' ');
      console.log(`      ${p.name.padEnd(16)} = ${String(p.value).padEnd(16)} ${flags}`);
    }
    console.log('');
  }
  if (!n) console.log('  (nenhuma regra que casa declara estas propriedades)');

  const inline = (estilos.inlineStyle?.cssProperties || []).filter((p) => PROPS.includes(p.name));
  if (inline.length) {
    console.log('  ── INLINE ──');
    for (const p of inline) console.log(`      ${p.name} = ${p.value}`);
  }

  await ev(cdp, 'limpar', `(() => { document.querySelectorAll("[data-diag]").forEach((el) => el.removeAttribute("data-diag")); return "ok"; })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
