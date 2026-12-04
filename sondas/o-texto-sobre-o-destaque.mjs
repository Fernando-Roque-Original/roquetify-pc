/**
 * language: JavaScript (ESM) — o texto sobre o destaque, em CINCO acentos
 * file: sondas/o-texto-sobre-o-destaque.mjs
 *
 * ===========================================================================
 * O PEDIDO DO OPERADOR
 * ===========================================================================
 * ***«a letra tem que ser adaptavel ao tema destaque para nao ter aquele erro de
 * novo de ficar invisivel dependendo do tema ou do destaque».***
 *
 * *E o mecanismo:* *`--brand-foreground` (calculado em `theme-bootstrap.js:254`
 * com `readableWithBlack`) — *o token que responde «o preto ou o branco se le^
 * melhor sobre esta cor?».*
 *
 * O que esta sonda faz:
 *   1. le^ o `--brand` e o `--brand-foreground` do tema actual
 *   2. mede o `color` do botao LIGADO e da marca `local`
 *   3. **calcula o contraste** entre o texto e o fundo (a conta da WCAG)
 *   4. e repete para os acentos **escuros** — *os que antes deixavam o texto invisivel*
 *
 * *A coluna `contraste` tem de ficar sempre `>= 4.5`.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(20)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *Mede o contraste de TODO elemento que tem `background: var(--brand)` e texto.
 * *A conta e' a da WCAG, a mesma do `theme-bootstrap.js`.*
 */
const CONTRASTE = `(() => {
  const lum = (css) => {
    const m = /rgba?\\(([^)]+)\\)/.exec(css);
    if (!m) return null;
    const p = m[1].split(",").map((x) => parseFloat(x));
    if (p.length > 3 && p[3] === 0) return null;   // transparente
    const [r, g, b] = p.slice(0, 3).map((v) => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return r * 0.2126 + g * 0.7152 + b * 0.0722;
  };
  const razao = (a, b) => {
    if (a === null || b === null) return null;
    const [claro, escuro] = a > b ? [a, b] : [b, a];
    return Math.round(((claro + 0.05) / (escuro + 0.05)) * 100) / 100;
  };

  const achados = [];
  const considerar = (el, nome) => {
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width === 0) return;
    const lf = lum(cs.backgroundColor);
    const lt = lum(cs.color);
    if (lf === null) return;
    achados.push({
      nome,
      texto: (el.textContent || "").trim().slice(0, 16),
      corTexto: cs.color,
      corFundo: cs.backgroundColor,
      contraste: razao(lt, lf),
    });
  };

  const b = document.querySelector("#busca-expandida");
  if (b) considerar(b, "botao busca");
  document.querySelectorAll(".marca-do-download--local").forEach((el, i) => considerar(el, "local#" + i));
  document.querySelectorAll(".marca-do-download--nuvem").forEach((el, i) => considerar(el, "cache#" + i));

  const raiz = getComputedStyle(document.documentElement);
  return {
    brand: raiz.getPropertyValue("--brand").trim(),
    brandForeground: raiz.getPropertyValue("--brand-foreground").trim(),
    botao: b ? b.getAttribute("aria-pressed") : null,
    elementos: achados,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(94));
  console.log(' O TEXTO SOBRE O DESTAQUE — o contraste tem de ser >= 4.5');
  console.log('='.repeat(94) + '\n');

  // *ligar o botao para que ele seja medido no estado "solido"*
  await ev(cdp, 'ligar o botão', `(() => { localStorage.setItem("roquetify:busca-expandida", "true"); location.reload(); return "reload"; })()`);
  await espera(6000);
  const cdp2 = await conectar(9333);
  await cdp2.enviar('Runtime.enable');
  await espera(1800);

  console.log('  ── 1. o acento do tema actual ──');
  const r = await ev(cdp2, 'medição', CONTRASTE);
  if (r && r.elementos) {
    console.log(`     brand = ${r.brand} · brand-foreground = ${r.brandForeground} · aria-pressed = ${r.botao}`);
    for (const e of r.elementos) {
      const ok = e.contraste !== null && e.contraste >= 4.5;
      console.log(`     ${String(e.nome).padEnd(12)} «${e.texto}»  ${e.corTexto.padEnd(20)} sobre ${e.corFundo.padEnd(20)} ***${String(e.contraste).padStart(6)}:1***  ${ok ? '✅' : '*** ABAIXO ***'}`);
    }
  }

  // *2. e com os acentos ESCUROS, os que quebravam o `--black`*
  console.log('\n  ── 2. os acentos escuros (os que deixavam o texto invisível) ──');
  for (const cor of ['#7c3aed', '#2d2d2d', '#1ed760', '#f5bd4f']) {
    await ev(cdp2, null, `(() => { localStorage.setItem("roquetify:accent", ${JSON.stringify(JSON.stringify(cor))}); return "ok"; })()`);
    await espera(150);
    // *trocar o acento em tempo real, sem reload*
    const r2 = await ev(cdp2, `  ${cor}`, `(() => {
      document.documentElement.style.setProperty("--brand", ${JSON.stringify(cor)});
      // *a MESMA conta do theme-bootstrap*
      const rgb = (hex) => [1,3,5].map((i) => parseInt(hex.slice(i, i+2), 16));
      const lin = (c) => { const v = c/255; return v <= 0.04045 ? v/12.92 : ((v+0.055)/1.055)**2.4; };
      const [r,g,b] = rgb(${JSON.stringify(cor)});
      const lum = lin(r)*0.2126 + lin(g)*0.7152 + lin(b)*0.0722;
      const pretoOK = (lum + 0.05) / 0.05 >= 4.5;
      document.documentElement.style.setProperty("--brand-foreground", pretoOK ? "#000000" : "#FFFFFF");
      return { pretoOK, brandForeground: pretoOK ? "#000000" : "#FFFFFF" };
    })()`);
    await espera(250);
    const m = await ev(cdp2, null, CONTRASTE);
    const botao = (m?.elementos || []).find((e) => e.nome === "botao busca");
    const ok = botao && botao.contraste !== null && botao.contraste >= 4.5;
    console.log(`     ${cor}  pretoOK=${String(r2?.pretoOK).padEnd(5)}  --brand-foreground=${String(r2?.brandForeground).padEnd(8)}  botão: ${botao ? botao.corTexto : '?'} -> ***${botao ? botao.contraste : '?'}:1***  ${ok ? '✅' : '*** ABAIXO ***'}`);
  }

  console.log('\n' + '='.repeat(94));
  for (const c of [cdp, cdp2]) { try { c.ws.close(); } catch { /* ok */ } }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
