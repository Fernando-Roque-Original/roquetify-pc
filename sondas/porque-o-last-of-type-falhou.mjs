/**
 * language: JavaScript (ESM) — porque o `:last-of-type` nao pegou no rodape certo
 * file: sondas/porque-o-last-of-type-falhou.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR VIU
 * ===========================================================================
 * *MEDIDO no app a correr (`styles.css?v=274`, `padding-bottom: 16px` — CSS novo):*
 *
 *     i=0  «Exportar visual» .................. static
 *     i=1  «Remover chave / Salvar YouTube» ... ***sticky ***
 *     i=2  «Abrir no player Spotify» .......... ***sticky ***
 *
 * ***Dois rodapes `sticky` ao mesmo tempo.*** *Logo o seletor*
 * `.source-dialog form > .dialog-actions:last-of-type` **nao apanhou o `i=2`.*
 *
 * ---------------------------------------------------------------------------
 * PORQUE, e o que esta sonda prova
 * ---------------------------------------------------------------------------
 * *`:last-of-type` quer dizer «o ultimo filho **do seu tipo de elemento**»*
 * *(aqui `div`) — *NAO «o ultimo com esta classe».*
 *
 * *Se depois do `i=2` houver **outra `<div>`**, o `i=2` deixa de ser
 * `:last-of-type`*, *e o `i=1` (que tambem e' `div`) passa a ser... tambem nao.*
 *
 * ***Mas um dos dois apanhou, logo ha' dois `:last-of-type` em ramos diferentes.***
 *
 * O que esta sonda devolve, filho a filho do `<form>`:
 *   - a tag, a classe, o indice
 *   - se casa com `:last-of-type`
 *   - se casa com `:last-child`
 *   - e o `position` computado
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(24)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(24)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(24)} ${t && t.length > 1400 ? t.slice(0, 1400) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' PORQUE O :last-of-type FALHOU');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const d = document.querySelector("#source-settings");
    if (d) d.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true };
    }
    return { aberto: false };
  })()`);
  await espera(1200);

  await ev(cdp, '1. os filhos do FORM', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    if (!form) return "sem form";
    const todos = [...form.children];
    return {
      totalDeFilhos: todos.length,
      filhos: todos.map((el, i) => {
        const cs = getComputedStyle(el);
        return {
          i,
          tag: el.tagName.toLowerCase(),
          classe: (typeof el.className === "string" ? el.className : "").split(" ")[0] || "(sem classe)",
          eLastOfType: el.matches(":last-of-type"),
          eLastChild: el.matches(":last-child"),
          position: cs.position,
          texto: (el.textContent || "").trim().slice(0, 22),
        };
      }),
    };
  })()`);

  await ev(cdp, '2. os .dialog-actions do FORM', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    return {
      quantos: acoes.length,
      cada: acoes.map((el, i) => {
        const cs = getComputedStyle(el);
        return {
          i,
          texto: (el.textContent || "").trim().slice(0, 22),
          casaLastOfType: el.matches(".source-dialog form > .dialog-actions:last-of-type"),
          position: cs.position,
          indiceDeFilhos: [...form.children].indexOf(el),
        };
      }),
    };
  })()`);

  await ev(cdp, '3. o selector certo funciona?', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const testes = {
      lastOfType: form.querySelectorAll(":scope > .dialog-actions:last-of-type").length,
      lastChild: form.querySelectorAll(":scope > .dialog-actions:last-child").length,
      ultimoPorArray: (() => { const a = [...form.querySelectorAll(":scope > .dialog-actions")]; return a.length ? (a[a.length - 1].textContent || "").trim().slice(0, 22) : null; })(),
      nthLast: form.querySelectorAll(":scope > .dialog-actions:nth-last-child(1)").length,
    };
    return testes;
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
