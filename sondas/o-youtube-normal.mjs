/**
 * language: JavaScript (ESM) — o YouTube NORMAL: `videoRenderer` com duração e canal
 * file: sondas/o-youtube-normal.mjs
 *
 * ===========================================================================
 * PORQUE O YOUTUBE MUSIC NAO SERVIU
 * ===========================================================================
 * *MEDIDO (`o-renderer-que-existe.mjs`), no InnerTube do **YouTube Music** sem
 * `params`:*
 *
 *     o unico renderer .... musicResponsiveListItemRenderer
 *     titulo .............. "(sem title)"
 *     lengthText .......... *** ausente ***
 *     flexColumns ......... ["Terço de Aparecida", "Podcast • TV Aparecida"]
 *
 * ***Logo aquele endpoint so' serve cartoes de musica — *nao videos com metadados.*
 *
 * ---------------------------------------------------------------------------
 * O CAMINHO CERTO: `www.youtube.com`, client `WEB`
 * ---------------------------------------------------------------------------
 * *E' o endpoint que a pagina do YouTube usa. *Devolve `videoRenderer` — *e nele:
 *
 *     videoId, title.simpleText
 *     lengthText.simpleText ....... ***«1:05:30»***
 *     ownerText.runs[0] ........... ***o canal***
 *     thumbnailOverlays[].thumbnailOverlayTimeStatusRenderer.text
 *
 * *Esta sonda prova tres coisas antes de eu escrever a funcao:*
 *   1. o endpoint responde
 *   2. vem `videoRenderer` com `lengthText`
 *   3. e o `ownerText` traz o canal (nao «Song»)
 */

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const YT_SEARCH = "https://www.youtube.com/youtubei/v1/search";
// *a chave publica do client WEB — *a mesma que a pagina do YouTube serve*
const WEB_KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const WEB_CLIENT = { clientName: "WEB", clientVersion: "2.20240101.00.00", hl: "pt", gl: "BR" };

const lerTexto = (no) => {
  if (!no) return "";
  if (typeof no === "string") return no;
  if (typeof no.simpleText === "string") return no.simpleText;
  if (Array.isArray(no.runs)) return no.runs.map((r) => r?.text ?? "").join("");
  return "";
};

async function buscar(query) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 25000);
  try {
    const r = await fetch(`${YT_SEARCH}?key=${WEB_KEY}`, {
      method: "POST",
      signal: controle.signal,
      headers: {
        "content-type": "application/json",
        "x-goog-api-format-version": "2",
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)"
      },
      body: JSON.stringify({ context: { client: WEB_CLIENT }, query })
    });
    if (!r.ok) return { erro: `HTTP ${r.status}` };
    return await r.json();
  } catch (e) {
    return { erro: `${e.name}: ${e.message}` };
  } finally { clearTimeout(timer); }
}

/** *Todos os `videoRenderer`, sem ciclo.* */
function todosOsVideos(payload, limite = 8) {
  const vistos = new Set();
  const achados = [];
  const pilha = [payload];
  while (pilha.length && achados.length < limite) {
    const no = pilha.pop();
    if (!no || typeof no !== "object" || vistos.has(no)) continue;
    vistos.add(no);
    if (no.videoRenderer) achados.push(no.videoRenderer);
    for (const v of Object.values(no)) if (v && typeof v === "object") pilha.push(v);
  }
  return achados;
}

/** *A duracao em segundos, do texto «1:05:30».* */
function emSegundos(texto) {
  const m = /^(\d+):(\d{2})(?::(\d{2}))?$/.exec(String(texto ?? "").trim());
  if (!m) return 0;
  const [, a, b, c] = m;
  return c ? Number(a) * 3600 + Number(b) * 60 + Number(c) : Number(a) * 60 + Number(b);
}

async function main() {
  console.log('='.repeat(94));
  console.log(' O YOUTUBE NORMAL — `videoRenderer` com duração e canal');
  console.log('='.repeat(94) + '\n');

  for (const query of ['lofi 3 horas estudo', 'lofi para estudar brasil']) {
    console.log(`  ══════════ «${query}» ══════════`);
    const payload = await buscar(query);
    if (payload?.erro) { console.log(`     *** ${payload.erro} ***\n`); continue; }

    const videos = todosOsVideos(payload, 6);
    console.log(`     videoRenderer encontrados: ***${videos.length}***\n`);

    for (const v of videos) {
      const durTexto = lerTexto(v.lengthText)
        || lerTexto(v.thumbnailOverlays?.find((o) => o?.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer?.text);
      const canal = lerTexto(v.ownerText ?? v.longBylineText ?? v.shortBylineText);
      const seg = emSegundos(durTexto);
      const horas = seg >= 3600 ? `${(seg / 3600).toFixed(1)} h` : `${Math.round(seg / 60)} min`;
      console.log(`     · ${String(lerTexto(v.title)).slice(0, 46).padEnd(46)} ***${(durTexto || "?").padEnd(8)}*** ${String(seg).padStart(5)} s (${horas.padEnd(7)}) canal=${String(canal).slice(0, 22)}`);
    }
    console.log('');
    await espera(400);
  }

  console.log('='.repeat(94));
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
