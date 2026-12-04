/**
 * language: JavaScript (ESM) — a 1920 px o grupo sai da caixa. *Em que linha da grelha?*
 * file: sondas/o-grupo-sai-da-caixa-em-1920.mjs
 *
 * ===========================================================================
 * O OPERADOR COMPAROU OS DOIS ESTADOS
 * ===========================================================================
 * ***«app minimizado nao tem o problema mas app maximizado tem».***
 *
 * *E as duas imagens confirmam:*
 *     maximizado (1919) ... a caixa «Aparência» **corta** «Cor personalizada»
 *                            *a borda de baixo do fieldset passa **por cima** do bloco*
 *     minimizado  (918) ... **limpo**
 *
 * ---------------------------------------------------------------------------
 * A HIPOTESE: O GRUPO E' COLOCADO NUMA LINHA **DEPOIS** DA ALTURA DO FIELDSET
 * ---------------------------------------------------------------------------
 * *O `.appearance-controls` e' `display: grid` de **tres colunas**.*
 * *O grupo declara `grid-column: 1 / -1` **sem `grid-row`** — *logo o browser
 * escolhe a linha automaticamente.*
 *
 * ***Se ele escolher uma linha que o fieldset nao contou na sua altura, o conteudo
 * passa a ser desenhado FORA da caixa*** *— *e o `border-bottom` do fieldset
 * atravessa-o.* *E' exactamente o que o print mostra.*
 *
 * O que esta sonda mede, **a 1920 px:**
 *   1. o `grid-row-start`/`end` **computados** do grupo
 *   2. o rect do grupo e o rect do fieldset — *o grupo a sair por baixo?*
 *   3. e as `grid-template-rows` computadas do fieldset
 */

import fs from 'node:fs';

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
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1400 ? t.slice(0, 1400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A 1920 px — o grupo sai da caixa?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '1. abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(2000);

  // *o backtick dentro do comentario FECHAVA a template string — *o erro de
  // sintaxe que o `node --check` apanhou. Aqui sem backticks.*
  await ev(cdp, '2. aceder ao bloco da cor', `(() => {
    // o grupo so aparece com Personalizado: forca-se o valor e o evento change
    const sel = document.querySelector("#appearance-accent") || [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (!sel) return "sem select";
    sel.value = "custom";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    return { agora: sel.value };
  })()`);
  await espera(1500);

  await ev(cdp, '3. a grelha do fieldset', `(() => {
    const f = document.querySelector(".appearance-controls");
    const g = document.querySelector("#appearance-custom-group");
    if (!f || !g) return "faltam";
    const cf = getComputedStyle(f), cg = getComputedStyle(g);
    const rf = f.getBoundingClientRect(), rg = g.getBoundingClientRect();
    return {
      fieldset: {
        display: cf.display, cols: cf.gridTemplateColumns, rows: cf.gridTemplateRows,
        gap: cf.gap, rect: { y: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height) },
        scrollHeight: f.scrollHeight, clientHeight: f.clientHeight,
      },
      grupo: {
        gridColumn: cg.gridColumn, gridRow: cg.gridRow,
        gridRowStart: cg.gridRowStart, gridRowEnd: cg.gridRowEnd,
        rect: { y: Math.round(rg.top), fundo: Math.round(rg.bottom), h: Math.round(rg.height) },
        saiPorBaixo: Math.round(rg.bottom - rf.bottom),
      },
      filhosDoFieldset: [...f.children].map((el) => {
        const r = el.getBoundingClientRect();
        const c = getComputedStyle(el);
        return (el.id ? "#" + el.id : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase()))
          + " y=" + Math.round(r.top) + ".." + Math.round(r.bottom)
          + " row=" + c.gridRow + " col=" + c.gridColumn;
      }),
    };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\grupo-1920.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
