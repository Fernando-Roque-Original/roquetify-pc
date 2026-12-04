// "Medication (feat. Stephen Marley)" — por que ela falha?
//
// ===========================================================================
// O QUE A SEQUENCIA MOSTROU, em duas tentativas independentes
// ===========================================================================
// A sonda da playlist inteira parou na MESMA faixa nas duas vezes:
//
//     1. Stephen Marley & Damian Marley - Jah Army     215s   ok
//     2. Medication (feat. Stephen Marley)               0s   ERRO DE MIDIA
//
// **E o nome NAO corresponde a faixa 2 do Spotify** (`It Was A Good Day`).
//
// **Isso significa que o app trocou para uma faixa que nao esta na lista** — ou
// a resolucao devolveu outra gravacao, ou o nome na tela e de um player
// secundario.
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE
// ===========================================================================
//   1. `Medication` esta na playlist importada? Em que posicao?
//   2. O resolver acha? Com que escopo?
//   3. A rota do stream serve? Com que container?
//
// **A hipotese a testar:** o app antecipou a proxima (`talvezPrepararProxima`)
// e a **antecipacao resolveu uma faixa DIFERENTE** da que a fila pediu.
//
// Roda com: node sondas/medir-medication.mjs
const BASE = 'http://127.0.0.1:4173';
const PLAYLIST = '2Bu09mvyrvbfTGmcc6qKbm';

console.log('='.repeat(92));
console.log('"Medication (feat. Stephen Marley)" — por que ela falha?');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// 1. Ela esta na playlist importada?
// ---------------------------------------------------------------------------
const r = await fetch(`${BASE}/api/playlist-import`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ provider: 'spotify', id: PLAYLIST, publicPreview: true }),
});
const dados = await r.json();

const achadas = dados.tracks
  .map((t, i) => ({ posicao: i + 1, t }))
  .filter(({ t }) => /medication/i.test(t.name ?? ''));

console.log('-'.repeat(92));
console.log('1. "Medication" ESTA NA PLAYLIST?');
console.log('-'.repeat(92));
if (!achadas.length) {
  console.log('  (NAO) — o nome na tela nao veio desta playlist');
} else {
  for (const { posicao, t } of achadas) {
    console.log(`  posicao ${posicao}: "${t.name}" — ${t.creator}`);
    console.log(`    remoteId  : ${t.remoteId}`);
    console.log(`    streamUrl : ${t.streamUrl}`);
    console.log(`    duracao   : ${t.durationSeconds} s`);
  }
}
console.log();

// ---------------------------------------------------------------------------
// 2. As tres primeiras, com o nome COMPLETO — para comparar com a tela
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('2. AS TRES PRIMEIRAS DA PLAYLIST, por extenso');
console.log('-'.repeat(92));
for (const [i, t] of dados.tracks.slice(0, 3).entries()) {
  console.log(`  ${i + 1}. "${t.name}"  —  ${t.creator}   (${t.durationSeconds}s)`);
}
console.log();

// ---------------------------------------------------------------------------
// 3. O resolver acha "Medication"?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('3. O RESOLVER ACHA "Medication"?');
console.log('-'.repeat(92));

const consultas = achadas.length
  ? achadas.map(({ t }) => ({ titulo: t.name, artista: t.creator, dur: t.durationSeconds }))
  : [
    { titulo: 'Medication (feat. Stephen Marley)', artista: 'Damian Marley', dur: 0 },
    { titulo: 'Medication', artista: 'Damian Marley', dur: 0 },
  ];

for (const c of consultas) {
  const url = new URL(`${BASE}/api/music-resolve`);
  url.searchParams.set('title', c.titulo);
  url.searchParams.set('artist', c.artista);
  if (c.dur) url.searchParams.set('durationSeconds', String(Math.round(c.dur)));

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const j = await resp.json();
    const item = j?.item;
    console.log(`  "${c.titulo}" / "${c.artista}"`);
    console.log(`    escopo    : ${item?.playbackScope ?? 'NENHUM'}`);
    console.log(`    streamUrl : ${item?.streamUrl ?? '(nenhuma)'}`);
    console.log(`    duracao   : ${item?.durationSeconds ?? '-'} s`);
    console.log(`    truncada  : ${item?.truncatedAt ?? '(nao)'}`);

    // Se resolveu, a rota serve?
    if (item?.streamUrl?.startsWith('ytmusic:')) {
      const id = item.streamUrl.replace('ytmusic:', '');
      const u = `${BASE}/api/ytmusic-stream?videoId=${encodeURIComponent(id)}`;
      const cab = new Uint8Array(await (await fetch(u, { headers: { Range: 'bytes=0-3' } })).arrayBuffer());
      const hex = [...cab].map((b) => b.toString(16).padStart(2, '0')).join(' ');
      const resp2 = await fetch(u, { headers: { Range: 'bytes=0-65535' }, signal: AbortSignal.timeout(30000) });
      console.log(`    rota      : HTTP ${resp2.status}  ${resp2.headers.get('content-type')}  ${resp2.headers.get('content-range')}`);
      console.log(`    4 bytes   : ${hex}`);
    }
  } catch (erro) {
    console.log(`  ERRO: ${erro.message}`);
  }
  console.log();
  await new Promise((x) => setTimeout(x, 300));
}

// ---------------------------------------------------------------------------
// 4. A HIPOTESE: a antecipacao resolve DIFERENTE da fila
// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();
console.log('  Se "Medication" NAO esta na playlist e a tela mostra esse nome, entao a');
console.log('  ANTECIPACAO (`talvezPrepararProxima`, `app.js:3206`) resolveu uma faixa');
console.log('  que a fila nao pediu.');
console.log();
console.log('  **Isso seria um defeito de sequencia:** a fila avanca em uma ordem, e a');
console.log('  antecipacao entrega outra. O `guardar` da antecipacao existe justamente');
console.log('  para recusar quando a fila mudou (`crossfade-antecipacao.mjs`) — e ele');
console.log('  pode nao estar cobrindo este caso.');
console.log();
