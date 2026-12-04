/**
 * language: JavaScript (ESM) — a mesma faixa em duas entradas?
 * file: sondas/a-mesma-faixa-em-duas-entradas.mjs
 *
 * ===========================================================================
 * A HIPOTESE, escrita no proprio codigo desde 27/10
 * ===========================================================================
 * *«a faixa que existe em DUAS entradas do catalogo — uma com arte e outra sem»*
 *
 * *O `arteComHeranca()` resolveu a **arte**. Mas o **`videoId`** nao tem heranca
 * nenhuma — *e e' ele que agora falta.*
 *
 * O QUE SE MEDE
 * =============
 *   1. o `data-item-id` do cartao da Home para «fumaca» e «Me Orienta»
 *   2. o `id` da mesma faixa no **historico**
 *   3. se sao **iguais ou diferentes** — *e se a entrada da Home tem `videoId`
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
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 400 ? t.slice(0, 400) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(98));
  console.log(' A MESMA FAIXA EM DUAS ENTRADAS?');
  console.log('='.repeat(98) + '\n');

  // ---- o historico: o que ele tem ----
  console.log('  1. O HISTORICO');
  await ev(cdp, 'as duas faixas, no historico', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    return h.filter((f) => /fuma|orienta/i.test(f.name || "")).map((f) => ({
      nome: (f.name || "").slice(0, 26),
      id: f.id,
      videoId: f.videoId || "(sem)",
      temArte: Boolean(String(f.artworkUrl || "").trim()),
      remoteId: f.remoteId || "",
    }));
  })()`);

  // ---- a biblioteca: o catalogo tem a mesma faixa? ----
  console.log('\n  2. A BIBLIOTECA / O CATALOGO');
  await ev(cdp, 'as mesmas faixas nas playlists', `(() => {
    const l = JSON.parse(localStorage.getItem("roquetify:playlists") || "[]");
    const out = [];
    for (const p of l) for (const f of (p.faixas || [])) {
      if (/fuma|orienta/i.test(f.name || "")) {
        out.push({
          nome: (f.name || "").slice(0, 26),
          id: f.id,
          videoId: f.videoId || "(sem)",
          temArte: Boolean(String(f.artworkUrl || "").trim()),
          remoteId: f.remoteId || "",
          curtidas: p.nome,
        });
      }
    }
    return out.length ? out : "nao estao nas playlists";
  })()`);

  // ---- a Home: o data-item-id do cartao ----
  console.log('\n  3. O CARTAO DA HOME');
  await ev(cdp, 'ir para a Home', 'location.hash = "#/home"; "ok"');
  await new Promise((ok) => setTimeout(ok, 3200));
  await ev(cdp, 'os data-item-id dos cartoes', `(() => {
    const comId = [...document.querySelectorAll("[data-item-id]")];
    const alvo = comId.filter((el) => /fuma|orienta/i.test(el.innerText || ""));
    return alvo.length
      ? alvo.map((el) => ({ texto: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 30), id: el.dataset.itemId, tag: el.tagName }))
      : { cartoesComId: comId.length, ids: comId.slice(0, 6).map((el) => el.dataset.itemId) };
  })()`);

  // ---- e o veredicto: igual ou diferente? ----
  console.log('\n  4. O VEREDICTO');
  await ev(cdp, 'o id do historico VS o id do cartao', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const noHist = {};
    for (const f of h) if (/fuma|orienta/i.test(f.name || "")) noHist[(f.name || "").slice(0, 20)] = f.id;
    const nosCartoes = [...document.querySelectorAll("[data-item-id]")]
      .filter((el) => /fuma|orienta/i.test(el.innerText || ""))
      .map((el) => ({ texto: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 22), id: el.dataset.itemId }));
    return { historico: noHist, cartoes: nosCartoes, IGUAIS: JSON.stringify(Object.values(noHist)) === JSON.stringify(nosCartoes.map((c) => c.id)) };
  })()`);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
