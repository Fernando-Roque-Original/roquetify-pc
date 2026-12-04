// language: JavaScript — ONDE os 11 segundos do resolver vao?
//
// ===========================================================================
// O DEFEITO MEDIDO
// ===========================================================================
// Na sonda de musicas aleatorias:
//
//     "Get Lucky" (Daft Punk)  ->  HTTP 502 "A resolucao demorou demais."
//     "Beethoven Quinta Sinfonia" -> HTTP 404
//
// O timeout esta em `server.mjs:2136`: `setTimeout(() => controller.abort(), 11000)`.
//
// O remedio ingenuo e aumentar o numero. Mas se o resolver GASTA os 11 s em
// trabalho que nao vai dar certo, aumentar so faz o usuario esperar mais.
//
// Este script mede o caminho por dentro: chama as rotas do resolver
// separadamente e cronometra cada etapa, para saber ONDE o tempo vai.
//
// Roda com: node sondas/medir-tempo-do-resolver.mjs
const BASE = process.env.ROQUETIFY_URL || 'http://127.0.0.1:4173';

const CASOS = [
  { title: 'Get Lucky', artist: 'Daft Punk', isrc: '', catalogSource: 'musicbrainz', durationSeconds: 242 },
  { title: 'Blinding Lights', artist: 'The Weeknd', isrc: '', catalogSource: 'musicbrainz', durationSeconds: 200 },
  { title: 'AmarElo', artist: 'Emicida', isrc: '', catalogSource: 'musicbrainz', durationSeconds: 200 },
];

const cronometro = async (rotulo, fn) => {
  const t0 = Date.now();
  try {
    const r = await fn();
    return { rotulo, ms: Date.now() - t0, ok: true, valor: r };
  } catch (erro) {
    return { rotulo, ms: Date.now() - t0, ok: false, erro: erro?.message ?? String(erro) };
  }
};

console.log('='.repeat(86));
console.log('ONDE VAI O TEMPO DO RESOLVER');
console.log('='.repeat(86));
console.log();

for (const caso of CASOS) {
  console.log(`--- ${caso.title} / ${caso.artist} ---`);

  const p = new URLSearchParams({
    title: caso.title, artist: caso.artist, isrc: caso.isrc,
    catalogSource: caso.catalogSource, durationSeconds: String(caso.durationSeconds),
  });

  // 1. A resolucao completa (o caminho que o player usa)
  const completo = await cronometro('resolve completo', async () => {
    const r = await fetch(`${BASE}/api/music-resolve?${p}`, { signal: AbortSignal.timeout(120000) });
    const corpo = await r.json().catch(() => ({}));
    return { http: r.status, erro: corpo.error, item: corpo.item };
  });

  console.log(`  resolve completo   : ${String(completo.ms).padStart(6)} ms  HTTP ${completo.valor?.http ?? '-'}` +
    (completo.valor?.erro ? `  "${completo.valor.erro}"` : ''));
  if (completo.valor?.item) {
    const it = completo.valor.item;
    console.log(`      -> fonte=${it.playbackSource ?? it.source} escopo=${it.playbackScope ?? '?'} tipo=${it.playbackType}`);
  }

  // 2. A busca textual (a metade do trabalho que NAO depende do resolver)
  const busca = await cronometro('busca', async () => {
    const r = await fetch(`${BASE}/api/music-search?q=${encodeURIComponent(caso.title + ' ' + caso.artist)}&category=all&limit=5`);
    const d = await r.json();
    return d.items?.length ?? 0;
  });
  console.log(`  busca textual      : ${String(busca.ms).padStart(6)} ms  ${busca.valor ?? 0} itens`);

  // 3. Segunda chamada: o cache entrou?
  const segunda = await cronometro('resolve (2a vez)', async () => {
    const r = await fetch(`${BASE}/api/music-resolve?${p}`, { signal: AbortSignal.timeout(120000) });
    const corpo = await r.json().catch(() => ({}));
    return { http: r.status, item: corpo.item };
  });
  console.log(`  resolve (2a vez)   : ${String(segunda.ms).padStart(6)} ms  HTTP ${segunda.valor?.http ?? '-'}  ` +
    `(${segunda.ms < 200 ? 'CACHE' : 'sem cache'})`);

  console.log();
}

console.log('='.repeat(86));
console.log('LEITURA');
console.log('='.repeat(86));
console.log();
console.log('  Se "resolve completo" estoura ~11000 ms e a "2a vez" e instantanea, o');
console.log('  timeout e alcancado no PRIMEIRO resolve e o cache nao ajuda quem');
console.log('  clica a primeira vez — que e exatamente o usuario.');
console.log();
console.log('  Se a "busca textual" e rapida mas o "resolve completo" e lento, o');
console.log('  custo esta DENTRO do resolver: as checagens por candidato.');
console.log();
