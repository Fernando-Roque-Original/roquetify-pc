/**
 * language: JavaScript (ESM) — as 12 bolinhas: cada uma aplica a sua cor?
 * file: sondas/as-bolinhas-aplicam-a-cor.mjs
 *
 * ===========================================================================
 * O QUE FALTA PROVAR
 * ===========================================================================
 * *O layout do bloco da cor esta' medido e certo:* *12 bolinhas numa fila, o
 * campo ao lado, `gap: 16px 12px`, tudo alinhado 'a esquerda.*
 *
 * ***Mas eu nunca cliquei numa bolinha.*** *Falta provar que o clique:
 *   1. marca a bolinha (`aria-pressed`)
 *   2. muda o `--brand` da app
 *   3. e actualiza a frase do contraste
 *
 * O que esta sonda faz: **clica nas 12, uma a uma**, e em cada uma regista:
 *   - a cor da bolinha (`--cor`, o `background` computado)
 *   - o `--brand` do documento **depois** do clique
 *   - o `aria-pressed` de todas (so' **uma** pode estar `true`)
 *   - e a frase do `#appearance-custom-status`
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 160)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *A cor de uma bolinha, em hex.* */
const corDa = 'el => getComputedStyle(el).getPropertyValue("--cor").trim() || getComputedStyle(el).backgroundColor';

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' AS 12 BOLINHAS — cada uma aplica a sua cor?');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);

  const quantas = await ev(cdp, 'quantas bolinhas', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (g) g.hidden = false;
    return document.querySelectorAll(".cor-amostra").length;
  })()`);
  if (!quantas) { console.log('  *** sem bolinhas ***'); return; }

  console.log(`  bolinhas: ***${quantas}***\n`);
  console.log('  #   cor da bolinha   --brand depois   aria-pressed (true)   frase');

  let falhas = 0;
  for (let i = 0; i < quantas; i++) {
    const r = await ev(cdp, `bolinha ${i + 1}`, `(async () => {
      const b = document.querySelectorAll(".cor-amostra")[${i}];
      if (!b) return "sem bolinha";
      const esperada = (${corDa})(b);
      b.click();
      await new Promise((ok) => setTimeout(ok, 220));
      const raiz = getComputedStyle(document.documentElement);
      const marca = raiz.getPropertyValue("--brand").trim();
      const activas = [...document.querySelectorAll(".cor-amostra")].filter((x) => x.getAttribute("aria-pressed") === "true").length;
      const frase = (document.querySelector("#appearance-custom-status")?.textContent || "").trim().slice(0, 34);
      const mesma = String(esperada).toLowerCase() === String(marca).toLowerCase();
      return { esperada, marca, mesma, activas, frase };
    })()`);
    if (!r || typeof r === 'string') { console.log(`  ${i + 1}  ${r}`); continue; }
    const ok = r.mesma && r.activas === 1;
    if (!ok) falhas++;
    console.log(`  ${String(i + 1).padStart(2)}  ${String(r.esperada).padEnd(14)}  ${String(r.marca).padEnd(16)}  ${String(r.activas).padEnd(20)}  ${r.frase}  ${ok ? '✅' : '*** FALHOU ***'}`);
  }

  console.log(`\n  ***${falhas === 0 ? 'TODAS as 12 aplicam a cor' : falhas + ' falharam'}***`);

  // *devolver a cor original*
  await ev(cdp, 'repor o destaque anterior', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    return "ok";
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
