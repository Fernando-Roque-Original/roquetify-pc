/**
 * language: JavaScript (ESM) — o `popover` poe a barra da janela na TOP LAYER?
 * file: sondas/a-barra-em-popover.mjs
 *
 * ===========================================================================
 * O PROBLEMA, e o que ja' falhou
 * ===========================================================================
 * ***O operador:*** ***«se o app tiver minimizado com a aba Preferencias aberta
 * voce nao consegue maximizar».*** *E depois:* ***«arrume, ficou muito ruim
 * agora; *eu so' queria que fosse uma guia que nem estava, mas arrumasse o
 * problema».***
 *
 * *Ja' se sabe, MEDIDO:*
 *     com o dialogo aberto, a pilha em `(1851,17)` e' ***`["html"]`*** — *a barra sai do hit-test*
 *     o `<dialog>` esta' a `y=50` (abaixo dos 34 da barra), o backdrop tem
 *       `pointer-events: none`, o `inert` e' `false`, o markup esta' equilibrado
 *
 * ***Logo o que tapa a barra e' a **top layer** do `:modal`.***
 *
 * ---------------------------------------------------------------------------
 * A IDEIA: a barra tambem entra na top layer, e POR CIMA
 * ---------------------------------------------------------------------------
 * *Um `popover` entra na **top layer**, tal como o `dialog`.*
 * *E a ordem na top layer e' a de **abertura** — *logo, se a barra for
 * reaberta **depois** do `dialog`, fica **em cima** dele.*
 *
 * O que esta sonda faz, **ao vivo, sem rebuild:**
 *   1. abre as Preferencias (modal)
 *   2. mede a pilha no botao maximizar      -> *deve ser `["html"]`*
 *   3. poe `popover="manual"` na barra e faz `showPopover()` **depois** do dialogo
 *   4. mede outra vez                        -> ***deve voltar a `svg/botao/barra`***
 *
 * ***Se (4) funcionar, a cura esta' encontrada — e nao estraga o dialogo.***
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
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1000 ? t.slice(0, 1000) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const PILHA = `(() => {
  const nome = (el) => el.id ? "#" + el.id
    : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
  const mx = document.querySelector("#janela-maximizar");
  if (!mx) return "sem botao";
  const r = mx.getBoundingClientRect();
  const cx = Math.round(r.left + r.width / 2);
  const cy = Math.round(r.top + r.height / 2);
  const p = document.elementsFromPoint(cx, cy);
  return {
    pilha: p.slice(0, 6).map((el, i) => i + ". " + nome(el)),
    livre: p[0] === mx || Boolean(p[0] && mx.contains(p[0])),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A BARRA EM `popover` — entra na top layer e fica em cima?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '0. limpar', `(() => {
    const b = document.querySelector("#janela-barra");
    try { if (b && b.matches(":popover-open")) b.hidePopover(); } catch {}
    b?.removeAttribute("popover");
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return { abertos: document.querySelectorAll("dialog[open]").length };
  })()`);
  await espera(800);

  await ev(cdp, '1. abrir as Preferências', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2200);

  console.log('  ── A · antes (o defeito) ──');
  const A = await ev(cdp, 'pilha', PILHA);

  console.log('\n  ── B · a barra em popover, aberta DEPOIS do diálogo ──');
  const B = await ev(cdp, 'aplicar popover', `(() => {
    const b = document.querySelector("#janela-barra");
    if (!b) return "sem barra";
    b.setAttribute("popover", "manual");
    try { b.showPopover(); } catch (e) { return "erro: " + e.message; }
    return { aberto: b.matches(":popover-open"), popover: b.getAttribute("popover") };
  })()`);
  void B;
  await espera(600);
  const C = await ev(cdp, 'pilha', PILHA);

  console.log('\n  ── C · e com a barra em popover ANTES do diálogo (a ordem errada) ──');
  await ev(cdp, 'fechar tudo', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    return "ok";
  })()`);
  await espera(600);
  await ev(cdp, 'abrir o diálogo de novo', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2000);
  const D = await ev(cdp, 'pilha', PILHA);

  console.log('\n  ── O VEREDICTO ──');
  console.log(`     A · modal, sem popover ....... livre: ${A?.livre}`);
  console.log(`     B · com popover por cima ..... livre: ${C?.livre}   ${C?.livre ? '*** FUNCIONA ***' : '*** nao resolveu ***'}`);
  console.log(`     C · popover aberto antes ..... livre: ${D?.livre}`);

  await ev(cdp, 'limpar', `(() => {
    const b = document.querySelector("#janela-barra");
    try { if (b && b.matches(":popover-open")) b.hidePopover(); } catch {}
    b?.removeAttribute("popover");
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
