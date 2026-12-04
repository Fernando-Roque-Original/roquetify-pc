/**
 * language: JavaScript (ESM) — onde o CSSOM pára, e porquê
 * file: sondas/onde-o-cssom-para.mjs
 *
 * ===========================================================================
 * O QUE SE SABE
 * ===========================================================================
 *     o servidor serve `styles.css` com ***633.834 bytes***
 *     e o ficheiro tem as marcas novas (`.track-row > *`, `flex-wrap: wrap`)
 *     *mas* `document.styleSheets[].cssRules` soma ***149 regras***, e o
 *     ficheiro tem ***1041***
 *
 * ***Um CSSOM que para a meio é a assinatura de uma REGRA INVÁLIDA:*** *o
 * browser descarta a regra e **tudo o que vem depois**.*
 *
 * *Logo as minhas correcções de hoje entraram no ficheiro e foram **jogadas
 * fora pelo browser** — *e eu estive a medir o layout antigo sem saber.*
 *
 * ---------------------------------------------------------------------------
 * O QUE ESTA SONDA FAZ
 * ---------------------------------------------------------------------------
 *   1. lê `cssRules` da folha que interessa e diz **quantas** são
 *   2. imprime as **últimas** que entraram — *a próxima, no ficheiro, é a culpada*
 *   3. e conta as regras por **texto** no ficheiro servido, para comparar
 */

async function conectar() {
  const lista = await fetch('http://127.0.0.1:9222/json/list').then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')[0];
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 60000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  const r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 60000 });
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(20)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 150)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar();
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await espera(600);

  console.log('='.repeat(96));
  console.log(' ONDE O CSSOM PÁRA');
  console.log('='.repeat(96) + '\n');

  const resumo = await ev(cdp, 'as folhas', `(() => {
    return [...document.styleSheets].map((f, i) => {
      let n = null, erro = null;
      try { n = f.cssRules ? f.cssRules.length : null; } catch (e) { erro = String(e).slice(0, 80); }
      return { i, href: (f.href || "(inline)").slice(-40), regras: n, erro };
    });
  })()`);
  console.log('  ' + JSON.stringify(resumo, null, 1).replace(/\n/g, '\n  '));

  console.log('\n  ── as ÚLTIMAS regras que entraram ──');
  const ultimas = await ev(cdp, 'as últimas', `(() => {
    let folha = null;
    for (const f of document.styleSheets) {
      if ((f.href || "").includes("styles.css")) { folha = f; break; }
    }
    if (!folha) return "sem styles.css";
    let lista;
    try { lista = folha.cssRules; } catch (e) { return "cssRules bloqueado: " + String(e).slice(0, 80); }
    const nomes = [...lista].map((r, i) => {
      const sel = r.selectorText || (r.cssText ? r.cssText.split("{")[0].trim().slice(0, 60) : "?");
      return i + ". " + sel;
    });
    return { total: lista.length, ultimas: nomes.slice(-12) };
  })()`);
  console.log('  ' + JSON.stringify(ultimas, null, 1).replace(/\n/g, '\n  '));

  // *o ficheiro servido, contado por texto*
  console.log('\n  ── o ficheiro servido, contado por texto ──');
  const ficheiro = await ev(cdp, 'o ficheiro', `(async () => {
    const r = await fetch("/styles.css", { cache: "no-store" });
    const t = await r.text();
    const semComentarios = t.replace(/\\/\\*[\\s\\S]*?\\*\\//g, "");
    // contagem grosseira: cada chave de topo e uma regra
    // (nada de crases nos comentarios — eles vivem dentro de uma template string)
    const regrasTexto = (semComentarios.match(/\\{/g) || []).length;
    return { bytes: t.length, chaves: regrasTexto, temMarca: t.includes(".track-row > *"), temWrap: t.includes("row-gap") };
  })()`);
  console.log('  ' + JSON.stringify(ficheiro));

  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
