/**
 * language: JavaScript (ESM) — quem poe `display: flex` no `.appearance-custom-group`
 * file: sondas/quem-poe-flex-no-grupo-da-cor.mjs
 *
 * ===========================================================================
 * A CONTRADICAO
 * ===========================================================================
 * *No CSS (`styles.css:10443`):*
 *
 *     .appearance-custom-group { ***display: grid***; gap: 10px; }
 *
 * *E o `getComputedStyle` devolve:*
 *
 *     display: ***flex***   ·   gap: ***8px 12px***
 *
 * ***Logo outra regra ganha** — *e como o `gap` tambem esta' diferente, ela
 * declara as duas propriedades.*
 *
 * *O efeito medido:* *o rotulo, o seletor e o `status` ficam **numa linha**, e o
 * seletor e' empurrado para `x=801` em vez de `x=642`* — *e' a «linha errada»
 * que o operador descreve.*
 *
 * ---------------------------------------------------------------------------
 * A FERRAMENTA: `CSS.getMatchedStylesForNode`
 * ---------------------------------------------------------------------------
 * *E' a mesma que resolveu o rodape do Spotify:* *em vez de eu varrer folhas 'a
 * mao (e errar), o motor do Chrome diz **todas** as regras que casam, com o
 * valor de cada uma e a folha de origem.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const PROPS = ['display', 'gap', 'grid-template-columns', 'align-items', 'justify-content', 'flex-wrap'];

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('DOM.enable');
  await cdp.enviar('CSS.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' QUEM POE `display: flex` NO GRUPO DA COR');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);

  await ev(cdp, 'marcar o grupo', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (!g) return "sem grupo";
    g.hidden = false;
    g.setAttribute("data-diag", "grupo-cor");
    const cs = getComputedStyle(g);
    return { display: cs.display, gap: cs.gap, cols: cs.gridTemplateColumns };
  })()`).then((v) => { if (v) console.log('  computado: ' + JSON.stringify(v) + '\n'); });

  const doc = await cdp.enviar('DOM.getDocument', { depth: -1 }).catch(() => null);
  if (!doc) { console.log('  *** DOM.getDocument falhou ***'); return; }
  const no = await cdp.enviar('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '[data-diag="grupo-cor"]' }).catch(() => null);
  if (!no || !no.nodeId) { console.log('  *** nó não encontrado ***'); return; }

  const estilos = await cdp.enviar('CSS.getMatchedStylesForNode', { nodeId: no.nodeId }).catch((e) => { console.log('  *** ' + e.message + ' ***'); return null; });
  if (!estilos) return;

  console.log('  ── as regras que casam, e o que declaram ──\n');
  let n = 0;
  for (const entrada of estilos.matchedCSSRules || []) {
    const regra = entrada.rule;
    if (!regra || !regra.style) continue;
    const props = (regra.style.cssProperties || []).filter((p) => PROPS.includes(p.name));
    if (!props.length) continue;
    n++;
    console.log(`  · ${String(regra.selectorList?.text || '?').slice(0, 80)}   [${regra.origin}]`);
    for (const p of props) {
      console.log(`      ${p.name.padEnd(22)} = ${String(p.value).padEnd(24)} ${p.disabled ? 'DESACTIVADA' : ''}${p.implicit ? 'implicita' : ''}`);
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
