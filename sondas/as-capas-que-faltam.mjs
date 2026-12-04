/**
 * language: JavaScript (ESM) — as capas que o operador viu brancas
 * file: sondas/as-capas-que-faltam.mjs
 *
 * ===========================================================================
 * O PRINT
 * ===========================================================================
 * *«problemas nas capas dnv»* — *e na imagem, 2 de 4 cartoes mostram o **inicio
 * do nome em letras grandes**:* *«F(» para «fu maça (feat. Iza Sab…)» e «MO»
 * para «Me Orienta (feat. MC…».*
 *
 * ***Isso e' o `aplicarCapa()` a desenhar o FALLBACK das iniciais:*** *a faixa
 * nao tem arte, ou a URL da arte nao responde.*
 *
 * O QUE SE MEDE
 * =============
 *   1. as quatro faixas do print tem `artworkUrl`?
 *   2. as que tem: a URL responde? *(HTTP e bytes)*
 *   3. as que nao tem: de onde e' que o app as poderia buscar?
 *
 * *So' leitura — *nenhum byte e' escrito.*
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

  console.log('='.repeat(98));
  console.log(' AS CAPAS QUE FALTAM — medidas');
  console.log('='.repeat(98) + '\n');

  // ---- 1. as faixas do print, no historico ----
  console.log('  1. AS QUATRO FAIXAS DO PRINT');
  await ev(cdp, 'o que o historico guarda delas', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const alvo = ["fu", "SOLTO", "Quem Chega", "Orienta"];
    const achadas = h.filter((f) => alvo.some((a) => String(f.name || "").toLowerCase().includes(a.toLowerCase())));
    return achadas.slice(0, 6).map((f) => ({
      nome: (f.name || "").slice(0, 30),
      id: (f.id || "").slice(0, 18),
      TEM_ARTE: Boolean(String(f.artworkUrl || "").trim()),
      arte: String(f.artworkUrl || "").slice(0, 52),
      fonte: f.source,
    }));
  })()`);

  // ---- 2. quantas no historico tem arte ----
  await ev(cdp, 'quantas das 50 tem arte', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const comArte = h.filter((f) => String(f.artworkUrl || "").trim());
    return {
      total: h.length,
      comArte: comArte.length,
      semArte: h.length - comArte.length,
      semArteNomes: h.filter((f) => !String(f.artworkUrl || "").trim()).slice(0, 6).map((f) => (f.name || "").slice(0, 26)),
    };
  })()`);

  // ---- 3. as URLs respondem? ----
  await ev(cdp, 'as URLs de arte respondem?', `(async () => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const comArte = h.filter((f) => String(f.artworkUrl || "").trim()).slice(0, 8);
    const out = [];
    for (const f of comArte) {
      const url = f.artworkUrl;
      try {
        const t0 = Date.now();
        const r = await fetch(url, { method: "GET", signal: AbortSignal.timeout(8000) });
        const b = await r.blob();
        out.push({ nome: (f.name || "").slice(0, 20), status: r.status, bytes: b.size, ms: Date.now() - t0 });
      } catch (e) {
        out.push({ nome: (f.name || "").slice(0, 20), erro: (e.name || "") + ": " + String(e.message || "").slice(0, 40) });
      }
    }
    return out;
  })()`);

  // ---- 4. e as que NAO tem arte: a rota de arte dá alguma? ----
  await ev(cdp, 'as sem arte — o videoId pode dar capa?', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const sem = h.filter((f) => !String(f.artworkUrl || "").trim()).slice(0, 6);
    return sem.map((f) => ({
      nome: (f.name || "").slice(0, 24),
      videoId: f.videoId || null,
      remoteId: (f.remoteId || "").slice(0, 20),
      source: f.source,
      camposDeArte: Object.keys(f).filter((k) => /art|image|capa|thumb|cover/i.test(k)),
    }));
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
