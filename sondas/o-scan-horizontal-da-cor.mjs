/**
 * language: JavaScript (ESM) — o scan HORIZONTAL: quem desenha a linha vertical
 * file: sondas/o-scan-horizontal-da-cor.mjs
 *
 * ===========================================================================
 * O QUE JA' SE SABE
 * ===========================================================================
 * *O scan **vertical** (648 · 953 · 1255) devolveu `#appearance-custom-group` em
 * toda a faixa entre o rotulo e o seletor* — *o elemento normal, `border: 0`.*
 *
 * ***Logo a linha NAO e' um elemento que esteja naquela faixa.*** *E o print mostra
 * duas:*
 *     - uma **horizontal**, por cima da fila
 *     - uma **vertical**, 'a direita (entre o campo `#FF8FC7` e o bordo)
 *
 * ***Uma linha vertical 'a direita e' a assinatura de um BORDO DE CAIXA que esta'
 * mais largo do que o conteudo — *e que passa a' frente dele.***
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ: um SCAN HORIZONTAL
 * ---------------------------------------------------------------------------
 * *Na **altura da linha vertical** (o meio do campo da cor), percorre-se o `x`
 * de 100 em 100 px, **da esquerda para a direita**, e pergunta-se quem esta' no
 * topo (`elementsFromPoint`).*
 *
 * *O `x` onde o elemento muda e' o bordo.* *E o elemento que aparece **depois**
 * desse x e' o que desenha a linha.*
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
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O SCAN HORIZONTAL — quem desenha a linha vertical');
  console.log('='.repeat(98) + '\n');

  await ev(cdp, 'abrir as Preferências', `(() => {
    document.querySelectorAll("dialog[open]").forEach((x) => x.close());
    document.querySelector("#source-settings").click();
    return "ok";
  })()`);
  await espera(1800);
  await ev(cdp, 'rolar até ao bloco', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    if (!g) return "sem grupo";
    g.hidden = false;
    g.scrollIntoView({ block: "center" });
    return "ok";
  })()`);
  await espera(1000);

  await ev(cdp, '1. a linha horizontal (do rótulo ao seletor)', `(() => {
    const g = document.querySelector("#appearance-custom-group");
    const rl = g.querySelector("label").getBoundingClientRect();
    const rs = g.querySelector(".cor-seletor").getBoundingClientRect();
    const y = Math.round((rl.bottom + rs.top) / 2);
    const rg = g.getBoundingClientRect();
    const x = Math.round(rg.left + 8);
    const pilha = document.elementsFromPoint(x, y);
    return {
      y, x,
      pilha: pilha.slice(0, 6).map((el) => {
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        return (el.id ? "#" + el.id : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase()))
          + "  rect[" + Math.round(r.top) + ".." + Math.round(r.bottom) + "·x" + Math.round(r.left) + ".." + Math.round(r.right) + "]"
          + "  borda-t=" + cs.borderTopWidth + " b=" + cs.borderBottomWidth + " l=" + cs.borderLeftWidth + " r=" + cs.borderRightWidth
          + "  bg=" + cs.backgroundColor;
      }),
    };
  })()`);

  await ev(cdp, '2. o scan horizontal (na linha do campo)', `(() => {
    const campo = document.querySelector("#appearance-custom-accent");
    const g = document.querySelector("#appearance-custom-group");
    const rc = campo.getBoundingClientRect();
    const rg = g.getBoundingClientRect();
    const y = Math.round(rc.top + rc.height / 2);
    const xs = [];
    for (let x = Math.round(rg.left) - 4; x <= Math.round(rg.right) + 24; x += 40) xs.push(x);
    return {
      y,
      grupo: { x: Math.round(rg.left), right: Math.round(rg.right) },
      campo: { x: Math.round(rc.left), right: Math.round(rc.right) },
      pontos: xs.map((x) => {
        const el = document.elementsFromPoint(x, y)[0];
        const nome = el ? (el.id ? "#" + el.id : (typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase())) : null;
        return { x, quem: nome };
      }),
    };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
