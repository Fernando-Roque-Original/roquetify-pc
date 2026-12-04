/**
 * language: JavaScript (ESM) — de onde vem o «Song»/«Video» e onde esta' o canal
 * file: sondas/de-onde-vem-o-canal.mjs
 *
 * ===========================================================================
 * MEDIDO (sonda `a-duracao-no-modulo.mjs`)
 * ===========================================================================
 *     «3 Hours of Chill Lofi Music for DEEP Sleep…»  -> canal = ***«Song»***
 *     «50/10 Pomodoro Timer…»                        -> canal = ***«Video»***
 *
 * ***«Song» e «Video» sao TIPO DE RESULTADO, nao canal.***
 *
 * *O `collectTracks` faz:*
 *     artist: readText(renderer.ownerText ?? renderer.longBylineText ?? renderer.shortBylineText)
 *
 * *Num `videoRenderer`, o `ownerText` **existe** — *mas o primeiro `run` e' o
 * **badge** («Song»), e o canal vem nos runs seguintes.*
 *
 * O que esta sonda faz: **o POST ao InnerTube em Node, e imprime os `runs` de
 * `ownerText`/`longBylineText`/`shortBylineText` do primeiro `videoRenderer`** —
 * *e as chaves do renderer, para se ver se a duracao esta' mesmo ausente.*
 */

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

const SEARCH_URL = "https://music.youtube.com/youtubei/v1/search";
const INNERTUBE_KEY = "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30";
const CLIENT = { clientName: "WEB_REMIX", clientVersion: "1.20240904.01.00" };

async function buscar(query) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 25000);
  try {
    const r = await fetch(`${SEARCH_URL}?key=${INNERTUBE_KEY}`, {
      method: "POST",
      signal: controle.signal,
      headers: { "content-type": "application/json", "x-goog-api-format-version": "2" },
      body: JSON.stringify({ context: { client: CLIENT }, query })
    });
    if (!r.ok) return { erro: `HTTP ${r.status}` };
    return await r.json();
  } catch (e) {
    return { erro: `${e.name}: ${e.message}` };
  } finally { clearTimeout(timer); }
}

/** *Acha o primeiro renderer de video, sem ciclos.* */
function primeiroVideo(payload) {
  const vistos = new Set();
  const pilha = [[payload, "$"]];
  while (pilha.length) {
    const [no, path] = pilha.pop();
    if (!no || typeof no !== "object" || vistos.has(no)) continue;
    vistos.add(no);
    if (no.videoRenderer || no.compactVideoRenderer) {
      return { tipo: no.videoRenderer ? "videoRenderer" : "compactVideoRenderer", no: no.videoRenderer ?? no.compactVideoRenderer, path };
    }
    for (const [k, v] of Object.entries(no)) {
      if (v && typeof v === "object") pilha.push([v, `${path}.${k}`]);
    }
  }
  return null;
}

/** *Todos os `videoRenderer` — para ver se algum traz duração.* */
function todosOsVideos(payload, limite = 4) {
  const vistos = new Set();
  const achados = [];
  const pilha = [payload];
  while (pilha.length && achados.length < limite) {
    const no = pilha.pop();
    if (!no || typeof no !== "object" || vistos.has(no)) continue;
    vistos.add(no);
    if (no.videoRenderer) achados.push(no.videoRenderer);
    if (no.compactVideoRenderer) achados.push(no.compactVideoRenderer);
    for (const v of Object.values(no)) if (v && typeof v === "object") pilha.push(v);
  }
  return achados;
}

/** *A duração, sem ciclo — `Set` de visitados.* */
function cacarDuracoes(raiz, limite = 6) {
  const vistos = new Set();
  const achados = [];
  const pilha = [[raiz, "$"]];
  while (pilha.length && achados.length < limite) {
    const [no, path] = pilha.pop();
    if (!no || typeof no !== "object" || vistos.has(no)) continue;
    vistos.add(no);
    for (const [k, v] of Object.entries(no)) {
      if (typeof v === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(v)) achados.push({ valor: v, caminho: `${path}.${k}` });
      else if (v && typeof v === "object") pilha.push([v, `${path}.${k}`]);
    }
  }
  return achados;
}

function runsDe(no) {
  if (!no) return null;
  if (typeof no.simpleText === "string") return [{ texto: no.simpleText }];
  if (Array.isArray(no.runs)) return no.runs.map((r) => ({
    texto: r?.text ?? "",
    eCanal: Boolean(r?.navigationEndpoint?.browseEndpoint?.browseId),
  }));
  return null;
}

async function main() {
  console.log('='.repeat(94));
  console.log(' DE ONDE VEM O «Song» — e onde esta o canal');
  console.log('='.repeat(94) + '\n');

  const query = 'lofi 3 horas estudo';
  const payload = await buscar(query);
  if (payload?.erro) { console.log('  *** ' + payload.erro + ' ***'); return; }

  console.log(`  («${query}»)\n`);

  const primeiro = primeiroVideo(payload);
  if (!primeiro) { console.log('  *** nenhum videoRenderer ***'); return; }

  const rend = primeiro.no;
  console.log(`  tipo ......... ***${primeiro.tipo}***`);
  console.log(`  título ....... ${rend.title?.simpleText ?? rend.title?.runs?.map((r) => r.text).join("") ?? "?"}`);
  console.log(`\n  chaves do renderer (${Object.keys(rend).length}):`);
  console.log(`     ${Object.keys(rend).join(", ")}`);

  console.log('\n  ── de onde sai o «Song» ──');
  for (const campo of ['ownerText', 'longBylineText', 'shortBylineText']) {
    const runs = runsDe(rend[campo]);
    if (runs) console.log(`     ${campo.padEnd(16)} -> ${JSON.stringify(runs.slice(0, 4))}`);
  }

  console.log('\n  ── a duração, nos 4 primeiros videos ──');
  const videos = todosOsVideos(payload, 4);
  videos.forEach((v, i) => {
    const durs = cacarDuracoes(v, 3);
    console.log(`     ${i + 1}. ${String(v.title?.simpleText ?? "").slice(0, 44).padEnd(44)} lengthText=${v.lengthText ? JSON.stringify(v.lengthText).slice(0, 40) : "ausente"}  durações=${durs.map((d) => d.valor).join(",") || "nenhuma"}`);
  });

  console.log('\n' + '='.repeat(94));
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
