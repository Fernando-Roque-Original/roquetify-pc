/**
 * language: JavaScript (ESM) — as capas que faltavam, agora com arte
 * file: sondas/as-capas-consertadas.mjs
 *
 * ===========================================================================
 * A CURA, e o que se prova
 * ===========================================================================
 * *As 4 sem arte eram todas do `youtube-music`, e tinham `videoId` guardado.*
 * *O `aplicarCapa()` passou a usar `https://i.ytimg.com/vi/<id>/mqdefault.jpg`
 * quando nao ha' `artworkUrl`.*
 *
 * O que se mede:
 *   1. as 4 faixas ainda tem o `artworkUrl` vazio? *(o dado nao mudou — a cura
 *      e' no desenho)*
 *   2. os `<img>` na biblioteca **carregaram**? *(`naturalWidth > 0`)*
 *   3. quantos cartoes ainda mostram o `.art-fallback` *(as iniciais)*
 */

import fs from 'node:fs';

const SAIDA = 'C:/Users/ferna/Desktop/03 - Projetos e Código/Roquetify/APP/backups/analise-visual';

async function conectar(porta) {
  const lista = await fetch(`http://127.0.0.1:${porta}/json/list`).then((r) => r.json());
  const alvo = lista.filter((t) => t.type === 'page')
    .find((p) => (p.url || '').includes('41730') || (p.url || '').includes('4173'));
  if (!alvo) throw new Error('sem pagina');
  const ws = new WebSocket(alvo.webSocketDebuggerUrl);
  await new Promise((ok, e) => { ws.onopen = ok; ws.onerror = e; });
  let seq = 0;
  const pend = new Map();
  const eventos = [];
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.exceptionThrown') {
      eventos.push(String(m.params.exceptionDetails?.exception?.description || '').split('\n')[0].slice(0, 180));
    }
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
  return { ws, enviar, alvo, eventos };
}

async function ev(cdp, etiqueta, expr) {
  let r;
  try {
    r = await cdp.enviar('Runtime.evaluate', {
      expression: expr, returnByValue: true, awaitPromise: true, timeout: 40000,
    });
  } catch (e) { console.log(`  ${etiqueta.padEnd(42)} *** CDP: ${e.message}`); return null; }
  if (r.exceptionDetails) {
    console.log(`  ${etiqueta.padEnd(42)} *** EXC: ${String(r.exceptionDetails.exception?.description || '').slice(0, 240)}`);
    return null;
  }
  const v = r.result?.value;
  const t = JSON.stringify(v);
  console.log(`  ${etiqueta.padEnd(42)} ${t && t.length > 320 ? t.slice(0, 320) + '…' : t}`);
  return v;
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Page.enable');
  await cdp.enviar('Runtime.enable');
  await cdp.enviar('Emulation.setFocusEmulationEnabled', { enabled: true });
  await espera(1200);

  console.log('='.repeat(98));
  console.log(' AS CAPAS QUE FALTAVAM — consertadas?');
  console.log('='.repeat(98) + '\n');

  // ---- 1. os dados (nao mudam) ----
  await ev(cdp, '1. as 4 sem arte continuam sem arte no DADO?', `(() => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const sem = h.filter((f) => !String(f.artworkUrl || "").trim());
    return { semArte: sem.length, nomes: sem.map((f) => (f.name || "").slice(0, 24) + " [videoId " + (f.videoId || "—") + "]") };
  })()`);

  // ---- 2. o DESENHO: a biblioteca ----
  await ev(cdp, 'ir para a biblioteca', 'location.hash = "#/library"');
  await espera(2500);

  const desenho = await ev(cdp, '2. as imagens CARREGARAM?', `(() => {
    const imgs = [...document.querySelectorAll("#library-content img, .playlist-card img, .card img")];
    const carregadas = imgs.filter((i) => i.naturalWidth > 0);
    const falhadas = imgs.filter((i) => i.complete && i.naturalWidth === 0);
    const fallbacks = [...document.querySelectorAll(".art-fallback")];
    return {
      imagensNoDom: imgs.length,
      CARREGADAS: carregadas.length,
      falhadas: falhadas.length,
      amostraFalhadas: falhadas.slice(0, 4).map((i) => (i.src || "").slice(-46)),
      ***iniciais***: 0,
    };
  })()`.replace('***iniciais***: 0', 'cartoesComIniciais: fallbacks.length'));
  void desenho;

  // ---- 3. e a capa por videoId responde de facto? ----
  await ev(cdp, '3. uma URL de videoId, no browser', `(async () => {
    const h = JSON.parse(localStorage.getItem("roquetify:playback-history") || "[]");
    const alvo = h.find((f) => !String(f.artworkUrl || "").trim() && String(f.videoId || "").trim());
    if (!alvo) return "nenhuma sem arte com videoId";
    const url = "https://i.ytimg.com/vi/" + alvo.videoId + "/mqdefault.jpg";
    const r = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const b = await r.blob();
    return { faixa: (alvo.name || "").slice(0, 22), videoId: alvo.videoId, status: r.status, bytes: b.size, tipo: b.type };
  })()`);

  // ---- 4. o print ----
  console.log('\n     print ..... ' + await (async () => {
    const s = await cdp.enviar('Page.captureScreenshot', { format: 'png' });
    const p = `${SAIDA}/CAPAS-CONSERTADAS.png`;
    fs.writeFileSync(p, Buffer.from(s.data, 'base64'));
    return p;
  })());

  console.log('\n  --- excepcoes ---');
  if (!cdp.eventos.length) console.log('    (nada)');
  for (const e of cdp.eventos) console.log('    ' + e);

  console.log('\n' + '='.repeat(98));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
