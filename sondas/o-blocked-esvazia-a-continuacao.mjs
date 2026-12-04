/**
 * language: JavaScript (ESM) — o `blocked` esvazia o resultado?
 * file: sondas/o-blocked-esvazia-a-continuacao.mjs
 *
 * ===========================================================================
 * A HIPOTESE H2, e porque e' a mais forte
 * ===========================================================================
 * *O `queue-continuation` exclui, antes de escolher:*
 *
 *     const blocked = new Set([seed.id, ...excluded.map((item) => item.id)]);
 *
 * *E o `app.js` passa `[...queueTracks, ...readPlaybackHistory().slice(0, 30)]`
 * — ***trinta reproducoes recentes***, mais a fila inteira.*
 *
 * *MEDIDO: a busca do «Djonga» devolve **107** itens e **42** passam no filtro
 * exacto.* *A pergunta agora e': **quantos desses 42 sobrevivem ao `blocked`?***
 *
 * *Se a resposta for **zero**, o defeito esta' aqui — *e nenhuma cascata de
 * «mesmo artista / mesma playlist / mesmo album» o resolve, porque **todos**
 * esses passariam pelo mesmo `blocked`.*
 *
 * ***So' leitura:*** *chama o `search` e aplica o MESMO filtro do modulo.*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 45000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 250)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 250 ? t.slice(0, 250) + '…' : t}`);
  return v;
}

/**
 * *O corpo da medicao, numa string crua — sem `$` nem crase dentro.*
 * *Reproduz o filtro do `queue-continuation.mjs` **e** o `blocked` do `app.js`.*
 */
const MEDIR = [
  'async (artista) => {',
  '  const norm = (v) => String(v ?? "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")',
  '    .replace(/[\\u2019\\u00b4]/g, "").toLowerCase()',
  '    .replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();',
  '',
  '  let svc = null;',
  '  try {',
  '    const m = await import("./src/search.js");',
  '    svc = new m.RemoteMusicService({ youtubeKey: () => localStorage.getItem("roquetify:youtube-key") ?? "" });',
  '  } catch (e) { return { erro: "import: " + e.message }; }',
  '',
  '  const hist = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");',
  '  const fila = JSON.parse(localStorage.getItem("roquetify:playlist-queue") || "[]");',
  '  const idsHist = hist.slice(0, 30).map((f) => f.id);',
  '  const idsFila = Array.isArray(fila) ? fila.map((f) => f.id) : [];',
  '  const excluidos = [...idsFila, ...idsHist];',
  '',
  '  let res = null;',
  '  try { res = await svc.search(artista, { category: "tracks", limit: 20 }, null); }',
  '  catch (e) { return { erro: "search: " + e.message }; }',
  '  const itens = res?.items ?? [];',
  '',
  '  const validos = itens.filter((i) => i?.streamUrl && !i.unavailable && !i.isLive',
  '    && (!i.type || i.type === "tracks")',
  '    && !["preview", "partial", "live"].includes(i.playbackScope)',
  '    && !(Number(i.previewSeconds) > 0 || Number(i.truncatedAt) > 0)',
  '    && norm(i.creator) === norm(artista));',
  '',
  '  const blocked = new Set([...excluidos]);',
  '  const sobrevivem = validos.filter((i) => !blocked.has(i.id));',
  '  const quantosBloqueados = validos.filter((i) => blocked.has(i.id)).length;',
  '',
  '  return {',
  '    devolveu: itens.length,',
  '    validosDoArtista: validos.length,',
  '    bloqueadosPeloHistorico: quantosBloqueados,',
  '    SOBREVIVEM: sobrevivem.length,',
  '    aEscolhaSeria: sobrevivem[0] ? { nome: sobrevivem[0].name, criador: sobrevivem[0].creator } : "*** NENHUMA ***",',
  '    exclusoes: excluidos.length,',
  '    dosQuaisDaFila: idsFila.length,',
  '  };',
  '}',
].join('\n');

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(94));
  console.log(' O `blocked` ESVAZIA O RESULTADO? — so leitura');
  console.log('='.repeat(94) + '\n');

  const artistas = await ev(cdp, 'os artistas do historico', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const conta = new Map();
    for (const f of h) {
      const c = String(f.creator || "").trim();
      if (c) conta.set(c, (conta.get(c) || 0) + 1);
    }
    return [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([nome, n]) => ({ nome: nome, n: n }));
  })()`);

  if (!artistas?.length) { console.log('  sem historico'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  for (const a of artistas) {
    console.log(`\n  ── «${a.nome}» (${a.n} reproducoes) ──`);
    await ev(cdp, '  a busca + o blocked', `(${MEDIR})(${JSON.stringify(a.nome)})`);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
