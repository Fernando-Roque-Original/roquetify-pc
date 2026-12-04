// Medicao: a CONTAGEM de faixas esta dentro do HTML publico do Spotify?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE — a licao de hoje, aplicada
// ===========================================================================
// A sonda anterior mediu o JSON (oEmbed, API do Deezer) e concluiu "sem
// contagem". **Mas ela nao olhou DENTRO do HTML**, que respondeu 166 KB e 84 KB.
//
// MEDIDO hoje, com o Deezer: a pagina de uma faixa traz `__DZR_APP_STATE__` com
// campos que a API publica NAO expoe (`MEDIA_VERSION`, `TRACK_TOKEN`,
// `FILESIZE`). Procurar so no JSON teria perdido isso.
//
// **Nao encontrar no lugar onde eu procurei nao e prova de que nao existe.** E o
// erro que este projeto ja registrou quatro vezes com sondas.
//
// ===========================================================================
// O QUE ESTA SONDA PROCURA
// ===========================================================================
// 1. JSON embutido no HTML (`<script id="__NEXT_DATA__">`, `application/json`,
//    ou o `__NEXT_DATA__` que o Spotify usa);
// 2. qualquer ocorrencia dos nomes de contagem que o Spotify usa
//    (`totalCount`, `trackCount`, `total_tracks`, `tracks.total`);
// 3. qualquer numero seguido de "musica"/"song"/"track" no texto visivel.
//
// Roda com: node sondas/medir-contagem-no-html.mjs
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const ALVO = {
  url: 'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
  id: '37i9dQZF1DXcBWIGoYBM5M',
};

async function pegar(url) {
  const r = await fetch(url, {
    headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml' },
    signal: AbortSignal.timeout(20000),
  });
  return { status: r.status, html: await r.text() };
}

/** Extrai blocos de JSON embutidos em `<script>`. */
function jsonsEmbutidos(html) {
  const achados = [];
  // <script id="..." type="application/json">...</script>
  for (const m of html.matchAll(/<script[^>]*type="application\/json"[^>]*>([\s\S]*?)<\/script>/gi)) {
    achados.push({ origem: 'script[type=application/json]', texto: m[1] });
  }
  // <script id="__NEXT_DATA__">...</script>
  for (const m of html.matchAll(/<script[^>]+id="([^"]+)"[^>]*>([\s\S]*?)<\/script>/gi)) {
    const id = m[1];
    if (/data|state|config|json|preload/i.test(id)) {
      achados.push({ origem: `script#${id}`, texto: m[2] });
    }
  }
  // window.__INITIAL_STATE__ = {...} ou similar
  for (const m of html.matchAll(/(?:window\.)?(__[A-Z_]+__|__INITIAL_STATE__)\s*=\s*(\{[\s\S]{100,}?\})\s*[;<]/g)) {
    achados.push({ origem: m[1], texto: m[2] });
  }
  return achados;
}

console.log('='.repeat(84));
console.log('A CONTAGEM DE FAIXAS ESTA NO HTML PUBLICO?');
console.log('='.repeat(84));
console.log();

const alvos = [
  ['pagina publica da playlist', ALVO.url],
  ['endpoint de embed', `https://open.spotify.com/embed/playlist/${ALVO.id}`],
];

for (const [nome, url] of alvos) {
  console.log('-'.repeat(84));
  console.log(nome);
  console.log('-'.repeat(84));

  let r;
  try { r = await pegar(url); }
  catch (erro) { console.log(`  FALHA: ${erro?.message ?? erro}`); console.log(); continue; }

  console.log(`  HTTP ${r.status}  ${r.html.length} chars`);
  console.log();

  // 1. Nomes de contagem — busca CRUA no HTML, antes de qualquer parsing.
  const NOMES = ['totalCount', 'trackCount', 'total_tracks', 'totalTracks', 'tracks.total', 'num_tracks', 'track_count', 'numberOfTracks'];
  const encontrados = NOMES.filter(n => r.html.includes(n));
  console.log(`  nomes de contagem no texto cru: ${encontrados.length ? encontrados.join(', ') : 'nenhum'}`);

  // 2. Contexto de cada um que apareceu.
  for (const n of encontrados) {
    const i = r.html.indexOf(n);
    const ctx = r.html.slice(Math.max(0, i - 60), i + 80).replace(/\s+/g, ' ');
    console.log(`    ${n}: ...${ctx}...`);
  }
  console.log();

  // 3. JSON embutido.
  const blocos = jsonsEmbutidos(r.html);
  console.log(`  blocos de JSON embutido: ${blocos.length}`);
  for (const b of blocos.slice(0, 6)) {
    let obj = null;
    try { obj = JSON.parse(b.texto); } catch { /* nao e JSON puro */ }
    const tamanho = b.texto.length;
    console.log(`    ${b.origem.padEnd(38)} ${String(tamanho).padStart(8)} chars  ${obj ? 'JSON valido' : 'nao parseia direto'}`);
    if (!obj) continue;
    // Procura contagem em qualquer profundidade.
    const achados = [];
    const varrer = (o, p = '', d = 0) => {
      if (d > 6 || !o || typeof o !== 'object') return;
      for (const [k, v] of Object.entries(o)) {
        const c = p ? `${p}.${k}` : k;
        if (typeof v === 'number' && /(total|count|numberof)/i.test(k)) achados.push(`${c} = ${v}`);
        else if (Array.isArray(v) && /tracks?|items/i.test(k)) achados.push(`${c} = [array de ${v.length}]`);
        else if (v && typeof v === 'object') varrer(v, c, d + 1);
      }
    };
    varrer(obj);
    for (const a of achados.slice(0, 10)) console.log(`        ${a}`);
  }

  // 4. Numeros seguidos de "musica"/"song"/"track" no texto visivel.
  const visivel = r.html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const frases = [...visivel.matchAll(/(\d[\d.,]*)\s*(m[úu]sicas?|songs?|tracks?|faixas?)/gi)].slice(0, 6);
  console.log();
  console.log(`  numeros seguidos de "musica/song/track" no texto visivel: ${frases.length}`);
  for (const f of frases) console.log(`    "${f[0]}"`);

  console.log();
}
