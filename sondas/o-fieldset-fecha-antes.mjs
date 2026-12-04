/**
 * language: JavaScript (ESM) — o fieldset FECHA antes do grupo da cor?
 * file: sondas/o-fieldset-fecha-antes.mjs
 *
 * ===========================================================================
 * O OPERADOR, com a imagem
 * ===========================================================================
 * ***«a linha ainda existe la; *e' como se tivessem duas divs uma em cima da
 * outra».***
 *
 * *E a imagem marca a borda de baixo da caixa «Aparencia» a passar **entre** o
 * «Destaque» e a «Cor personalizada»* — *e o bloco da cor **continua 'a direita,
 * fora da caixa**, com um fundo diferente.*
 *
 * ---------------------------------------------------------------------------
 * A SUSPEITA: A CAIXA FECHA ANTES DO GRUPO
 * ---------------------------------------------------------------------------
 * *O `<fieldset class="appearance-controls">` e' `display: grid` de **tres
 * colunas**.* *O bloco da cor declara `grid-column: 1 / -1` **sem `grid-row`**.*
 *
 * ***Um `<fieldset>` tem uma particularidade:*** *o conteudo e' envolvido por um
 * `display: contents` implicito, e a `<legend>` ocupa o espaco da borda.* *Com
 * `display: grid` no fieldset, as linhas implicitas podem **nao contar** os
 * filhos que abrangem todas as colunas.*
 *
 * O que esta sonda mede, e **a resposta e' sim ou nao:**
 *   1. o rect do `<fieldset>` e o fundo (a borda de baixo)
 *   2. o rect do `#appearance-custom-group`
 *   3. ***o grupo termina DEPOIS do fieldset?***  -> *se sim, a caixa fecha antes*
 *   4. e o rect de cada filho, na ordem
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
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1500 ? t.slice(0, 1500) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O FIELD «Aparência» FECHA ANTES DO GRUPO DA COR?');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, '1. abrir + Personalizado', `(() => {
    document.querySelectorAll("dialog[open]").forEach((d) => { try { d.close(); } catch {} });
    document.querySelector("#source-settings").click();
    const sel = [...document.querySelectorAll("select")].find((s) => [...s.options].some((o) => o.value === "custom"));
    if (sel) { sel.value = "custom"; sel.dispatchEvent(new Event("change", { bubbles: true })); }
    return "ok";
  })()`);
  await espera(2200);

  await ev(cdp, '2. rolar até ao bloco', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (g) g.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(900);

  await ev(cdp, '3. os rects', `(() => {
    const f = document.querySelector(".appearance-controls");
    const g = document.querySelector("#appearance-custom-group");
    if (!f || !g) return "faltam";
    const rf = f.getBoundingClientRect();
    const rg = g.getBoundingClientRect();
    const cf = getComputedStyle(f);
    const nome = (el) => el.id ? "#" + el.id
      : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase());
    return {
      fieldset: {
        y: Math.round(rf.top), fundo: Math.round(rf.bottom), h: Math.round(rf.height),
        x: Math.round(rf.left), right: Math.round(rf.right),
        display: cf.display, rows: cf.gridTemplateRows, cols: cf.gridTemplateColumns,
      },
      grupo: {
        y: Math.round(rg.top), fundo: Math.round(rg.bottom), h: Math.round(rg.height),
        x: Math.round(rg.left), right: Math.round(rg.right),
      },
      grupoSaiDoFieldsetPorBaixo: Math.round(rg.bottom - rf.bottom),
      grupoComecaDepoisDoFecho: rg.top >= rf.bottom,
      filhos: [...f.children].map((el) => {
        const r = el.getBoundingClientRect();
        const c = getComputedStyle(el);
        return nome(el) + "  y=" + Math.round(r.top) + ".." + Math.round(r.bottom)
          + "  row=" + c.gridRow + "  col=" + c.gridColumn;
      }),
    };
  })()`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\fieldset-fecha.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('\n  print: ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
