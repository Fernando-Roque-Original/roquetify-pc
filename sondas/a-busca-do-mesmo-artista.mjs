/**
 * language: JavaScript (ESM) — a BUSCA do mesmo artista devolve o quê?
 * file: sondas/a-busca-do-mesmo-artista.mjs
 *
 * ===========================================================================
 * A PERGUNTA, e porque se mede antes de construir
 * ===========================================================================
 * *O operador:* ***«ao terminar a fila e nao ter mais nenhuma, ao clicarmos em
 * proxima musica ou ela acabar, nao se procura mais musicas».***
 *
 * *O `autoplay` esta' LIGADO (medido).* *O `queue-continuation` tambem existe:*
 *
 *     search(seed.creator, { category: 'tracks', limit: 20 })
 *       -> .find(it => … && normalize(it.creator) === normalize(seed.creator))
 *
 * *Tres sitios onde isto morre, e **nao sei qual e'**:*
 *
 *     (1) a busca devolve poucos itens, ou sem `streamUrl`
 *     (2) a comparacao `===` e' EXACTA — *«Djonga feat. X» != «Djonga»*
 *     (3) o prefetch nao dispara, e o `start` cai no timeout
 *
 * ***Esta sonda chama o MESMO `RemoteMusicService` do app, com os mesmos
 * argumentos, e conta tudo.*** *Leitura de rede, nada escrito.*
 *
 * *Sem interpolação de template: a normalização vai LITERAL no código avaliado,
 * porque misturar `${{...}}` com regex partia a sintaxe (e partiu duas vezes).*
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(36)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(36)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 250)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(36)} ${t && t.length > 220 ? t.slice(0, 220) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

/**
 * *O corpo da medição, **numa string crua** — *sem `$` e sem crase dentro, para
 * nao haver interpolação nenhuma excepto o nome do artista, que entra como
 * argumento.*
 */
const MEDIR = [
  'async (artista) => {',
  '  const norm = (v) => String(v ?? "").normalize("NFD").replace(/[\\u0300-\\u036f]/g, "")',
  '    .replace(/[\\u2019\\u00b4]/g, "").toLowerCase()',
  '    .replace(/[^\\p{L}\\p{N}]+/gu, " ").trim();',
  '  let svc = null;',
  '  try {',
  '    const m = await import("./src/search.js");',
  '    const Classe = m.RemoteMusicService;',
  '    if (typeof Classe !== "function") return { erro: "sem RemoteMusicService" };',
  '    svc = new Classe({ youtubeKey: () => localStorage.getItem("roquetify:youtube-key") ?? "" });',
  '  } catch (e) { return { erro: "import: " + e.message }; }',
  '  const t0 = Date.now();',
  '  let res = null;',
  '  try { res = await svc.search(artista, { category: "tracks", limit: 20 }, null); }',
  '  catch (e) { return { erro: "search: " + e.message }; }',
  '  const ms = Date.now() - t0;',
  '  const itens = res?.items ?? [];',
  '  const comUrl = itens.filter((i) => i?.streamUrl);',
  '  const semLive = comUrl.filter((i) => !i.isLive && (!i.type || i.type === "tracks"));',
  '  const exatos = semLive.filter((i) => norm(i.creator) === norm(artista));',
  '  return {',
  '    ms: ms,',
  '    devolveu: itens.length,',
  '    comStreamUrl: comUrl.length,',
  '    semLiveEPrevew: semLive.length,',
  '    PASSAM_NO_FILTRO_EXATO: exatos.length,',
  '    primeirosCriadores: semLive.slice(0, 6).map((i) => i.creator),',
  '  };',
  '}',
].join('\n');

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(900);

  console.log('='.repeat(94));
  console.log(' A BUSCA DO MESMO ARTISTA — o que devolve, e o que passa no filtro');
  console.log('='.repeat(94) + '\n');

  const artistas = await ev(cdp, 'os artistas mais ouvidos', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const conta = new Map();
    for (const f of h) {
      const c = String(f.creator || "").trim();
      if (c) conta.set(c, (conta.get(c) || 0) + 1);
    }
    return [...conta.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([nome, n]) => ({ nome, n }));
  })()`);

  if (!artistas?.length) { console.log('  sem historico'); try { cdp.ws.close(); } catch { /* ok */ } return; }

  for (const a of artistas) {
    console.log(`\n  ── «${a.nome}» (${a.n} reproducoes) ──`);
    await ev(cdp, '  a busca + o filtro', `(${MEDIR})(${JSON.stringify(a.nome)})`);
  }

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
