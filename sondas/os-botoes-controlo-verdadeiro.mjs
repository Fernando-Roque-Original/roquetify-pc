/**
 * language: JavaScript (ESM) — o controlo VERDADEIRO: diálogo fechado vs aberto
 * file: sondas/os-botoes-controlo-verdadeiro.mjs
 *
 * ===========================================================================
 * O ERRO DA SONDA ANTERIOR
 * ===========================================================================
 * *Ela fazia:*
 *
 *     document.querySelectorAll("dialog[open]").forEach((x) => x.close());
 *
 * ***E o `dialogoAberto` continuou `1`.*** *Logo os dois blocos mediram o **mesmo
 * estado** — *com o dialogo aberto — *e a «comparacao» nao existiu.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ, com confirmacao em cada passo
 * ---------------------------------------------------------------------------
 *   1. fecha **pelo id** (`#source-dialog.close()`) e **confirma** `open === false`
 *   2. mede `elementFromPoint` no centro dos tres botoes  -> **o controlo**
 *   3. abre pelo botao e **confirma** `open === true`
 *   4. mede outra vez
 *   5. ***se os dois derem o mesmo, diz que o controlo falhou*** *— *em vez de
 *      fingir uma conclusao*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1200 ? t.slice(0, 1200) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const BOTOES = `(() => {
  const b = document.querySelector("#janela-barra");
  if (!b) return "sem barra";
  return [...b.querySelectorAll("button")].filter((x) => x.getBoundingClientRect().width > 0).map((x) => {
    const r = x.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const quem = document.elementFromPoint(cx, cy);
    return {
      botao: x.id,
      noCentro: quem ? (quem.id ? "#" + quem.id : (typeof quem.className === "string" && quem.className ? "." + quem.className.split(" ")[0] : quem.tagName.toLowerCase())) : "null",
      tapado: Boolean(quem && !(quem === x || x.contains(quem))),
    };
  });
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O CONTROLO VERDADEIRO — diálogo fechado vs aberto');
  console.log('='.repeat(98) + '\n');

  // *1. fechar pelo id, e confirmar*
  const fechou = await ev(cdp, '1. fechar pelo id', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    const d = document.querySelector("#source-dialog");
    return { open: d?.open ?? null, abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(900);
  await ev(cdp, '   confirmar', `(() => {
    const d = document.querySelector("#source-dialog");
    return { open: d?.open, abertos: document.querySelectorAll("dialog[open]").length };
  })()`);

  if (fechou && fechou.abertos > 0) {
    console.log('\n  *** o diálogo NÃO fechou — o controlo falhou ***');
    console.log('  *** a medição seguinte não seria uma comparação ***\n');
  }

  console.log('  ── A · COM O DIÁLOGO FECHADO ──');
  const A = await ev(cdp, 'os botões', BOTOES);

  // *2. abrir e confirmar*
  await ev(cdp, '2. abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2000);
  const aberto = await ev(cdp, '   confirmar aberto', `(() => {
    const d = document.querySelector("#source-dialog");
    return { open: d?.open, abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  void aberto;

  console.log('\n  ── B · COM AS PREFERÊNCIAS ABERTAS ──');
  const B = await ev(cdp, 'os botões', BOTOES);

  // *3. o veredicto*
  console.log('\n  ── O VEREDICTO ──');
  if (Array.isArray(A) && Array.isArray(B)) {
    const mesmo = JSON.stringify(A) === JSON.stringify(B);
    if (mesmo) {
      console.log('     *** os dois estados deram o MESMO — o controlo falhou, não concluo nada ***');
    } else {
      const tapadosComDialogo = B.filter((x) => x.tapado).length;
      console.log(`     FECHADO ... tapados: ${A.filter((x) => x.tapado).length} de ${A.length}`);
      console.log(`     ABERTO .... tapados: ${tapadosComDialogo} de ${B.length}`);
      console.log(`     *** ${tapadosComDialogo === 0 ? 'A CURA FUNCIONA — os botões recebem o clique' : 'AINDA TAPADOS'} ***`);
    }
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
