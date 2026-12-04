/**
 * language: JavaScript (ESM) — onde esta' a DURACAO no renderer de video?
 * file: sondas/onde-esta-a-duracao-do-video.mjs
 *
 * ===========================================================================
 * O UNICO NUMERO QUE FALTA
 * ===========================================================================
 * *A busca expandida **funciona** — *devolveu «3 Hours Lofi Study Girl», «3
 * Hours of Chill Lofi Music», «Lofi Rain Chill Beats (1 Ho…».*
 *
 * ***Mas TODOS com `durationSeconds: 0`.*** *Logo o cartao nao mostra «2:17:57».*
 *
 * *O `readDuration` (`src/youtube-music.mjs:795`) ja' le^ `renderer.lengthText`
 * e `renderer.lengthText.simpleText`* — *e deu `0`. *Logo a duracao do
 * `videoRenderer`/`compactVideoRenderer` esta' **noutro sitio**.*
 *
 * *O candidato mais forte, e e' assim no YouTube ha' anos:*
 *     `thumbnailOverlays[].thumbnailOverlayTimeStatusRenderer.text.simpleText`
 *
 * O que esta sonda faz: **o POST ao InnerTube, e imprime as CHAVES do primeiro
 * renderer** — *sem adivinhar. Depois procura a string da duracao em todo o
 * objeto e diz o caminho.*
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

const SONDA = `(async () => {
  const SEARCH_URL = "https://music.youtube.com/youtubei/v1/search";
  const KEY = "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30";
  const CLIENT = { clientName: "WEB_REMIX", clientVersion: "1.20240904.01.00", hl: "en", gl: "BR" };
  const r = await fetch(SEARCH_URL + "?key=" + KEY, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-format-version": "2" },
    body: JSON.stringify({ context: { client: CLIENT }, query: "lofi 3 horas estudo" })
  });
  if (!r.ok) return { erro: "HTTP " + r.status };
  const payload = await r.json();

  // *achar o primeiro renderer de video*
  let achado = null;
  const andar = (n, path, d) => {
    if (achado || !n || typeof n !== "object" || d > 26) return;
    if (n.videoRenderer || n.compactVideoRenderer || n.musicResponsiveListItemRenderer) { achado = { no: n, path }; return; }
    for (const [k, v] of Object.entries(n)) andar(v, path + "." + k, d + 1);
  };
  andar(payload, "$", 0);
  if (!achado) return { erro: "sem renderer" };

  const tipo = achado.no.videoRenderer ? "videoRenderer" : (achado.no.compactVideoRenderer ? "compactVideoRenderer" : "musicResponsiveListItemRenderer");
  const rend = achado.no.videoRenderer ?? achado.no.compactVideoRenderer ?? achado.no.musicResponsiveListItemRenderer;

  // *caçar QUALQUER string que pareca uma duracao, e o caminho dela*
  const duracoes = [];
  const caçar = (n, path, d) => {
    if (!n || typeof n !== "object" || d > 20) return;
    for (const [k, v] of Object.entries(n)) {
      if (typeof v === "string" && /^\\d{1,2}:\\d{2}(:\\d{2})?$/.test(v)) duracoes.push({ caminho: path + "." + k, valor: v });
      else if (v && typeof v === "object") caçar(v, path + "." + k, d + 1);
    }
  };
  caçar(rend, "$renderer", 0);

  return {
    tipo,
    temLengthText: Boolean(rend.lengthText),
    lengthText: rend.lengthText ? JSON.stringify(rend.lengthText).slice(0, 90) : null,
    duracoesEncontradas: duracoes.slice(0, 6),
    chavesDoRenderer: Object.keys(rend).slice(0, 22),
  };
})()`;

async function main() {
  const cdp = await conectar(9333);
  await cdp.enviar('Runtime.enable');
  await espera(1200);

  console.log('='.repeat(96));
  console.log(' ONDE ESTA A DURACAO NO RENDERER DE VIDEO');
  console.log('='.repeat(96) + '\n');

  const r = await ev(cdp, 'a sonda', SONDA);
  if (!r) return;

  if (r.erro) { console.log('  *** ' + r.erro + ' ***'); return; }

  console.log(`  tipo do renderer ......... ***${r.tipo}***`);
  console.log(`  tem lengthText? .......... ${r.temLengthText ? 'sim' : '*** NAO ***'}`);
  console.log(`  lengthText ............... ${r.lengthText}`);
  console.log(`  chaves do renderer ....... ${r.chavesDoRenderer.join(', ')}`);
  console.log(`\n  string no formato duracao encontradas: ${r.duracoesEncontradas.length}`);
  for (const d of r.duracoesEncontradas) {
    console.log(`     ***${d.valor}***  em  ${d.caminho}`);
  }

  console.log('\n' + '='.repeat(96));
  try { cdp.ws.close(); } catch { /* ok */ }
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
