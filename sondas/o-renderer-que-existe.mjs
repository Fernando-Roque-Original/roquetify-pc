/**
 * language: JavaScript (ESM) — o renderer que EXISTE, e o que ele traz
 * file: sondas/o-renderer-que-existe.mjs
 *
 * ===========================================================================
 * O ERRO DA SONDA ANTERIOR
 * ===========================================================================
 * *`primeiroVideo` so' procurava `videoRenderer` / `compactVideoRenderer` — e
 * respondeu «nenhum `videoRenderer`»*, *embora o modulo devolvesse **6 itens**.*
 *
 * ***Logo o renderer que existe e' o `musicResponsiveListItemRenderer`*** *— *
 * *o primeiro dos tres que o `collectTracks` tenta (`L644-647`).*
 *
 * *E nesse renderer:*
 *     titulo ...... `flexColumns[0]`
 *     artista ..... `readText(ownerText ?? longBylineText ?? shortBylineText)`  <- o «Song»
 *     duracao ..... `readDuration(renderer)` ou `readDurationFromColumn(columns[1])`
 *
 * O que esta sonda mostra, **do payload cru, em Node:**
 *   1. o TIPO real do primeiro renderer
 *   2. os `runs` de `ownerText` / `longBylineText` / `shortBylineText`  <- de onde sai «Song»
 *   3. o texto de cada `flexColumns[i]` e de cada `fixedColumns[i]`
 *   4. e se `lengthText` existe
 */

const SEARCH_URL = "https://music.youtube.com/youtubei/v1/search";
const INNERTUBE_KEY = "AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30";
const CLIENT = { clientName: "WEB_REMIX", clientVersion: "1.20240904.01.00" };

const lerTexto = (no) => {
  if (!no) return "";
  if (typeof no === "string") return no;
  if (typeof no.simpleText === "string") return no.simpleText;
  if (Array.isArray(no.runs)) return no.runs.map((r) => r?.text ?? "").join("");
  return "";
};

function acharPrimeiro(nome) {
  return (payload) => {
    const vistos = new Set();
    const pilha = [payload];
    while (pilha.length) {
      const no = pilha.pop();
      if (!no || typeof no !== "object" || vistos.has(no)) continue;
      vistos.add(no);
      if (no[nome]) return no[nome];
      for (const v of Object.values(no)) if (v && typeof v === "object") pilha.push(v);
    }
    return null;
  };
}

async function main() {
  console.log('='.repeat(94));
  console.log(' O RENDERER QUE EXISTE — e o que ele traz');
  console.log('='.repeat(94) + '\n');

  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), 25000);
  let payload;
  try {
    const r = await fetch(`${SEARCH_URL}?key=${INNERTUBE_KEY}`, {
      method: "POST",
      signal: controle.signal,
      headers: { "content-type": "application/json", "x-goog-api-format-version": "2" },
      body: JSON.stringify({ context: { client: CLIENT }, query: 'lofi 3 horas estudo' })
    });
    if (!r.ok) { console.log(`  *** HTTP ${r.status} ***`); return; }
    payload = await r.json();
  } catch (e) {
    console.log(`  *** ${e.name}: ${e.message} ***`); return;
  } finally { clearTimeout(timer); }

  for (const tipo of ['musicResponsiveListItemRenderer', 'videoRenderer', 'compactVideoRenderer']) {
    const no = acharPrimeiro(tipo)(payload);
    if (no) {
      console.log(`  ══ ${tipo} —— ***EXISTE*** ══\n`);
      console.log(`  título: ${lerTexto(no.title) || "(sem title)"}`);
      console.log(`  lengthText: ${no.lengthText ? JSON.stringify(no.lengthText).slice(0, 60) : "*** ausente ***"}`);

      for (const campo of ['ownerText', 'longBylineText', 'shortBylineText']) {
        const n = no[campo];
        if (!n) continue;
        const texto = lerTexto(n);
        const runs = Array.isArray(n.runs) ? n.runs.map((r) => ({
          t: (r?.text ?? "").slice(0, 24),
          canal: Boolean(r?.navigationEndpoint?.browseEndpoint?.browseId)
        })) : null;
        console.log(`  ${campo.padEnd(16)} texto="${texto.slice(0, 34)}"  runs=${runs ? JSON.stringify(runs.slice(0, 4)) : "(simpleText)"}`);
      }

      const cols = (no.flexColumns ?? []).map((c) => lerTexto(c?.musicResponsiveListItemFlexColumnRenderer?.text));
      if (cols.length) console.log(`  flexColumns  ${JSON.stringify(cols.map((c) => c.slice(0, 34)))}`);

      const fixas = (no.fixedColumns ?? []).map((c) => lerTexto(c?.musicResponsiveListItemFixedColumnRenderer?.text));
      if (fixas.length) console.log(`  fixedColumns ***${JSON.stringify(fixas)}***`);

      console.log('');
    }
  }

  console.log('='.repeat(94));
}

main().catch((e) => { console.error('[erro] ' + (e && e.stack || e)); process.exit(1); });
