/**
 * language: JavaScript (ESM) — o CICLO completo: blur fecha, focus reabre
 * file: sondas/o-ciclo-blur-focus.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' PROVADO
 * ===========================================================================
 * ***`sondas/o-handler-chegou-ao-browser.mjs`: ***
 *
 *     o fonte carregado ..... `temAFuncao: ***true***` · `temOAdd: ***true***`
 *     antes do `blur` ....... `abertos: 1` · `source-dialog`
 *     ***depois do `blur` .... `abertos: ***0***` · `qual: ***null***`***
 *
 * ***Logo o handler existe E fecha o dialogo.*** *(A sonda anterior dizia «FALHOU»
 * porque media com o espiao em captura e lia antes do handler correr.)*
 *
 * ---------------------------------------------------------------------------
 * O QUE FALTA: o ciclo completo, com a BARRA medida em cada passo
 * ---------------------------------------------------------------------------
 *   1. abre as Preferencias          -> pilha no maximizar deve ser `["html"]`
 *   2. dispara `blur`                -> dialogo fecha · pilha volta a `svg/botao`
 *   3. dispara `focus`               -> dialogo REABRE
 *   4. E o mais importante: ***depois de reabrir, a barra tem de continuar livre***
 *      *— *porque o `focus` volta a por o modal. *Se a barra ficar tapada outra
 *      vez, o ciclo nao serve.*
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
  console.log(`  ${etiqueta.padEnd(24)} ${JSON.stringify(v)}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const ESTADO = `(() => {
  const nome = (el) => el.id ? "#" + el.id
    : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
  const mx = document.querySelector("#janela-maximizar");
  const r = mx.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2);
  const cy = Math.round(r.top + r.height / 2);
  const p = document.elementsFromPoint(cx, cy);
  return {
    dialogo: document.querySelector("dialog[open]")?.id ?? "*** nenhum ***",
    pilha: p.map((el, i) => i + ". " + nome(el)),
    barraLivre: p[0] === mx || Boolean(p[0] && mx.contains(p[0])),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O CICLO COMPLETO — blur fecha · focus reabre · e a barra?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return { abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(800);
  console.log('  ── A · sem diálogo (o bom) ──');
  const A = await ev(cdp, 'estado', ESTADO);

  await ev(cdp, '1. abrir', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);
  console.log('\n  ── B · com o diálogo ABERTO ──');
  const B = await ev(cdp, 'estado', ESTADO);

  await ev(cdp, '2. blur', `(async () => {
    window.dispatchEvent(new Event("blur"));
    await new Promise((ok) => setTimeout(ok, 500));
    return { abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(700);
  console.log('\n  ── C · depois do blur (o diálogo deve estar FECHADO) ──');
  const C = await ev(cdp, 'estado', ESTADO);

  await ev(cdp, '3. focus', `(async () => {
    window.dispatchEvent(new Event("focus"));
    await new Promise((ok) => setTimeout(ok, 600));
    return { abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(700);
  console.log('\n  ── D · depois do focus (deve REABRIR) ──');
  const D = await ev(cdp, 'estado', ESTADO);

  console.log('\n  ── O VEREDICTO ──');
  console.log(`     A sem dialogo ....... barraLivre: ${A?.barraLivre}`);
  console.log(`     B com dialogo ....... barraLivre: ${B?.barraLivre}   ${B?.barraLivre ? '' : '*** o defeito ***'}`);
  console.log(`     C depois do blur .... barraLivre: ${C?.barraLivre}   dialogo: ${C?.dialogo}   ${C?.barraLivre ? '*** LIVRE ***' : '*** FALHOU ***'}`);
  console.log(`     D depois do focus ... barraLivre: ${D?.barraLivre}   dialogo: ${D?.dialogo}   ${D?.barraLivre ? '*** continua LIVRE ***' : '*** a barra volta a ficar tapada ***'}`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
