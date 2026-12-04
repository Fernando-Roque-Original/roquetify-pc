// language: JavaScript — por que "Daft Punk Get Lucky" tocou PREVIA?
//
// ===========================================================================
// O QUE A SONDA DE MUSICAS ALEATORIAS ACHOU
// ===========================================================================
// De 20 consultas sorteadas, 18 resolveram em faixa completa. Uma violou o
// ADR-003 ("toda faixa toca COMPLETA, nunca previa"):
//
//     "Daft Punk Get Lucky"  ->  fonte=deezer  escopo=preview  bytes=262144
//
// As outras 19 resolveram em `youtube-music` com escopo `full`. Entao a
// pergunta e: por que ESTA caiu no caminho de amostra?
//
// Este script segue o caminho exato do resolver, passo a passo, em vez de eu
// adivinhar pela fonte devolvida.
//
// Roda com: node sondas/investigar-get-lucky.mjs
const BASE = process.env.ROQUETIFY_URL || 'http://127.0.0.1:4173';

const CONSULTA = 'Daft Punk Get Lucky';
const ESPERADO = 'Get Lucky';

const normalizar = (t) => String(t ?? '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/['\u2019\u00b4`]/g, '')
  .toLocaleLowerCase('pt-BR').replace(/[^a-z0-9]+/g, ' ').trim();

console.log('='.repeat(88));
console.log(`INVESTIGANDO: "${CONSULTA}"`);
console.log('='.repeat(88));
console.log();

// ---------------------------------------------------------------------------
// 1. A busca devolve o que?
// ---------------------------------------------------------------------------
const r = await fetch(`${BASE}/api/music-search?q=${encodeURIComponent(CONSULTA)}&category=all&limit=15`);
const dados = await r.json();

console.log('1. RESULTADOS DA BUSCA (%d itens)', dados.items?.length ?? 0);
console.log();
console.log('  #  titulo                              artista                 fonte           streamUrl');
console.log('  ' + '-'.repeat(104));

const alvo = normalizar(ESPERADO);
let indiceCerto = -1;
(dados.items ?? []).forEach((it, i) => {
  const casa = normalizar(it.name).includes(alvo) || alvo.includes(normalizar(it.name));
  if (casa && indiceCerto < 0) indiceCerto = i;
  console.log(
    `  ${String(i + 1).padStart(2)} ${String(it.name).slice(0, 35).padEnd(36)} ` +
    `${String(it.creator).slice(0, 22).padEnd(24)} ` +
    `${String(it.source).slice(0, 14).padEnd(16)} ` +
    `${String(it.streamUrl).slice(0, 32)}` +
    (casa && indiceCerto === i ? '   <<< A FAIXA CERTA' : '')
  );
});

console.log();
const item = indiceCerto >= 0 ? dados.items[indiceCerto] : dados.items?.[0];
console.log('  item escolhido: ' + JSON.stringify({
  name: item?.name, creator: item?.creator, source: item?.source,
  playbackType: item?.playbackType, streamUrl: item?.streamUrl,
  isrc: item?.isrc, durationSeconds: item?.durationSeconds,
}, null, 2).replace(/\n/g, '\n  '));
console.log();

if (item?.playbackType !== 'youtube-resolve') {
  console.log('  ==> Este item NAO passa pelo resolver: playbackType=' + item?.playbackType);
  console.log('      A fonte dele e a propria (' + item?.source + '), e o escopo vem da tabela.');
  console.log('      E por isso que tocou previa.');
  process.exit(0);
}

// ---------------------------------------------------------------------------
// 2. O resolver, passo a passo
// ---------------------------------------------------------------------------
console.log('='.repeat(88));
console.log('2. O QUE O RESOLVER DEVOLVE');
console.log('='.repeat(88));
console.log();

const p = new URLSearchParams({
  title: item.name ?? '', artist: item.creator ?? '',
  isrc: item.isrc ?? '', catalogSource: item.catalogSource ?? item.source ?? '',
  durationSeconds: String(item.durationSeconds ?? 0),
});
console.log('  pedido: /api/music-resolve?' + p.toString().slice(0, 120));
console.log();

const rr = await fetch(`${BASE}/api/music-resolve?${p}`, { signal: AbortSignal.timeout(90000) });
console.log('  HTTP: ' + rr.status);
const corpo = await rr.json().catch(() => ({}));
const resolvido = corpo.item;

if (!resolvido) {
  console.log('  SEM ITEM NA RESPOSTA:');
  console.log('  ' + JSON.stringify(corpo).slice(0, 300));
  process.exit(0);
}

console.log('  devolvido: ' + JSON.stringify({
  name: resolvido.name, creator: resolvido.creator,
  source: resolvido.source, playbackSource: resolvido.playbackSource,
  playbackType: resolvido.playbackType, streamUrl: resolvido.streamUrl,
  playbackScope: resolvido.playbackScope, previewSeconds: resolvido.previewSeconds,
  truncatedAt: resolvido.truncatedAt, videoId: resolvido.videoId,
}, null, 2).replace(/\n/g, '\n  '));
console.log();

// ---------------------------------------------------------------------------
// 3. Veredito
// ---------------------------------------------------------------------------
console.log('='.repeat(88));
console.log('3. VEREDITO');
console.log('='.repeat(88));
console.log();

const fonte = resolvido.playbackSource ?? resolvido.source;
const escopo = resolvido.playbackScope ?? '(nao declarado)';
const truncado = Number(resolvido.truncatedAt) || 0;
const previa = Number(resolvido.previewSeconds) || 0;

console.log('  fonte efetiva : ' + fonte);
console.log('  escopo        : ' + escopo);
console.log('  truncatedAt   : ' + truncado);
console.log('  previewSeconds: ' + previa);
console.log();

if (escopo === 'preview' || previa > 0) {
  console.log('  ==> CONFIRMADO: o resolver devolveu AMOSTRA.');
  console.log('      Isto viola o ADR-003 e precisa de correcao.');
} else if (truncado > 0) {
  console.log('  ==> O resolver devolveu fonte TRUNCADA em ' + truncado + ' bytes.');
} else if (fonte === 'youtube-music') {
  console.log('  ==> O resolver devolveu faixa COMPLETA pelo YouTube Music.');
  console.log('      Se a sonda mediu "previa", a CLASSIFICACAO dela estava errada —');
  console.log('      provavelmente leu o `source` de catalogo em vez do `playbackSource`.');
} else {
  console.log('  ==> fonte ' + fonte + ' com escopo ' + escopo + '.');
}
console.log();
