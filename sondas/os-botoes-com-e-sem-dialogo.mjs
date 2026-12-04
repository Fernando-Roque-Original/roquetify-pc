/**
 * language: JavaScript (ESM) — o `elementFromPoint` nos botões, com e sem diálogo
 * file: sondas/os-botoes-com-e-sem-dialogo.mjs
 *
 * ===========================================================================
 * A CONTRADICAO QUE FALTA DESLINDAR
 * ===========================================================================
 * ***MEDIDO depois da cura do `dialog`: ***
 *
 *     o `#source-dialog` .. y=50  (ja' abaixo da barra)
 *     o `::backdrop` ...... inset: 34px 0 0  (ja' abaixo da barra)
 *     a `#janela-barra` ... y=0 · h=34 · z=200 · hidden: false
 *     os botoes ........... minimizar x=842 · maximizar x=888 · fechar x=934
 *
 * ***E no CENTRO de cada botao: `html` · `tapado: true`.***
 *
 * ---------------------------------------------------------------------------
 * A HIPOTESE: `-webkit-app-region: drag`
 * ---------------------------------------------------------------------------
 * *A `.janela-barra` tem `-webkit-app-region: drag` (`styles.css:11005`) e os
 * `.janela-botao` tem `no-drag` (`L11024`).*
 *
 * ***Uma regiao de `drag` nao e' um alvo de eventos DOM:*** *o `elementFromPoint`
 * devolve o que esta' **por baixo** dela.*
 *
 * *Logo: se **com o dialogo fechado** o `elementFromPoint` tambem devolver `html`,
 * entao o `html` **nao e' sintoma de estar tapado** — *e' o comportamento normal
 * da regiao de arrasto, e **os botoes funcionam**.*
 *
 * O que esta sonda faz, **com o dialogo fechado e depois aberto:**
 *   1. `elementFromPoint` no centro de cada botao da barra
 *   2. o `-webkit-app-region` computado da barra e do botao
 *   3. e **um clique a serio** (`.click()`) no maximizar, com o dialogo aberto,
 *      para ver se o handler corre — *o que prova se esta' tudo bem*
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

const MEDIR = `(() => {
  const b = document.querySelector("#janela-barra");
  if (!b) return "sem barra";
  const cs = getComputedStyle(b);
  const btn = document.querySelector("#janela-maximizar");
  const csb = btn ? getComputedStyle(btn) : null;
  const pontos = [...b.querySelectorAll("button")].filter((x) => x.getBoundingClientRect().width > 0).map((x) => {
    const r = x.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    const quem = document.elementFromPoint(cx, cy);
    return {
      botao: x.id,
      noCentro: quem ? (quem.id ? "#" + quem.id : (typeof quem.className === "string" && quem.className ? "." + quem.className.split(" ")[0] : quem.tagName.toLowerCase())) : "null",
    };
  });
  return {
    dialogoAberto: document.querySelectorAll("dialog[open]").length,
    appRegionDaBarra: cs.webkitAppRegion ?? cs.getPropertyValue("-webkit-app-region"),
    appRegionDoBotao: csb ? (csb.webkitAppRegion ?? csb.getPropertyValue("-webkit-app-region")) : null,
    botoes: pontos,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' OS BOTOES DA JANELA — com e sem diálogo');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'fechar tudo', `(() => { document.querySelectorAll("dialog[open]").forEach((x) => x.close()); return "ok"; })()`);
  await espera(800);
  console.log('  ── COM O DIÁLOGO FECHADO ──');
  await ev(cdp, 'o estado', MEDIR);

  await ev(cdp, 'abrir as Preferências', `(() => { document.querySelector("#source-settings").click(); return "ok"; })()`);
  await espera(2000);
  console.log('\n  ── COM AS PREFERÊNCIAS ABERTAS ──');
  await ev(cdp, 'o estado', MEDIR);

  console.log('\n  ── e um CLIQUE A SÉRIO no maximizar (com o diálogo aberto) ──');
  await ev(cdp, 'clicar', `(() => {
    const b = document.querySelector("#janela-maximizar");
    if (!b) return "sem botao";
    const antes = b.getAttribute("aria-pressed");
    b.click();
    return { antes, depois: b.getAttribute("aria-pressed"), ponte: Boolean(globalThis.roquetifyDesktop?.janelaAcao) };
  })()`);
  await espera(1500);
  await ev(cdp, 'o estado do botão', `(() => {
    const b = document.querySelector("#janela-maximizar");
    return { ariaPressed: b?.getAttribute("aria-pressed"), ariaLabel: b?.getAttribute("aria-label"), titulo: b?.getAttribute("title") };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
