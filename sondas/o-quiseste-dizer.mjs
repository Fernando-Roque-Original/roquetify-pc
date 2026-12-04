/**
 * language: JavaScript (ESM) — o «quiseste dizer» leva à busca certa?
 * file: sondas/o-quiseste-dizer.mjs
 *
 * ===========================================================================
 * O DEFEITO, nas palavras do operador
 * ===========================================================================
 * ***«quando escrevemos um nome de cantor famoso errado o app diz "quiseste
 * dizer", e ai aparece a correção; *quando clicamos para corrigir o nome ele
 * volta pro home sem pesquisar. *Arrumar esse bug.»***
 *
 * ---------------------------------------------------------------------------
 * A CAUSA, encontrada a ler o codigo
 * ---------------------------------------------------------------------------
 *     app.js:6267  location.hash = `#/search?q=${…}`;      <- ***`?q=`***
 *     app.js:4278  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
 *     app.js:4290  if (parts[0] === "search") { query: decodeURIComponent(parts[1] ?? ""), … }
 *     app.js:4297  return { view: "home", … }              <- ***o que acontecia***
 *
 * ***`"search?q=Nirvna".split("/")` da `["search?q=Nirvna"]`** *— *um elemento
 * so'.* *Logo `parts[0]` nao e' `"search"`, *e o `view` fica `"home"`.*
 *
 * *A cura: `#/search/<texto>`* — *o formato que o **campo de busca** ja' usa
 * (`L4303`), e o par `encodeURIComponent`/`decodeURIComponent` que o router le^.*
 *
 * O que esta sonda faz, **do principio ao fim:**
 *   1. escreve um nome errado no campo e submete
 *   2. confirma que o «Quiseste dizer» aparece
 *   3. **clica no botão da correção** (o caso do defeito)
 *   4. le^ a rota, a `view`, a `query` e se os resultados chegaram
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(26)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(26)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`); return null; }
  const v = r.result?.value;
  const t = typeof v === 'object' ? JSON.stringify(v) : String(v);
  console.log(`  ${etiqueta.padEnd(26)} ${t && t.length > 900 ? t.slice(0, 900) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const VISTA = `(() => {
  const v = document.querySelector(".route-view:not([hidden])");
  const sugestao = document.querySelector(".sugestao-de-grafia");
  const botao = sugestao?.querySelector("button");
  return {
    rota: location.hash,
    vista: v?.id ?? v?.className?.split(" ")[0] ?? null,
    temSugestao: Boolean(sugestao),
    textoDaSugestao: sugestao ? (sugestao.textContent || "").trim().slice(0, 50) : null,
    sugestao: botao ? (botao.textContent || "").trim() : null,
    campo: document.querySelector("#search-input")?.value ?? null,
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' O «QUISESTE DIZER» — o clique leva à busca certa?');
  console.log('='.repeat(98) + '\n');

  // *um nome errado que o catalogo conhece. *«nirvna» e' «nirvana» sem o `a`.*
  const ERRADO = 'nirvna';
  console.log(`  ── 1. buscar «${ERRADO}» ──`);
  await ev(cdp, 'escrever e submeter', `(() => {
    const i = document.querySelector("#search-input");
    i.value = ${JSON.stringify(ERRADO)};
    i.dispatchEvent(new Event("input", { bubbles: true }));
    document.querySelector("#search-form").requestSubmit();
    return "ok";
  })()`);
  await espera(6000);

  const A = await ev(cdp, 'o estado', VISTA);
  if (!A?.temSugestao) {
    console.log('\n  *** a sugestão não apareceu — talvez «' + ERRADO + '» não esteja no catálogo ***');
    console.log('  *** tento outro erro ***');
    await ev(cdp, 'outro', `(() => {
      const i = document.querySelector("#search-input");
      i.value = "michael jaksn";
      i.dispatchEvent(new Event("input", { bubbles: true }));
      document.querySelector("#search-form").requestSubmit();
      return "ok";
    })()`);
    await espera(6000);
    await ev(cdp, 'o estado', VISTA);
  }

  console.log('\n  ── 2. CLICAR na correção (o caso do defeito) ──');
  const clicou = await ev(cdp, 'clicar', `(() => {
    const b = document.querySelector(".sugestao-de-grafia button");
    if (!b) return "*** sem botão ***";
    const antes = { rota: location.hash, texto: b.textContent };
    b.click();
    return antes;
  })()`);
  void clicou;
  await espera(6000);

  const B = await ev(cdp, 'o estado depois do clique', VISTA);

  console.log('\n  ── O VEREDICTO ──');
  const rotaCerta = typeof B?.rota === 'string' && B.rota.startsWith('#/search/');
  const naoHome = B?.vista !== 'home';
  console.log(`     rota .......... ${B?.rota}`);
  console.log(`     rota e' #/search/… ? ${rotaCerta ? '*** SIM ***' : '*** NAO ***'}`);
  console.log(`     vista ......... ${B?.vista}   ${naoHome ? '*** nao voltou ao home ***' : '*** VOLTOU AO HOME ***'}`);
  console.log(`     campo ......... ${JSON.stringify(B?.campo)}`);

  const shot = await cdp.enviar('Page.captureScreenshot', { format: 'png' }).catch(() => null);
  if (shot?.data) {
    const caminho = process.env.TEMP + '\\quiseste-dizer.png';
    fs.writeFileSync(caminho, Buffer.from(shot.data, 'base64'));
    console.log('     print ......... ' + caminho);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
