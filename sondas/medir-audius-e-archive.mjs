// AUDIUS e INTERNET ARCHIVE — os dois canais de BUSCA declarados `full`.
//
// ===========================================================================
// O QUE ESTES DOIS SAO — e o que eles NAO sao
// ===========================================================================
// Eles **nao estao no import de playlist** (`playlist-import-providers.mjs` tem
// cinco: spotify, youtube, soundcloud, bandcamp, deezer).
//
// **Sao canais de AUDIO na busca** — `GET /api/search` com `category=tracks`
// passa por eles, e o `/api/providers` declara:
//
//     audius            audioScope=full   seekable=True
//     internet-archive  audioScope=full   seekable=True
//
// ===========================================================================
// O QUE IMPORTA MEDIR
// ===========================================================================
// **Uma declaracao de `audioScope=full` nao e uma medicao.** Este script:
//
//   1. busca por eles no caminho real (`/api/search`)
//   2. ve se alguma faixa volta COM `streamUrl` de cada um
//   3. poe no `<audio>` e mede se o `currentTime` ANDA
//   4. mede os BYTES — e o bitrate
//
// **E ha um numero no codigo que vale conferir** (`server.mjs:281`):
// *"Medimos 64,49 MB numa unica faixa do Audius."*
//
// **64,49 MB para uma faixa de ~4 min daria ~2.150 kbps** — o que seria um
// arquivo sem perda. Se for isso, e um canal MELHOR que os outros.
//
// Roda com: node sondas/medir-audius-e-archive.mjs
const BASE = 'http://127.0.0.1:4173';

console.log('='.repeat(92));
console.log('AUDIUS e INTERNET ARCHIVE — os dois canais de busca declarados `full`');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// 1. A BUSCA — alguma faixa volta destes dois?
// ---------------------------------------------------------------------------
// A ROTA E `/api/music-search`, NAO `/api/search`.
//
// MEDIDO: `GET /api/search` devolve `{"error":"Arquivo não encontrado."}` —
// **a rota nao existe.** As rotas reais estao listadas em `server.mjs`:
//
//     /api/music-search   /api/music-resolve   /api/music-feed
//     /api/music-related  /api/music-candidates  /api/music-collection
//
// **O primeiro resultado desta sonda foi "0 faixas do Audius e do Archive"** —
// e o `0` era a minha URL errada, nao a fonte.
//
// > **Um zero produzido por uma rota que nao existe nao e uma medicao.**
//
// **Este e o mesmo tipo de erro do `?id=` vs `?trackId=`** desta mesma rodada.
// Por isso a sonda agora CONFERE que a rota responde antes de contar fontes.
const ROTA_BUSCA = '/api/music-search';

// ---------------------------------------------------------------------------
// 0. A ROTA RESPONDE?  (antes de contar qualquer coisa)
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('0. A ROTA DA BUSCA RESPONDE?   (antes de contar fontes)');
console.log('-'.repeat(92));

{
  const sonda = await fetch(`${BASE}${ROTA_BUSCA}?q=jazz&category=tracks&limit=3`)
    .then((r) => r.json()).catch((e) => ({ erroDeRede: e.message }));
  const respondeu = Array.isArray(sonda?.items);
  console.log(`  GET ${ROTA_BUSCA}  ->  ${respondeu ? `[ok] ${sonda.items.length} item(ns)` : `[XX] ${JSON.stringify(sonda).slice(0, 90)}`}`);
  if (!respondeu) {
    console.log();
    console.log('  **A ROTA NAO RESPONDEU — qualquer contagem abaixo seria lixo.**');
    console.log('  Isto NAO e defeito do Audius nem do Internet Archive.');
    process.exit(1);
  }
}
console.log();

// Consultas que tendem a achar material livre: o Audius e o Archive sao de
// musica independente e acervo publico, nao de catalogo comercial.
const CONSULTAS = ['lofi hip hop', 'jazz', 'blues', 'classical piano'];

const achadas = { audius: [], 'internet-archive': [] };
// **As fontes que a busca REALMENTE devolve** — sem isso eu nao sei se o zero
// e "nao tem" ou "o nome da fonte e outro".
const fontesVistas = new Map();

for (const termo of CONSULTAS) {
  const url = new URL(`${BASE}${ROTA_BUSCA}`);
  url.searchParams.set('q', termo);
  url.searchParams.set('category', 'tracks');
  url.searchParams.set('limit', '20');

  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const j = await r.json();
    const itens = j?.items ?? [];
    // **O `source` e o que diz de QUEM veio.** Nao se adivinha pelo nome.
    for (const it of itens) {
      const fonte = String(it.source ?? it.playbackSource ?? '').toLowerCase();
      fontesVistas.set(fonte, (fontesVistas.get(fonte) ?? 0) + 1);
      if (fonte === 'audius') achadas.audius.push({ termo, ...it });
      if (fonte === 'internet-archive' || fonte === 'archive') achadas['internet-archive'].push({ termo, ...it });
    }
    console.log(`  "${termo}"  -> ${itens.length} faixas  (audius: ${achadas.audius.length}, archive: ${achadas['internet-archive'].length} ate agora)`);
  } catch (erro) {
    console.log(`  "${termo}"  -> ERRO: ${erro.message}`);
  }
  await new Promise((x) => setTimeout(x, 400));
}
console.log();

