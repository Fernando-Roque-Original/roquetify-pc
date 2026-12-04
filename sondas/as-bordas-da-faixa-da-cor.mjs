/**
 * language: JavaScript (ESM) — TODOS os elementos com borda que tocam a faixa da cor
 * file: sondas/as-bordas-da-faixa-da-cor.mjs
 *
 * ===========================================================================
 * O QUE FALHOU ANTES
 * ===========================================================================
 *   - o scan **vertical** devolveu `#appearance-custom-group` em toda a faixa
 *   - o scan **horizontal** nao imprimiu nada (*o `Runtime.evaluate` lancou, e o
 *     meu `catch` nao mostrou a mensagem — *erro meu*)
 *   - e o `elementsFromPoint` so' ve^ o **topo da pilha**: *um bordo de 1 px que
 *     passa por cima NAO aparece como elemento, ele pinta o fundo do que esta'
 *     por baixo*
 *
 * ---------------------------------------------------------------------------
 * A PERGUNTA CERTA, e ela nao precisa do `elementsFromPoint`
 * ---------------------------------------------------------------------------
 * ***Que elementos tem `border` E ocupam a faixa do bloco da cor?***
 *
 * *Percorre-se **todo** o dialogo, filtra-se quem tem `border-*.width > 0`, e
 * compara-se o rect com a faixa do grupo (y do rotulo ate' ao status).*
 *
 * *Se nenhum elemento tiver borda naquela faixa, entao a linha que o operador ve^
 * vem de **outra coisa**: `box-shadow`, `outline`, `background` em gradiente, ou
 * o **proprio `gap`** a mostrar o fundo do pai (que tem `border` e por isso uma
 * cor diferente).*
 *
 * *Este ultimo caso e' o mais provavel, e esta' dentro do meu alcance de medir:*
 * *o `gap` do `.appearance-controls` e o `gap` do grupo sao **diferentes** (12 e
 * 16), logo entre eles aparece uma faixa da cor de **fundo do fieldset** — e o
 * fieldset tem `border: 1px solid var(--line)`.*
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
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1600 ? t.slice(0, 1600) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' AS BORDAS DA FAIXA — quem pode desenhar a linha');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '1. abrir e mostrar o bloco', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    const g = document.querySelector("#appearance-custom-group");
    if (g) g.hidden = false;
    return "ok";
  })()`);
  await espera(2000);

  await ev(cdp, '2. rolar até ao bloco', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (!g) return "sem grupo";
    g.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(1000);

  await ev(cdp, '3. a faixa e os candidatos', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    const d = document.querySelector("#source-dialog");
    if (!g || !d) return "faltam elementos";
    const rg = g.getBoundingClientRect();
    const faixa = { de: Math.round(rg.top), ate: Math.round(rg.bottom) };

    const nome = (el) => el.id ? "#" + el.id
      : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());

    const comBorda = [];
    for (const el of d.querySelectorAll("*")) {
      const cs = getComputedStyle(el);
      const top = parseFloat(cs.borderTopWidth) || 0;
      const bot = parseFloat(cs.borderBottomWidth) || 0;
      const lef = parseFloat(cs.borderLeftWidth) || 0;
      const rig = parseFloat(cs.borderRightWidth) || 0;
      if (!(top || bot || lef || rig)) continue;
      const r = el.getBoundingClientRect();
      // *so' os que tocam a faixa vertical do grupo*
      if (r.bottom < faixa.de - 2 || r.top > faixa.ate + 2) continue;
      comBorda.push({
        quem: nome(el),
        rect: { y: Math.round(r.top), fundo: Math.round(r.bottom), x: Math.round(r.left), right: Math.round(r.right) },
        borda: { t: top, b: bot, l: lef, r: rig },
        cor: cs.borderTopColor,
        bg: cs.backgroundColor,
      });
    }

    return {
      faixa,
      comBorda: comBorda.slice(0, 10),
      quantos: comBorda.length,
      oProprioGrupo: (() => { const cs = getComputedStyle(g); return { bg: cs.backgroundColor, borda: cs.borderTopWidth, gap: cs.gap }; })(),
      oFieldset: (() => {
        const f = document.querySelector(".appearance-controls");
        const cs = getComputedStyle(f);
        const r = f.getBoundingClientRect();
        return { bg: cs.backgroundColor, borda: cs.borderTopWidth, cor: cs.borderTopColor, gap: cs.gap, rect: { y: Math.round(r.top), fundo: Math.round(r.bottom) } };
      })(),
    };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
