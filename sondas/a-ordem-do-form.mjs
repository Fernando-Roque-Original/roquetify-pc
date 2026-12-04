/**
 * language: JavaScript (ESM) — a ORDEM do form: o que vem depois do rodape?
 * file: sondas/a-ordem-do-form.mjs
 *
 * ===========================================================================
 * O OPERADOR
 * ===========================================================================
 * ***«o footer desgruda ao rolar pra cima»*** *— *e o print mostra:*
 *
 *     «Remover chave / Salvar YouTube» ....... no fluxo ✅
 *     «Spotify oficial por link» / «Cole uma faixa…» ... *** cortado ***
 *     ──────────────────────────────────────────
 *     «Abrir no player Spotify» .............. o rodape
 *     ***e por baixo dele, mais um bloco***
 *
 * ***Ou seja: o rodape «Abrir» NAO e' o ultimo filho.***
 *
 * *Um `sticky; bottom: 0` so' e' correcto no ultimo: nos outros, ele cola
 * enquanto rola e **fica para tras** quando o conteudo seguinte sobe.*
 *
 * O que esta sonda faz: **a lista completa dos filhos do `<form>`, na ordem**,
 *   com marca nos `.dialog-actions` — *e a posicao de cada um.*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  const v = r.result?.value;
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1000);

  console.log('='.repeat(96));
  console.log(' A ORDEM DO FORM — o que vem depois do «Abrir no player Spotify»');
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

  // *1. a lista dos filhos, na ordem*
  const filhos = await ev(cdp, 'os filhos do form', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    if (!form) return "sem form";
    return [...form.children].map((el, i) => {
      const cs = getComputedStyle(el);
      return {
        i,
        tag: el.tagName.toLowerCase(),
        classe: (typeof el.className === "string" ? el.className : "").split(" ")[0] || "(sem)",
        eAcao: el.classList.contains("dialog-actions"),
        position: cs.position,
        texto: (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 40),
      };
    });
  })()`);

  if (Array.isArray(filhos)) {
    console.log('  #   tag          classe                    action  position   texto');
    console.log('  ' + '─'.repeat(92));
    for (const f of filhos) {
      const marca = f.eAcao ? ' ***' : '    ';
      console.log(`  ${String(f.i).padStart(2)}  ${f.tag.padEnd(12)} ${f.classe.padEnd(25)}${marca.padEnd(8)}${f.position.padEnd(10)} ${f.texto}`);
    }
    const iAbrir = filhos.findIndex((f) => f.texto.startsWith("Abrir no player"));
    console.log(`\n  ***«Abrir no player Spotify» está no índice ${iAbrir} de ${filhos.length}***`);
    console.log(`  ***depois dele há ${filhos.length - 1 - iAbrir} irmão(s)***`);
    const depois = filhos.slice(iAbrir + 1);
    if (depois.length) {
      console.log('\n  o que vem DEPOIS:');
      for (const f of depois) console.log(`    ${f.i}  ${f.tag}.${f.classe}  «${f.texto}»`);
    }
  }

  // *2. quantos .dialog-actions e qual o ultimo filho*
  await ev(cdp, 'resumo', `(() => {
    const d = document.querySelector("#source-dialog");
    const form = d.querySelector("form");
    const acoes = [...form.querySelectorAll(":scope > .dialog-actions")];
    const ultimoFilho = form.lastElementChild;
    return {
      quantasAcoes: acoes.length,
      textos: acoes.map((el) => (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 28)),
      ultimoFilhoDoForm: ultimoFilho.tagName.toLowerCase() + "." + ((typeof ultimoFilho.className === "string" ? ultimoFilho.className : "").split(" ")[0] || ""),
      eAAcao: ultimoFilho.classList.contains("dialog-actions"),
      quantasDepoisDaUltimaAcao: (() => {
        const a = acoes[acoes.length - 1];
        const idx = [...form.children].indexOf(a);
        return form.children.length - 1 - idx;
      })(),
    };
  })()`).then((v) => { if (v) console.log('\n  ' + JSON.stringify(v, null, 0)); });

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
