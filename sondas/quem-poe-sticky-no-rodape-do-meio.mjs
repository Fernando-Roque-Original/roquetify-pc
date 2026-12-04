/**
 * language: JavaScript (ESM) — QUEM poe `sticky` no rodape do meio (o i=0)
 * file: sondas/quem-poe-sticky-no-rodape-do-meio.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e a ferramenta que responde sem adivinhar
 * ===========================================================================
 * *MEDIDO tres vezes: o `.dialog-actions` **i=0** («Remover chave / Salvar
 * YouTube») fica `position: sticky` — *e eu ja' pus `position: static` na regra
 * geral (L6569) e ela **nao ganhou**.*
 *
 * ***Nao adianta continuar a ler o CSS: ha' dezenas de regras que podem casar.***
 *
 * O caminho certo: **`document.styleSheets`** — *percorrer **todas** as regras
 * carregadas e perguntar a cada uma, com `el.matches(selector)`, se ela **casa**
 * com aquele elemento e **declara `position`**.*
 *
 * *Isso devolve a lista **exacta** de candidatas (com folha + indice + selector
 * + especificidade), sem eu ter de adivinhar.*
 *
 * E depois mede-se o **vencedor**: *a que vem por ultimo entre as que casam com a
 * mesma especificidade.*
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
  console.log(`  ${etiqueta.padEnd(24)}`);
  // *imprime bonito, uma regra por linha*
  if (Array.isArray(v)) {
    if (!v.length) { console.log('    (nenhuma)'); return v; }
    for (const x of v) console.log('    ' + JSON.stringify(x));
  } else {
    console.log('    ' + JSON.stringify(v));
  }
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** *Varre TODAS as folhas e devolve quem declara `position` e casa com o alvo.* */
const QUEM_DECLARA = (indice) => `(() => {
  const d = document.querySelector("#source-dialog");
  const form = d && d.querySelector("form");
  if (!form) return "sem form";
  const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
  const el = acoes[${indice}];
  if (!el) return "sem rodape " + ${indice};
  const achados = [];
  const varrer = (regras, folha) => {
    for (let i = 0; i < regras.length; i++) {
      const r = regras[i];
      if (r.cssRules) { varrer(r.cssRules, folha + " > " + (r.conditionText || r.media?.mediaText || "grupo")); continue; }
      if (!r.selectorText || !r.style) continue;
      if (!r.style.getPropertyValue("position")) continue;
      let casa = false;
      try { casa = el.matches(r.selectorText); } catch (e) { continue; }
      if (!casa) continue;
      achados.push({
        folha,
        indice: i,
        selector: r.selectorText.slice(0, 90),
        position: r.style.getPropertyValue("position"),
        especificidade: (() => {
          const s = r.selectorText;
          const ids = (s.match(/#[\\w-]+/g) || []).length;
          const classes = (s.match(/\\.[\\w-]+|\\[[^\\]]+\\]|:(?!:)[\\w-]+/g) || []).length;
          const tags = (s.match(/(^|[\\s>+~,])([a-z][\\w-]*)/g) || []).length;
          return ids + "-" + classes + "-" + tags;
        })(),
      });
    }
  };
  for (const s of document.styleSheets) {
    let nome = (s.href || "(inline)").split("/").pop();
    try { varrer(s.cssRules, nome); } catch (e) { achados.push({ folha: nome, erro: e.name }); }
  }
  return { rodape: (el.textContent || "").trim().slice(0, 26), positionFinal: getComputedStyle(el).position, quemDeclara: achados };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' QUEM POE `sticky` NO RODAPE DO MEIO');
  console.log('='.repeat(96) + '\n');

  await ev(cdp, 'abrir as Preferências', `(async () => {
    const b = document.querySelector("#source-settings");
    if (b) b.click();
    for (let i = 0; i < 25; i++) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (document.querySelector("#source-dialog")?.open) return { aberto: true };
    }
    return { aberto: false };
  })()`);
  await espera(1400);

  const r0 = await ev(cdp, '══ i=0 (o problema)', QUEM_DECLARA(0));
  console.log('');
  const r1 = await ev(cdp, '══ i=1 (o certo)', QUEM_DECLARA(1));
  void r0; void r1;

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
