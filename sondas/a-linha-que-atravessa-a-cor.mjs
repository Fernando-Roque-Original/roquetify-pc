/**
 * language: JavaScript (ESM) — a LINHA que atravessa a fila das bolinhas
 * file: sondas/a-linha-que-atravessa-a-cor.mjs
 *
 * ===========================================================================
 * O OPERADOR, com o print
 * ===========================================================================
 * ***«a linha ainda esta se sobrepondo ali nas margens, veja».***
 *
 * *A imagem mostra DUAS linhas:*
 *
 *     «Cor personalizada»
 *     ──────────────────────────────────────────────  <- ***entre o rotulo e a fila***
 *     ●●●●●●●●●●●● [■] #F56BA8                     |
 *                                                    |  <- ***vertical, 'a direita***
 *     «#F56BA8 · Contraste adequado…»                |
 *        ^ ***a fila e o campo ultrapassam a linha vertical***
 *
 * *O `gap: 16px` que eu pus e' **exactamente** onde a linha horizontal aparece*
 * *— *logo o que se ve^ nao e' um vazio de 16 px: e' uma **borda** a desenha-lo.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ
 * ---------------------------------------------------------------------------
 *   1. percorre a cadeia (grupo → seletor → campo) e lista **quem tem `border`**
 *   2. mede o rect do `<fieldset class="appearance-controls">` e ve^ se o
 *      conteudo **transborda** (o campo a acabar depois do bordo direito)
 *   3. e procura os `.source-divider` — *o separador que o dialogo usa*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 30000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 30000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(22)} ${t && t.length > 1000 ? t.slice(0, 1000) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A LINHA QUE ATRAVESSA A FILA DAS BOLINHAS');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);
  await ev(cdp, 'mostrar o grupo', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (g) g.hidden = false;
    return "ok";
  })()`);
  await espera(500);

  await ev(cdp, '1. quem tem BORDA na cadeia', `(() => {
    const alvos = [
      [".appearance-controls", document.querySelector(".appearance-controls")],
      ["#appearance-custom-group", document.querySelector("#appearance-custom-group")],
      [".cor-seletor", document.querySelector(".cor-seletor")],
      ["#appearance-custom-accent", document.querySelector("#appearance-custom-accent")],
      ["#appearance-custom-status", document.querySelector("#appearance-custom-status")],
    ];
    return alvos.filter(([, el]) => el).map(([nome, el]) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        quem: nome,
        rect: { x: Math.round(r.left), right: Math.round(r.right), y: Math.round(r.top), fundo: Math.round(r.bottom) },
        border: cs.borderTopWidth + " / " + cs.borderRightWidth + " / " + cs.borderBottomWidth + " / " + cs.borderLeftWidth,
        borderColor: cs.borderTopColor,
        outline: cs.outlineWidth + " " + cs.outlineStyle,
        boxShadow: cs.boxShadow === "none" ? "none" : cs.boxShadow.slice(0, 40),
      };
    });
  })()`);

  await ev(cdp, '2. transborda a caixa?', `(() => {
    const campo = document.querySelector(".appearance-controls");
    const grupo = document.querySelector("#appearance-custom-group");
    const input = document.querySelector("#appearance-custom-accent");
    if (!campo || !grupo) return "faltam";
    const rc = campo.getBoundingClientRect();
    const rg = grupo.getBoundingClientRect();
    const ri = input ? input.getBoundingClientRect() : null;
    return {
      caixa: { x: Math.round(rc.left), right: Math.round(rc.right) },
      grupo: { x: Math.round(rg.left), right: Math.round(rg.right), transbordaCaixa: Math.round(rg.right - rc.right) },
      campoDaCor: ri ? { x: Math.round(ri.left), right: Math.round(ri.right), transbordaCaixa: Math.round(ri.right - rc.right) } : null,
    };
  })()`);

  await ev(cdp, '3. os separadores do diálogo', `(() => {
    const divs = [...document.querySelectorAll("#source-dialog .source-divider")];
    return divs.map((d) => {
      const r = d.getBoundingClientRect();
      return { y: Math.round(r.top), h: Math.round(r.height), w: Math.round(r.width), visivel: r.height > 0 };
    });
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
