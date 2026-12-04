/**
 * language: JavaScript (ESM) — cada faixa baixada diz O QUE foi gravado
 * file: sondas/as-marcas-de-cada-faixa.mjs
 *
 * ===========================================================================
 * A PROVA SEM PRECISAR DE FAIXAS NOVAS
 * ===========================================================================
 * *A sonda anterior parou em «sem faixa por baixar» — *a biblioteca tem uma
 * faixa, e esta' baixada.*
 *
 * ***Mas as duas marcas da interface sao a leitura directa do que o app gravou:***
 *
 *     .marca-do-download--nuvem  ->  «cache»  (o `offlineAudio.save` correu)
 *     .marca-do-download--local  ->  «local»  (o `gravarArquivoDeDownload` correu)
 *
 * *Logo, para provar o efeito de cada modo basta **ler as marcas** — *sem
 * baixar nada de novo:*
 *
 *     uma faixa com «cache» e SEM «local»  ->  o modo «só no cache» funcionou
 *     uma faixa com «local» e SEM «cache»  ->  o modo «só no local» funcionou
 *
 * *Esta sonda lista **todas** as faixas com marcas, na biblioteca e no historico,
 * e diz o que cada uma tem.*
 */

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(34)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(34)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(34)} ${t && t.length > 600 ? t.slice(0, 600) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *Le^ **todas** as linhas que tenham alguma marca de download, em qualquer lista.*
 *
 * *Devolve, por faixa: o nome, se tem «cache», se tem «local».*
 */
const AS_MARCAS = `(() => {
  const linhas = [...document.querySelectorAll(".library-row, .track-row, li, article")];
  const out = [];
  for (const l of linhas) {
    const cache = l.querySelector(".marca-do-download--nuvem");
    const local = l.querySelector(".marca-do-download--local");
    if (!cache && !local) continue;
    const nome = ((l.querySelector("strong, .library-row-copy strong, .track-copy strong") || {}).textContent || "")
      .trim().slice(0, 30);
    out.push({ nome: nome || "(sem nome)", cache: Boolean(cache), local: Boolean(local) });
  }
  return out;
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' AS MARCAS DE CADA FAIXA — o que o app gravou, faixa a faixa');
  console.log('='.repeat(96) + '\n');

  const tudo = {};
  for (const [hash, nome] of [['#/library', 'Biblioteca'], ['#/history', 'Recentes']]) {
    await ev(cdp, `ir para ${nome}`, `location.hash = ${JSON.stringify(hash)}; "ok"`);
    await espera(2800);
    const marcas = await ev(cdp, nome, AS_MARCAS);
    tudo[nome] = Array.isArray(marcas) ? marcas : [];
    for (const m of tudo[nome]) {
      console.log(`    · ${m.nome.padEnd(32)} cache=${m.cache ? 'SIM' : 'nao'}  local=${m.local ? 'SIM' : 'nao'}`);
    }
  }

  // ---- o veredicto ----
  const todas = [...(tudo['Biblioteca'] || []), ...(tudo['Recentes'] || [])];
  const soCache = todas.filter((m) => m.cache && !m.local);
  const soLocal = todas.filter((m) => m.local && !m.cache);
  const ambos = todas.filter((m) => m.cache && m.local);

  console.log('\n' + '='.repeat(96));
  console.log(' O VEREDICTO');
  console.log('='.repeat(96));
  console.log(`  faixas com marca ................. ${todas.length}`);
  console.log(`  *** só no cache (cache, sem local) ... ${soCache.length} *** ${soCache.length ? '<<< o modo «cache» funciona' : ''}`);
  console.log(`  *** só no local (local, sem cache) ... ${soLocal.length} *** ${soLocal.length ? '<<< o modo «local» funciona' : ''}`);
  console.log(`  os dois .......................... ${ambos.length}  ${ambos.length ? '<<< o modo «ambos»' : ''}`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
