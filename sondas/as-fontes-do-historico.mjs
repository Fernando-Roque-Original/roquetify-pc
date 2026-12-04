/**
 * language: JavaScript (ESM) — de onde vinham as faixas que estavam a tocar
 * file: sondas/as-fontes-do-historico.mjs
 *
 * ===========================================================================
 * PORQUE ISTO DECIDE A CURA
 * ===========================================================================
 * *MEDIDO no `app.js` (L7956):*
 *
 *     if (isYouTubeTrack() || isSpotifyTrack() || !audioRequest?.isCurrent()) return;
 *     …
 *     talvezPrepararProxima();          // <<< so' corre DEPOIS deste return
 *
 * ***O prefetch da proxima faixa so' corre para o `<audio>` — *Deezer,
 * SoundCloud, Jamendo, Audius.*** *Para o YouTube e o Spotify, **nunca**.*
 *
 * *Logo:*
 *
 *     as faixas eram do DEEZER   -> a A (o prefetch) NAO e' a cura
 *                                   o defeito esta' noutro sitio
 *     as faixas eram do YOUTUBE  -> a A (1 linha) resolve a espera
 *
 * *Esta sonda conta as fontes das 50 reproducoes do historico.* **So' leitura.**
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
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); erro(new Error('timeout')); } }, 25000);
  });
  return { ws, enviar, alvo };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 22000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(38)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(38)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 220)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(38)} ${t && t.length > 240 ? t.slice(0, 240) + '…' : t}`);
  return v;
}

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await new Promise((ok) => setTimeout(ok, 900));

  console.log('='.repeat(94));
  console.log(' AS FONTES DO HISTORICO — so leitura');
  console.log('='.repeat(94) + '\n');

  await ev(cdp, 'as fontes das 50 reproducoes', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const conta = new Map();
    for (const f of h) {
      const s = String(f.source || "(vazio)");
      conta.set(s, (conta.get(s) || 0) + 1);
    }
    return { total: h.length, porFonte: [...conta.entries()].sort((a, b) => b[1] - a[1]) };
  })()`);

  await ev(cdp, 'os rotulos', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const conta = new Map();
    for (const f of h) {
      const s = String(f.sourceLabel || "(vazio)");
      conta.set(s, (conta.get(s) || 0) + 1);
    }
    return [...conta.entries()].sort((a, b) => b[1] - a[1]);
  })()`);

  await ev(cdp, 'o playbackType tambem', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const conta = new Map();
    for (const f of h) {
      const s = String(f.playbackType || "(vazio)");
      conta.set(s, (conta.get(s) || 0) + 1);
    }
    return [...conta.entries()].sort((a, b) => b[1] - a[1]);
  })()`);

  await ev(cdp, 'as 5 PRIMEIRAS, com a fonte de cada', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    return h.slice(0, 5).map((f) => ({ nome: f.name, criador: f.creator, fonte: f.source, rotulo: f.sourceLabel, tipo: f.playbackType, dur: f.durationSeconds }));
  })()`);

  console.log('\n' + '='.repeat(94));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
