// language: JavaScript — por que a raspagem NAO acha o AmarElo?
//
// ===========================================================================
// O ESTADO MEDIDO
// ===========================================================================
// `youtube configured=false` — o app NAO tem chave da YouTube Data API. Toda a
// resolucao sem chave passa por `searchYouTubeDirect` (raspagem do InnerTube).
//
// Das 20 faixas sorteadas, 18 resolveram por esse caminho. Duas falharam:
//
//   AmarElo / Emicida           -> HTTP 404 "Nenhuma previa publica..."
//   Beethoven Quinta Sinfonia   -> HTTP 404 (consulta pede uma OBRA, nao faixa)
//
// E a MENSAGEM do 404 manda configurar uma chave do YouTube — mas o
// `youtube-music` funciona pelo InnerTube SEM chave. Isso manda o usuario
// procurar uma solucao que nao e o problema.
//
// Este script mede o caminho direto isoladamente, para saber se o defeito esta
// na BUSCA (nao achou candidato) ou na CHECAGEM (achou e recusou).
//
// Roda com: node sondas/investigar-raspagem-youtube.mjs
const BASE = process.env.ROQUETIFY_URL || 'http://127.0.0.1:4173';

const CASOS = [
  { title: 'AmarElo', artist: 'Emicida' },
  { title: 'Get Lucky', artist: 'Daft Punk' },
  { title: 'Tempo Perdido', artist: 'Legiao Urbana' },
  { title: 'Negro Drama', artist: 'Racionais' },
  { title: 'Construção', artist: 'Chico Buarque' },
  // Controle: uma faixa que JA resolveu, para comparar.
  { title: 'Blinding Lights', artist: 'The Weeknd' },
];

console.log('='.repeat(88));
console.log('CAMINHO SEM CHAVE — a raspagem do YouTube');
console.log('='.repeat(88));
console.log();
console.log('  (youtube configured=false, entao TUDO passa por searchYouTubeDirect)');
console.log();

const resultados = [];

for (const caso of CASOS) {
  const p = new URLSearchParams({
    title: caso.title, artist: caso.artist, isrc: '',
    catalogSource: 'musicbrainz', durationSeconds: '0',
  });

  const t0 = Date.now();
  let http = 0, corpo = {};
  try {
    const r = await fetch(`${BASE}/api/music-resolve?${p}`, { signal: AbortSignal.timeout(120000) });
    http = r.status;
    corpo = await r.json().catch(() => ({}));
  } catch (erro) {
    corpo = { error: 'fetch: ' + (erro?.message ?? erro) };
  }
  const ms = Date.now() - t0;

  const item = corpo.item;
  const ok = http === 200 && item;
  resultados.push({ caso, http, ms, ok, erro: corpo.error, item });

  console.log(`${ok ? '[ok]' : '[XX]'} "${caso.title}" / ${caso.artist}`);
  console.log(`      HTTP ${http} em ${ms} ms`);
  if (ok) {
    console.log(`      fonte : ${item.playbackSource ?? item.source}`);
    console.log(`      escopo: ${item.playbackScope ?? '?'}`);
    console.log(`      tipo  : ${item.playbackType}`);
    console.log(`      vídeo : ${item.videoId ?? '(sem videoId)'}`);
    console.log(`      método: ${item.matchMethod ?? '(nao informado)'}`);
  } else {
    console.log(`      erro  : ${corpo.error ?? JSON.stringify(corpo).slice(0, 140)}`);
  }
  console.log();
}

// ---------------------------------------------------------------------------
// PLACAR
// ---------------------------------------------------------------------------
const ok = resultados.filter((r) => r.ok);
const falhas = resultados.filter((r) => !r.ok);
const metodos = new Map();
for (const r of ok) metodos.set(r.item.matchMethod ?? '(nao informado)', (metodos.get(r.item.matchMethod ?? '(nao informado)') ?? 0) + 1);

console.log('='.repeat(88));
console.log('PLACAR');
console.log('='.repeat(88));
console.log();
console.log(`  resolveram SEM CHAVE : ${ok.length}/${resultados.length}`);
console.log(`  falharam             : ${falhas.length}`);
console.log();
if (metodos.size) {
  console.log('  metodo de casamento usado:');
  for (const [m, n] of [...metodos].sort((a, b) => b[1] - a[1])) console.log(`    ${String(n).padStart(2)}x  ${m}`);
  console.log();
}

const so404 = falhas.filter((f) => f.http === 404);
if (so404.length) {
  console.log('  FALHAS 404 — a mensagem ao usuario e:');
  console.log('    "' + (so404[0].erro ?? '') + '"');
  console.log();
  console.log('  A mensagem manda configurar uma chave do YouTube. Mas o caminho');
  console.log(`  SEM CHAVE resolveu ${ok.length} de ${resultados.length} casos, incluindo o YouTube Music`);
  console.log('  pelo InnerTube. A mensagem aponta para o lugar errado.');
}
console.log();
