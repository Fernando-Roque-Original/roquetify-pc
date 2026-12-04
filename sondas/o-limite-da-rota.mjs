/**
 * language: JavaScript (ESM) — pedir mais a' rota descobre faixas novas?
 * file: sondas/o-limite-da-rota.mjs
 *
 * ===========================================================================
 * O PROBLEMA MEDIDO
 * ===========================================================================
 * *Com `limit=12`, a rota devolveu **12 itens — e os 12 ja' estavam no
 * historico**.* ***O filtro recusou-os todos, e a fila ficou vazia.***
 *
 * *A rota e' o `deezerArtistRadio`: **top do artista** + top dos 3 relacionados.
 * *O top e' o que ele mais ouviu — *logo o que ele ja' tem no historico.*
 *
 * A PERGUNTA
 * ==========
 * *Pedir **30** ou **50** descobre faixas **novas**, ou e' o mesmo top repetido?*
 *
 *    se descobre -> a cura e' pedir mais (a opcao C), e basta
 *    se repete   -> precisa tambem de ACEITAR as ja' ouvidas (a opcao B)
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
  } catch (e) { console.log(`  ${etiqueta.padEnd(30)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(30)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 260)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(30)} ${t && t.length > 340 ? t.slice(0, 340) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(98));
  console.log(' PEDIR MAIS DESCOBRE FAIXAS NOVAS?');
  console.log('='.repeat(98) + '\n');

  for (const limite of [12, 30, 50, 100]) {
    console.log(`  ── limit=${limite} ──`);
    await ev(cdp, `  «Djonga» limit=${limite}`, `(async () => {
      const hist = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
      const idsHist = new Set(hist.map((f) => f.id));
      const r = await fetch("/api/music-related?artist=Djonga&limit=${limite}");
      const d = await r.json();
      const itens = d.items || [];
      const novos = itens.filter((i) => !idsHist.has(i.id));
      const artistas = [...new Set(itens.map((i) => i.creator).filter(Boolean))];
      return {
        devolveu: itens.length,
        jaOuvidos: itens.length - novos.length,
        NOVOS: novos.length,
        artistasDistintos: artistas.length,
        amostraDosNovos: novos.slice(0, 5).map((i) => (i.name || "").slice(0, 22) + " · " + (i.creator || "").slice(0, 14)),
      };
    })()`);
  }

  // *e o mesmo para BK', para nao generalizar de um caso*
  console.log('\n  ── e o mesmo para BK\' ──');
  for (const limite of [12, 50]) {
    await ev(cdp, `  «BK'» limit=${limite}`, `(async () => {
      const hist = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
      const idsHist = new Set(hist.map((f) => f.id));
      const r = await fetch("/api/music-related?artist=" + encodeURIComponent("BK'") + "&limit=${limite}");
      const d = await r.json();
      const itens = d.items || [];
      const novos = itens.filter((i) => !idsHist.has(i.id));
      return { devolveu: itens.length, jaOuvidos: itens.length - novos.length, NOVOS: novos.length };
    })()`);
  }

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
