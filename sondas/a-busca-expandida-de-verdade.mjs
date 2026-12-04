/**
 * language: JavaScript (ESM) — a BUSCA REAL, com o botao ligado e desligado
 * file: sondas/a-busca-expandida-de-verdade.mjs
 *
 * ===========================================================================
 * O QUE A SONDA ANTERIOR NAO PROVOU
 * ===========================================================================
 * *Ela provou o **botao** (cor, estado, contraste).* *Nao provou a **busca**.*
 *
 * ***E a busca real depende da chave da YouTube Data API** — *o `server.mjs` so'
 * poe o provedor `youtube` na lista quando `youtubeKeyFor(request)` devolve algo:*
 *
 *     if (youtubeKey && offset === 0) tasks.push(runProvider("youtube", …))
 *
 * O que esta sonda faz, **sem depender do botao** (chama a rota a' mao):
 *   1. `/api/music-search?q=…` .......... a busca de hoje
 *   2. `/api/music-search?q=…&expandida=1`  a expandida
 *   3. compara: mesmo `total`? o provedor `youtube` aparece? quantos itens?
 *   4. e mostra os **títulos** dos 5 primeiros de cada, com a duração
 *
 * *Assim ve-se, em texto, se a busca expandida traz o que as imagens do operador
 * mostram: «1 hora de lofi brasileiro», «2:17:57», «28 capítulos».*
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

const BUSCAR = (q, expandida) => `(async () => {
  const chave = String(localStorage.getItem("roquetify:youtube-key") ?? "").replace(/^"|"$/g, "");
  const url = "/api/music-search?q=" + encodeURIComponent(${JSON.stringify(q)})
    + "&category=all&offset=0&limit=16" + (${expandida} ? "&expandida=1" : "");
  const r = await fetch(url, { headers: { accept: "application/json", ...(chave ? { "x-roquetify-youtube-key": chave } : {}) } });
  const j = await r.json();
  const itens = (j.items ?? j.sections?.tracks?.items ?? []).slice(0, 6);
  return {
    status: r.status,
    total: j.total ?? null,
    providers: (j.providers ?? []).map((p) => p.id + (p.ok ? "✅" : "❌")),
    temProvedorYoutube: (j.providers ?? []).some((p) => p.id === "youtube" && p.ok),
    quantidade: (j.items ?? j.sections?.tracks?.items ?? []).length,
    primeiros: itens.map((i) => ({
      nome: String(i.name ?? "").slice(0, 52),
      fonte: i.source ?? i.catalogSource ?? "?",
      dur: i.duration ?? i.durationSeconds ?? null,
    })),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' A BUSCA EXPANDIDA, DE VERDADE');
  console.log('='.repeat(98) + '\n');

  const chave = await ev(cdp, '0. a chave do YouTube', `(() => { const v = localStorage.getItem("roquetify:youtube-key"); return v ? "*** guardada (" + String(v).length + " chars) ***" : "*** NAO guardada ***"; })()`);
  void chave;

  for (const q of ['lofi para estudar brasil', 'lofi 3 horas estudo']) {
    console.log(`\n  ══════════ «${q}» ══════════`);

    for (const expandida of [false, true]) {
      const nome = expandida ? 'LIGADA' : 'desligada';
      const r = await ev(cdp, `  ${nome}`, BUSCAR(q, expandida));
      if (!r) continue;
      console.log(`     status=${r.status}  total=${r.total}  itens=${r.quantidade}  provedor youtube=${r.temProvedorYoutube ? '*** SIM ***' : 'NAO'}`);
      console.log(`     provedores: ${r.providers.join(' · ').slice(0, 150)}`);
      for (const i of r.primeiros) {
        console.log(`        · ${String(i.nome).padEnd(52)} [${i.fonte}] ${i.dur ?? '?'}`);
      }
      await espera(400);
    }
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
