/**
 * language: JavaScript (ESM) — O ESTADO REAL do app que esta' a correr
 * file: sondas/o-estado-real-do-rodape.mjs
 *
 * ===========================================================================
 * PORQUE ESTA SONDA EXISTE
 * ===========================================================================
 * *O operador mandou **o mesmo print** (`sha256: f35b45b0…`) com o rodape a
 * cortar «Personalizado» e a «Cor personalizada» por baixo.*
 *
 * ***Mas a minha medicao diz o contrario.*** *Logo uma destas e' verdade:*
 *
 *   a) o print e' de uma janela ANTIGA (outro monitor, outra instancia)
 *   b) o app esta' a servir CSS **do cache do Service Worker**
 *   c) eu medi um dialogo diferente do que ele ve
 *
 * Esta sonda responde 'a pergunta sem adivinhar:
 *   1. **o CSS que o browser tem agora** — `padding-bottom` do form
 *   2. **a versao do styles.css** que o browser carregou (o `?v=`)
 *   3. **quantas janelas** da app estao abertas (o CDP lista as paginas)
 *   4. e o estado de cada `.dialog-actions`: `position`, `bottom`
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const paginas = lista.filter((t) => t.type === 'page');
  const alvo = paginas.find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173')) || paginas[0];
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
  return { ws, enviar, alvo, paginas };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 50000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 160)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' O ESTADO REAL — o app que esta a correr TEM a correccao?');
  console.log('='.repeat(96) + '\n');

  console.log(`  janelas/paginas CDP: ***${cdp.paginas.length}***`);
  for (const p of cdp.paginas) console.log(`    · ${p.url}`);

  await ev(cdp, '0. a folha carregada', `(() => {
    const links = [...document.querySelectorAll('link[rel="stylesheet"], link[rel="preload"][as="style"]')].map((l) => l.getAttribute("href"));
    // *o numero de regras diz se o CSS e' o novo*
    let regras = null;
    try {
      const f = [...document.styleSheets].find((s) => (s.href || "").includes("styles.css") || !s.href);
      regras = f ? f.cssRules.length : null;
    } catch (e) { regras = "CORS/" + e.name; }
    return { hrefs: links, regrasNaFolha: regras };
  })()`);

  await ev(cdp, '1. abrir as Preferências', `(async () => {
    const d = document.querySelector("#source-settings");
    if (!d) return "sem botao";
    d.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true, ms: i * 300 };
    }
    return { aberto: false };
  })()`);
  await espera(1200);

  await ev(cdp, '2. rolar ao fim', `(() => {
    const d = document.querySelector("#source-dialog");
    if (!d) return "sem dialogo";
    d.scrollTop = d.scrollHeight;
    return { scrollTop: d.scrollTop, max: d.scrollHeight - d.clientHeight };
  })()`);
  await espera(900);

  await ev(cdp, '3. O NUMERO QUE DECIDE', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const todos = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ra = todos[todos.length - 1];
    const rf = form.getBoundingClientRect(), rr = ra.getBoundingClientRect(), rd = d.getBoundingClientRect();
    const csf = getComputedStyle(form), csr = getComputedStyle(ra);
    return {
      paddingBottomDoForm: csf.paddingBottom,
      posicaoDoRodape: csr.position,
      rodapeFundo: Math.round(rr.bottom),
      formFundo: Math.round(rf.bottom),
      dialogoFundo: Math.round(rd.bottom),
      distanciaRodapeAoForm: Math.round(rr.bottom - rf.bottom),
      VERSAO_DO_CSS: csf.paddingBottom === "16px" ? "*** CSS NOVO ***" : ("*** CSS ANTIGO (" + csf.paddingBottom + ") ***"),
    };
  })()`);

  // *e todas as `.dialog-actions` do dialogo, uma a uma*
  await ev(cdp, '4. todos os rodapes', `(() => {
    const d = document.querySelector("#source-dialog");
    return [...d.querySelectorAll(".dialog-actions")].map((el, i) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return { i, texto: (el.textContent || "").trim().slice(0, 24), y: Math.round(r.top), fundo: Math.round(r.bottom),
               h: Math.round(r.height), position: cs.position, bottom: cs.bottom };
    });
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
