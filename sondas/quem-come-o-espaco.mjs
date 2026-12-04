/**
 * language: JavaScript (ESM) — QUEM come o espaço no campo de busca
 * file: sondas/quem-come-o-espaco.mjs
 *
 * ===========================================================================
 * O DEFEITO, nas palavras do operador
 * ===========================================================================
 * ***«ao testar o search de musica ele nao ta deixando eu procurar por musicas
 * que tem espaco — *exemplo «yago o proprio»; *quando eu dou o espaco ele ja
 * puxa a letra de volta para colar, apagando o espaco».***
 *
 * ---------------------------------------------------------------------------
 * O QUE JA' SE SABE (lido no codigo)
 * ---------------------------------------------------------------------------
 * *Ha DOZE handlers de `keydown`, e **dois** em captura:*
 *    L3546  `aoTeclar` .......... so' trata `Escape` — *nao e' este*
 *    L10067 (o menu) ............ so' trata setas, e ja' verifica `input`
 *    L10181 `Space` ............. tem a guarda `!typing`, *logo nao devia disparar*
 *
 * ***Mas o operador ve^ o espaco a desaparecer.*** *Logo uma das tres e' falsa:*
 *   1. o `typing` nao e' verdade quando o foco esta' no `#search-input`
 *   2. outro handler (dos dez restantes) chama `preventDefault`
 *   3. **o proprio `input` tem um handler** (`input`/`keydown`) que reescreve o valor
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ, e por esta ordem
 * ---------------------------------------------------------------------------
 *   1. instala **espiões em captura** que registam cada `keydown`/`keypress`/
 *      `beforeinput`/`input` no `#search-input`, com `defaultPrevented`
 *   2. **digita de verdade** pelo CDP (`Input.dispatchKeyEvent`), tecla a tecla:
 *      `y a g o <espaço> o`
 *   3. le^ o `value` do campo **e** o que os espiões viram
 *   4. diz **em que passo** o valor deixou de crescer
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 800 ? t.slice(0, 800) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Uma tecla, como o teclado real a manda.* */
async function teclar(cdp, texto) {
  const codigo = texto === ' ' ? 'Space' : `Key${texto.toUpperCase()}`;
  const vk = texto === ' ' ? 32 : texto.toUpperCase().charCodeAt(0);
  for (const type of ['keyDown', 'char', 'keyUp']) {
    const params = { type, key: texto, code: codigo, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
    if (type === 'char') { params.text = texto; params.unmodifiedText = texto; }
    await cdp.enviar('Input.dispatchKeyEvent', params).catch(() => {});
  }
  await espera(120);
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(98));
  console.log(' QUEM COME O ESPACO NO CAMPO DE BUSCA');
  console.log('='.repeat(98) + '\n');

  // *1. limpar o campo e focá-lo*
  await ev(cdp, 'preparar o campo', `(() => {
    const i = document.querySelector("#search-input");
    if (!i) return "sem #search-input";
    i.value = "";
    i.focus();
    window.__diag = [];
    // *espiões: *captura (keydown/keypress/beforeinput) e o próprio input*
    const registar = (tipo, fase) => (e) => {
      if (e.target !== i) return;
      window.__diag.push({ tipo, fase, key: e.key ?? null, data: e.data ?? null, preventado: Boolean(e.defaultPrevented) });
    };
    if (!window.__espiaoPosto) {
      document.addEventListener("keydown", registar("keydown", "captura"), true);
      document.addEventListener("keypress", registar("keypress", "captura"), true);
      document.addEventListener("beforeinput", registar("beforeinput", "captura"), true);
      i.addEventListener("input", registar("input", "alvo"), true);
      i.addEventListener("keydown", registar("keydown", "alvo-captura"), true);
      window.__espiaoPosto = true;
    }
    return { foco: document.activeElement?.id, tag: document.activeElement?.tagName };
  })()`);

  // *2. digitar «yago o» tecla a tecla*
  console.log('\n  ── a digitar «yago o» ──\n');
  const passos = [];
  for (const ch of ['y', 'a', 'g', 'o', ' ', 'o']) {
    await teclar(cdp, ch);
    const v = await ev(cdp, ch === ' ' ? `«espaço»` : `«${ch}»`, `(() => {
      const i = document.querySelector("#search-input");
      return { valor: i.value, cursor: i.selectionStart };
    })()`);
    passos.push({ ch, valor: v?.valor ?? null });
  }

  // *3. o que os espiões viram no espaço*
  console.log('\n  ── o que os espiões registaram no ESPAÇO ──');
  await ev(cdp, 'registos do espaço', `(() => {
    const espaco = (window.__diag || []).filter((d) => d.key === " " || d.data === " ");
    return espaco.length ? espaco : { nota: "nenhum evento com a tecla espaço chegou ao campo", total: (window.__diag || []).length };
  })()`);

  // *4. e todos os registos, para ver se o campo os recebeu*
  await ev(cdp, 'todos os registos', `(() => (window.__diag || []).map((d) => d.tipo + "/" + d.fase + " [" + (d.key ?? d.data) + "] preventado=" + d.preventado))()`);

  console.log('\n  ── o resultado final ──');
  await ev(cdp, 'o campo', `(() => { const i = document.querySelector("#search-input"); return { valor: JSON.stringify(i.value), esperado: JSON.stringify("yago o") }; })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
