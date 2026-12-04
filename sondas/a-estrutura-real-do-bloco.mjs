/**
 * language: JavaScript (ESM) — a ESTRUTURA real: o grupo esta' dentro do fieldset?
 * file: sondas/a-estrutura-real-do-bloco.mjs
 *
 * ===========================================================================
 * A CONTRADICAO
 * ===========================================================================
 * ***Geometria (medida):***
 *     o `<fieldset>` .... `y=-292` -> ***1296***   (h=1588)
 *     o grupo ........... `y=568`  -> `710`
 *     `grupoSai` ........ ***-585***   <- *DENTRO*
 *
 * ***Pintura (print):***
 *     a borda da caixa passa **entre** o «Destaque» e a «Cor personalizada»
 *     e tudo o que vem depois tem o fundo do **dialogo**, nao o do fieldset
 *
 * ***As duas nao podem ser verdade ao mesmo tempo.*** *Logo ha' uma de tres:*
 *
 *   A) o markup foi **movido** (`parentElement` nao e' o fieldset)
 *   B) um filho criou um **containing block** novo (`transform`, `filter`,
 *      `will-change`, `contain`) e o `rect` do fieldset nao o inclui
 *   C) o `border` do fieldset e' desenhado mas o `background` nao o acompanha
 *
 * O que esta sonda mede, e cada leitura mata uma das tres:
 *   1. `parentElement` do grupo — *A*
 *   2. `offsetParent`, `transform`, `filter`, `contain`, `will-change`, `position`,
 *      `z-index` de cada filho do fieldset — *B*
 *   3. os `background` de cada filho — *C*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A ESTRUTURA REAL — o grupo está dentro do fieldset?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => { try { x.close(); } catch {} });
    document.querySelector("#source-settings").click();
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (sel) { sel.value = "custom"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    return "ok";
  })()`);
  await espera(2200);

  // *1. o pai*
  const pai = await ev(cdp, '1. o pai', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    const f = document.querySelector(".appearance-controls");
    if (!g || !f) return "faltam";
    return {
      paiDoGrupo: g.parentElement?.className || g.parentElement?.tagName,
      estaDentro: f.contains(g),
      filhosDoFieldset: f.children.length,
      nomesDosFilhos: [...f.children].map((el) => el.id ? "#" + el.id
        : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase())),
    };
  })()`);
  console.log('  pai ................ ' + JSON.stringify(pai));

  // *2. as propriedades que criam containing block*
  console.log('\n  ── 2. quem cria containing block? (B) ──');
  const cb = await ev(cdp, 'os filhos', `(() => {
    const f = document.querySelector(".appearance-controls");
    if (!f) return "sem fieldset";
    const nome = (el) => el.id ? "#" + el.id
      : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
    return [...f.children].map((el) => {
      const c = getComputedStyle(el);
      return {
        quem: nome(el),
        pos: c.position,
        z: c.zIndex,
        transform: c.transform === "none" ? "-" : c.transform.slice(0, 24),
        filter: c.filter === "none" ? "-" : c.filter.slice(0, 20),
        contain: c.contain,
        willChange: c.willChange,
        bg: c.backgroundColor,
        overflow: c.overflow,
      };
    });
  })()`);
  if (Array.isArray(cb)) {
    console.log('  (a) quem | pos | z | transform | filter | contain | will-change | bg');
    for (const x of cb) {
      const alerta = (x.transform !== '-' || x.filter !== '-' || x.pos === 'absolute' || x.pos === 'fixed' || x.contain !== 'none' || x.willChange !== 'auto') ? '  ***' : '';
      console.log(`  · ${x.quem.padEnd(28)} ${x.pos.padEnd(9)} ${String(x.z).padEnd(6)} ${x.transform.padEnd(14)} ${x.filter.padEnd(10)} ${x.contain.padEnd(6)} ${String(x.willChange).padEnd(10)} ${x.bg}${alerta}`);
    }
  }

  // *3. o background do fieldset vs do grupo*
  console.log('\n  ── 3. os fundos (C) ──');
  const bg = await ev(cdp, 'fundos', `(() => {
    const f = document.querySelector(".appearance-controls");
    const g = document.querySelector("#appearance-custom-group");
    const d = document.querySelector("#source-dialog");
    const cf = getComputedStyle(f), cg = getComputedStyle(g), cd = getComputedStyle(d);
    return {
      fieldset: cf.backgroundColor,
      grupo: cg.backgroundColor,
      dialogo: cd.backgroundColor,
      corpoDoForm: getComputedStyle(f.parentElement).backgroundColor,
      iguais: cf.backgroundColor === cg.backgroundColor,
    };
  })()`);
  console.log('  fundos ............. ' + JSON.stringify(bg));

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
