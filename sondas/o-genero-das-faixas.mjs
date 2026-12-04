/**
 * language: JavaScript (ESM) — o app tem o GENERO das faixas?
 * file: sondas/o-genero-das-faixas.mjs
 *
 * ===========================================================================
 * A DEFINICAO DO OPERADOR
 * ===========================================================================
 * » ***«similares = musicas do mesmo genero musical»***
 *
 * *Antes de prometer qualquer coisa, preciso de saber se o **género** existe
 * sequer nos dados que o app já tem.*
 *
 * ONDE PROCURO
 * ============
 *   1. no **histórico** (50 reproducoes) — *o campo `tags` tem genero?*
 *   2. nas **145 faixas** das playlists — *o mesmo*
 *   3. e nas secções de genero do **catalogo local** (`data.js`)
 *
 * ***Se nao houver genero em lado nenhum, «similares» exige ir busca-lo aos
 * provedores — *e isso e' outra obra, nao uma correccao.***
 *
 * *So' leitura.*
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
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 330 ? t.slice(0, 330) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(96));
  console.log(' O GENERO DAS FAIXAS — existe algures?');
  console.log('='.repeat(96) + '\n');

  // ---- 1. O HISTORICO ----
  console.log('  1. NO HISTORICO (50 reproducoes)');
  await ev(cdp, 'os campos de UMA entrada', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    if (!h.length) return "vazio";
    return { campos: Object.keys(h[0]), entrada: { nome: h[0].name, criador: h[0].creator, tags: h[0].tags, album: h[0].albumName } };
  })()`);

  await ev(cdp, 'quantas tem TAGS nao vazias', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const comTags = h.filter((f) => Array.isArray(f.tags) ? f.tags.length : Boolean(f.tags));
    const exemplos = comTags.slice(0, 5).map((f) => ({ nome: (f.name || "").slice(0, 22), tags: f.tags }));
    return { total: h.length, comTags: comTags.length, exemplos };
  })()`);

  await ev(cdp, 'ha algum campo de GENERO?', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    if (!h.length) return "vazio";
    const campos = new Set();
    for (const f of h) for (const k of Object.keys(f)) if (/gener|genre|estilo|style|mood|categoria/i.test(k)) campos.add(k);
    return campos.size ? [...campos] : "*** NENHUM campo de genero ***";
  })()`);

  // ---- 2. AS PLAYLISTS ----
  console.log('\n  2. NAS 145 FAIXAS DAS PLAYLISTS');
  await ev(cdp, 'os campos de UMA faixa', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    for (const p of l) for (const f of (p.faixas || [])) return { campos: Object.keys(f), nome: f.name, tags: f.tags };
    return "nenhuma faixa";
  })()`);

  await ev(cdp, 'quantas faixas ha, e quantas tem genero', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    let total = 0, comGen = 0, comTags = 0;
    const exemplos = [];
    for (const p of l) for (const f of (p.faixas || [])) {
      total++;
      const chaves = Object.keys(f);
      if (chaves.some((k) => /gener|genre|estilo/i.test(k))) comGen++;
      if (f.tags && (Array.isArray(f.tags) ? f.tags.length : true)) { comTags++; if (exemplos.length < 4) exemplos.push({ nome: (f.name || "").slice(0, 20), tags: f.tags }); }
    }
    return { total, comCampoDeGenero: comGen, comTags, exemplos };
  })()`);

  // ---- 3. O CATALOGO LOCAL ----
  console.log('\n  3. NO CATALOGO LOCAL (data.js)');
  await ev(cdp, 'as chaves do catalogo', `(async () => {
    try {
      const m = await import("./src/data.js");
      const c = m.catalog;
      if (!c) return { erro: "sem catalog" };
      return { chaves: Object.keys(c), amostra: Object.keys(c).slice(0, 10) };
    } catch (e) { return { erro: e.message }; }
  })()`);

  // ---- 4. O QUE O SEARCH DEVOLVE ----
  console.log('\n  4. O QUE A BUSCA DEVOLVE (tem genero?)');
  await ev(cdp, 'um item da busca, com todos os campos', `(async () => {
    try {
      const m = await import("./src/search.js");
      const svc = new m.RemoteMusicService({ youtubeKey: () => localStorage.getItem("roquetify:youtube-key") ?? "" });
      const r = await svc.search("Djonga", { category: "tracks", limit: 5 }, null);
      const it = (r?.items ?? [])[0];
      if (!it) return { erro: "sem itens" };
      const campos = Object.keys(it);
      const genero = campos.filter((k) => /gener|genre|estilo|style|mood|categoria/i.test(k));
      return { campos: campos, camposDeGenero: genero.length ? genero : "*** NENHUM ***", exemplo: { nome: it.name, criador: it.creator, tags: it.tags, genre: it.genre } };
    } catch (e) { return { erro: e.message }; }
  })()`);

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
