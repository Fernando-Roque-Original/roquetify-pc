/**
 * language: JavaScript (ESM) — quem GANHA a altura do `#library-filter` e do `.track-index`
 * file: sondas/quem-ganha-a-altura-do-alvo.mjs
 *
 * ===========================================================================
 * O QUE A VARREDURA MOSTROU (20 de 20 OK, mas com alvos de toque pequenos)
 * ===========================================================================
 *     #library-filter ...... 295 x ***42***   ← *eu pus `min-height: 48px` e nao pegou*
 *     #library-sort ........ 225 x ***42***
 *     .track-index ......... ***28 x 28***     ← *eu pus `min-width/height: 48px` e nao pegou*
 *     .track-like .......... ***32 x 32***
 *     #library-list-view ... ***36 x 36***
 *     #library-grid-view ... ***36 x 36***
 *
 * ***As regras ESTAO no ficheiro e no CSSOM*** *(confirmado: o `.played-at` subiu a 2
 * regras, o `library-filter` a 5).* *Logo outra regra **ganha** — *e a pergunta e'
 * qual, e com que especificidade.*
 *
 * ---------------------------------------------------------------------------
 * A FERRAMENTA: `CSS.getMatchedStylesForNode`
 * ---------------------------------------------------------------------------
 * *E' a mesma que resolveu o rodape do Spotify e o `<legend>` das Preferencias:*
 * *em vez de varrer folhas 'a mao, o motor do Chrome diz **todas** as regras que
 * casam, com o valor de cada uma, a folha de origem e se foi **sobreposta**.*
 */

async function conectar() {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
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

async function ev(cdp, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000 });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception?.description || 'EXC').slice(0, 200));
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const PROPS = ['min-height', 'height', 'min-width', 'width', 'padding', 'flex'];

const ALVOS = [
  ['#library-filter', '#library-filter'],
  ['.track-index', '.track-index'],
  ['#library-list-view', '#library-list-view'],
];

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Page.enable');
  await cdp.enviar('DOM.enable');
  await cdp.enviar('CSS.enable');
  await cdp.enviar('Runtime.enable');
  await espera(600);

  // *ecra de telemovel, que e' onde as regras do @media valem*
  await cdp.enviar('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 1, mobile: true });
  await espera(900);

  // *ir para a Biblioteca, onde vive o filtro*
  await ev(cdp, `(location.hash = "#/library", "ok")`);
  await espera(3500);

  const doc = await cdp.enviar('DOM.getDocument', { depth: -1 });

  for (const [nome, seletor] of ALVOS) {
    console.log('='.repeat(90));
    console.log(`  ${nome}`);
    console.log('='.repeat(90));
    const no = await cdp.enviar('DOM.querySelector', { nodeId: doc.root.nodeId, selector: seletor }).catch(() => null);
    if (!no || !no.nodeId) { console.log('  *** nao encontrado ***\n'); continue; }

    const caixa = await cdp.enviar('DOM.getBoxModel', { nodeId: no.nodeId }).catch(() => null);
    if (caixa?.model) {
      const w = Math.round(caixa.model.width);
      const h = Math.round(caixa.model.height);
      console.log(`  rect: ${w} x ${h}\n`);
    }

    const est = await cdp.enviar('CSS.getMatchedStylesForNode', { nodeId: no.nodeId }).catch((e) => { console.log('  *** ' + e.message + ' ***'); return null; });
    if (!est) continue;

    let n = 0;
    for (const entrada of est.matchedCSSRules || []) {
      const regra = entrada.rule;
      if (!regra || !regra.style) continue;
      const props = (regra.style.cssProperties || []).filter((p) => PROPS.includes(p.name));
      if (!props.length) continue;
      n++;
      console.log(`  · ${String(regra.selectorList?.text || '?').slice(0, 70)}   [${regra.origin}]`);
      for (const p of props) {
        const marca = p.disabled ? ' DESACTIVADA' : p.implicit ? ' implicita' : '';
        console.log(`      ${p.name.padEnd(12)} = ${String(p.value).padEnd(22)}${marca}`);
      }
    }
    const inline = (est.inlineStyle?.cssProperties || []).filter((p) => PROPS.includes(p.name));
    if (inline.length) {
      console.log('  · INLINE');
      for (const p of inline) console.log(`      ${p.name} = ${p.value}`);
    }
    if (!n && !inline.length) console.log('  (nenhuma regra que casa declara estas propriedades)');
    console.log('');
  }

  await cdp.enviar('Emulation.clearDeviceMetricsOverride', {}).catch(() => {});
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
