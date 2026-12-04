/**
 * language: JavaScript (ESM) — o modal fecha ao `blur`, e a barra volta a responder
 * file: sondas/o-modal-fecha-ao-blur.mjs
 *
 * ===========================================================================
 * O QUE ESTA' MEDIDO E PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * ***A pilha no centro do botao maximizar, em `(1851, 17)`:***
 *
 *     A · dialogo FECHADO ... `svg` · `#janela-maximizar` · `.janela-botoes`
 *                             · `#janela-barra` · `.is-desktop` · `html`   (6)
 *     B · dialogo ABERTO .... ***`html`***                                 (1)
 *
 * ***A barra inteira sai do hit-test com o modal aberto.*** *E nada a cobre:
 * o `<dialog>` esta' a `y=50`, o `::backdrop` tem `pointer-events: none` e
 * `inset: 34px`, e o `inert` e' `false`.*
 *
 * ---------------------------------------------------------------------------
 * A CURA QUE ESTA SONDA VERIFICA
 * ---------------------------------------------------------------------------
 *   `window.blur` ... fecha o dialogo aberto (guarda o id)
 *   `window.focus` .. reabre o mesmo
 *
 * O que mede:
 *   1. abre as Preferencias  -> pilha deve ser `["html"]`  (o defeito)
 *   2. dispara `blur`        -> o dialogo tem de FECHAR, e a pilha tem de voltar
 *   3. dispara `focus`       -> o dialogo tem de REABRIR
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 1000 ? t.slice(0, 1000) + '…' : t}`);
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
  const pilha = document.elementsFromPoint(cx, cy);
  return {
    dialogoAberto: document.querySelectorAll("dialog[open]").length,
    qual: document.querySelector("dialog[open]")?.id ?? null,
    pilha: pilha.map(nome),
    noTopo: pilha[0] ? nome(pilha[0]) : "null",
    livre: pilha[0] === mx || (pilha[0] && mx.contains(pilha[0])) ? true : false,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O MODAL FECHA AO `blur`, E A BARRA VOLTA');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "ok";
  })()`);
  await espera(800);

  await ev(cdp, '1. abrir as Preferências', `(() => {
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2200);
  console.log('  ── COM O DIÁLOGO ABERTO (o defeito) ──');
  const antes = await ev(cdp, 'o estado', ESTADO);

  console.log('\n  ── 2. disparar `blur` na janela ──');
  await ev(cdp, 'disparar blur', `(() => {
    window.dispatchEvent(new Event("blur"));
    return "blur enviado";
  })()`);
  await espera(900);
  const depoisBlur = await ev(cdp, 'o estado', ESTADO);

  console.log('\n  ── 3. disparar `focus` na janela ──');
  await ev(cdp, 'disparar focus', `(() => {
    window.dispatchEvent(new Event("focus"));
    return "focus enviado";
  })()`);
  await espera(1200);
  const depoisFocus = await ev(cdp, 'o estado', ESTADO);

  console.log('\n  ── O VEREDICTO ──');
  const a = antes?.livre, b = depoisBlur?.livre, c = depoisFocus?.dialogoAberto === 1;
  console.log(`     ABERTO ....... livre: ${a}  dialogo: ${antes?.qual}   ${a ? '(já estava bem)' : '*** o defeito ***'}`);
  console.log(`     DEPOIS blur . livre: ${b}  aberto: ${depoisBlur?.dialogoAberto}   ${b ? '*** A BARRA VOLTOU ***' : '*** FALHOU ***'}`);
  console.log(`     DEPOIS focus  reabriu: ${c}  dialogo: ${depoisFocus?.qual}   ${c ? '*** REABRIU ***' : '*** FALHOU ***'}`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
