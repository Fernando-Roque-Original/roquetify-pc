/**
 * language: JavaScript (ESM) — QUEM reescreve o `value` do campo de busca
 * file: sondas/quem-reescreve-o-campo.mjs
 *
 * ===========================================================================
 * O QUE JA' ESTA' PROVADO
 * ===========================================================================
 * *`quem-come-o-espaco.mjs`, tecla a tecla pelo CDP:*
 *
 *     «yago» + «espaço» + «o»  ->  ***"yago o"***  ·  cursor 6
 *     e **nenhum** `preventDefault` em keydown / keypress / beforeinput / input
 *
 * ***Logo o campo aceita o espaço, e ninguem o cancela.***
 *
 * ---------------------------------------------------------------------------
 * A OUTRA HIPOTESE, e e' a que o operador descreve
 * ---------------------------------------------------------------------------
 * > ### ***«quando eu dou o espaço ele ja' puxa a letra de volta para colar,
 * > ### apagando o espaço»***
 *
 * *«Puxa a letra de volta» nao e' o campo a recusar a tecla: *e' alguem a
 * **ESCREVER** no `value`.* *O candidato e' o router — a `#/search/<texto>`
 * e' reescrita a cada `input` (`app.js` ~L4279), e um re-render pode repor o
 * texto antigo.*
 *
 * O que esta sonda faz:
 *   1. poe um **setter espião** no `value` do `#search-input` (via
 *      `Object.getOwnPropertyDescriptor` do protótipo, o mesmo truque dos
 *      testes deste projeto) — *logo ve^ *quem* escreve e *de onde*
 *   2. digita com **espera de 350 ms** entre teclas (tempo para o router reagir)
 *   3. mostra a cadeia de escritas e o valor final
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function teclar(cdp, texto) {
  const codigo = texto === ' ' ? 'Space' : `Key${texto.toUpperCase()}`;
  const vk = texto === ' ' ? 32 : texto.toUpperCase().charCodeAt(0);
  for (const type of ['keyDown', 'char', 'keyUp']) {
    const params = { type, key: texto, code: codigo, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk };
    if (type === 'char') { params.text = texto; params.unmodifiedText = texto; }
    await cdp.enviar('Input.dispatchKeyEvent', params).catch(() => {});
  }
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1500);

  console.log('='.repeat(98));
  console.log(' QUEM REESCREVE O `value` DO CAMPO DE BUSCA');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'instalar o setter espião', `(() => {
    const i = document.querySelector("#search-input");
    if (!i) return "sem #search-input";
    const proto = Object.getPrototypeOf(i);
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (!desc || !desc.set) return "sem setter no protótipo";
    window.__escritas = [];
    Object.defineProperty(i, "value", {
      configurable: true,
      get() { return desc.get.call(this); },
      set(v) {
        const pilha = (new Error().stack || "").split("\\n").slice(1, 4).map((s) => s.trim().replace(/^at\\s+/, "").slice(0, 70));
        window.__escritas.push({ valor: String(v), valorAnterior: desc.get.call(this), pilha });
        desc.set.call(this, v);
      }
    });
    i.value = "";
    i.focus();
    return { foco: document.activeElement?.id, escritasZeradas: true };
  })()`);

  console.log('\n  ── a digitar «yago o» com 350 ms entre teclas ──\n');
  for (const ch of ['y', 'a', 'g', 'o', ' ', 'o']) {
    await teclar(cdp, ch);
    await espera(350);
    const v = await ev(cdp, ch === ' ' ? '«espaço» (+350 ms)' : `«${ch}» (+350 ms)`, `(() => {
      const i = document.querySelector("#search-input");
      const escritas = window.__escritas || [];
      return { valor: i.value, cursor: i.selectionStart, rota: location.hash.slice(0, 40), escritas: escritas.length };
    })()`);
    void v;
  }

  console.log('\n  ── as ESCRITAS no `value` (quem e de onde) ──');
  await ev(cdp, 'escritas', `(() => {
    const e = window.__escritas || [];
    return e.length ? e.map((x) => ({ de: JSON.stringify(x.valorAnterior), para: JSON.stringify(x.valor), quem: x.pilha })) : { nota: "NINGUEM escreveu no value — o problema nao e reescrita" };
  })()`);

  await ev(cdp, 'o campo e a rota', `(() => ({ valor: JSON.stringify(document.querySelector("#search-input").value), rota: location.hash }))()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
