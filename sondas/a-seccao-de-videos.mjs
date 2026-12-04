/**
 * language: JavaScript (ESM) — a secção «Vídeos do YouTube» existe na resposta?
 * file: sondas/a-seccao-de-videos.mjs
 *
 * ===========================================================================
 * A OPCAO C DO OPERADOR
 * ===========================================================================
 * ***«C) primeiro as faixas, e uma seccao «Vídeos do YouTube» no fim — *o mais
 * organizado, e o que o Spotify faz».***
 *
 * *Nao se filtra nada, e nao se olha 'a duracao:*
 *     *os itens do YouTube nascem com `type: "videos"` (`server.mjs`)
 *     *e `videos` e' a ULTIMA chave de `CATEGORY_LABELS` (`src/search.js`)
 *     -> o `sections` os poe numa lista separada, no fim.*
 *
 * O que esta sonda mede:
 *   1. com o botao **desligado**: ha seccao `videos`? quantos itens?
 *   2. com o botao **ligado**:   ha? quantos? e a duracao vem certa?
 *   3. e a **ordem** das seccoes — *`videos` tem de ser a ultima das nao vazias*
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout: ' + method)); } }, 120000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true, timeout: 120000 });
  } catch (e) { console.log(`  ${etiqueta.padEnd(22)} *** ${e.message}`); return null; }
  if (r.exceptionDetails) { console.log(`  ${etiqueta.padEnd(22)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 200)}`); return null; }
  return r.result?.value;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const BUSCAR = (expandida) => `(async () => {
  const url = "/api/music-search?q=" + encodeURIComponent("lofi 3 horas estudo")
    + "&category=all&offset=0&limit=16" + (${expandida} ? "&expandida=1" : "");
  const r = await fetch(url, { headers: { accept: "application/json" } });
  const j = await r.json();
  const secs = j.sections ?? {};
  const nomes = Object.keys(secs);
  return {
    quantasSecoes: nomes.length,
    seccoesComItens: nomes.filter((n) => (secs[n]?.total ?? 0) > 0),
    temVideos: Boolean(secs.videos),
    videosTotal: secs.videos?.total ?? 0,
    videos: (secs.videos?.items ?? []).slice(0, 5).map((i) => ({
      nome: String(i.name ?? "").slice(0, 44),
      dur: i.durationSeconds ?? 0,
      fonte: i.source ?? "?",
    })),
    ultimaSeccaoComItens: nomes.filter((n) => (secs[n]?.total ?? 0) > 0).pop(),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' A SECCAO «Vídeos do YouTube» — opcao C');
  console.log('='.repeat(96) + '\n');

  for (const expandida of [false, true]) {
    console.log(`  ── botão ${expandida ? '***LIGADO***' : 'desligado'} ──`);
    const r = await ev(cdp, '  resultados', BUSCAR(expandida));
    if (!r) continue;
    console.log(`     secoes ................. ${r.quantasSecoes} (com itens: ${r.seccoesComItens.length})`);
    console.log(`     tem a seccao 'videos' ... ${r.temVideos ? '***SIM***' : 'NAO'}  (itens: ***${r.videosTotal}***)`);
    console.log(`     a ULTIMA seccao ......... ${r.ultimaSeccaoComItens}`);
    console.log(`     ordem ................... ${r.seccoesComItens.join(' → ')}`);
    for (const v of r.videos) {
      const seg = Number(v.dur) || 0;
      const dur = seg >= 3600 ? `${(seg / 3600).toFixed(1)} h` : `${Math.round(seg / 60)} min`;
      console.log(`        · ${String(v.nome).padEnd(44)} ***${String(seg).padStart(6)} s*** (${dur}) [${v.fonte}]`);
    }
    console.log('');
    await espera(500);
  }

  console.log('='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