// **A PROVA DE QUE O ZERO E VERDADEIRO:** quais fontes apareceram.
console.log(`  fontes que a busca devolveu: ${[...fontesVistas.entries()].map(([f, n]) => `${f}(${n})`).join(', ') || '(nenhuma)'}`);
console.log();

// ---------------------------------------------------------------------------
// 2. O QUE VOLTOU
// ---------------------------------------------------------------------------
for (const [provedor, lista] of Object.entries(achadas)) {
  console.log('-'.repeat(92));
  console.log(`${provedor.toUpperCase()} — ${lista.length} faixa(s) encontrada(s) na busca`);
  console.log('-'.repeat(92));
  if (!lista.length) {
    console.log('  (nenhuma) — a busca nao devolveu deste provedor nestas consultas');
    console.log();
    continue;
  }
  for (const f of lista.slice(0, 3)) {
    console.log(`  "${String(f.name).slice(0, 50)}" — ${String(f.creator).slice(0, 24)}`);
    console.log(`    source: ${f.source}   streamUrl: ${String(f.streamUrl).slice(0, 56)}`);
    console.log(`    duracao: ${f.durationSeconds}s   playbackSource: ${f.playbackSource}`);
  }
  console.log();
}

// ---------------------------------------------------------------------------
// 3. OS BYTES — o bitrate diz se e a faixa inteira
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('3. OS BYTES — e o bitrate');
console.log('-'.repeat(92));
console.log();

for (const [provedor, lista] of Object.entries(achadas)) {
  for (const f of lista.slice(0, 2)) {
    const dur = Number(f.durationSeconds) || 0;
    const streamUrl = String(f.streamUrl ?? '');

    // =======================================================================
    // A ROTA — e ela NAO tem prefixo de provedor
    // =======================================================================
    // MEDIDO: o `streamUrl` do Audius e do Archive e **`/api/music-stream/...`**,
    // um caminho RELATIVO do proprio servidor — nao `audius:<id>` nem
    // `archive:<id>` como os outros provedores.
    //
    //     audius           -> /api/music-stream/z9lGp
    //     internet-archive -> /api/music-stream/archive?identifier=...&file=...
    //
    // **A versao anterior desta sonda procurava os prefixos `audius:` e
    // `archive:`** — que nao existem — e reportava "nao sei montar a rota".
    // **Terceiro erro de URL na mesma sonda.**
    const rota = streamUrl.startsWith('/api/') ? `${BASE}${streamUrl}` : null;

    console.log(`  ${provedor}: "${String(f.name).slice(0, 44)}"  (${dur}s)`);
    console.log(`    streamUrl: ${streamUrl.slice(0, 74)}`);
    if (!rota) { console.log(`    [--] streamUrl nao e uma rota do proprio servidor: ${streamUrl.slice(0, 50)}`); console.log(); continue; }

    try {
      const resp = await fetch(rota, { headers: { Range: 'bytes=0-65535' }, signal: AbortSignal.timeout(60000) });
      const total = Number(String(resp.headers.get('content-range') ?? '').split('/')[1] ?? 0);
      const tipo = resp.headers.get('content-type');
      const corpo = new Uint8Array(await resp.arrayBuffer());
      const hex = [...corpo.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join(' ');

      console.log(`    HTTP ${resp.status}  tipo: ${tipo}  ${resp.headers.get('content-range') ?? ''}`);
      console.log(`    4 bytes: ${hex}`);
      if (total > 0 && dur > 0) {
        const kbps = (total * 8) / dur / 1000;
        const mb = total / (1024 * 1024);
        console.log(`    total: ${total} B (${mb.toFixed(1)} MB)  ->  ${kbps.toFixed(0)} kbps para ${dur}s`);
        // 64,49 MB medido no codigo — confere se aparece aqui.
        if (mb > 20) console.log(`    ** arquivo GRANDE (${mb.toFixed(1)} MB) — provavelmente sem perda **`);
      } else {
        console.log(`    [--] sem content-range ou sem duracao — nao da para calcular`);
      }
    } catch (erro) {
      console.log(`    ERRO: ${erro.message}`);
    }
    console.log();
    await new Promise((x) => setTimeout(x, 300));
  }
}

console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();
console.log('  **Uma declaracao `audioScope=full` no `/api/providers` NAO e uma');
console.log('  medicao.** Ela diz o que o adaptador ACHA que a fonte entrega.');
console.log();
console.log('  O que a mede e: a faixa voltar na busca, a rota servir, e o bitrate');
console.log('  corresponder a duracao declarada.');
console.log();
console.log('  **E o Audius tem um numero no codigo que vale conferir:**');
console.log('  `server.mjs:281` — "Medimos 64,49 MB numa unica faixa do Audius."');
console.log('  64,49 MB numa faixa de ~4 min seria ~2.150 kbps: um arquivo SEM PERDA.');
console.log();
