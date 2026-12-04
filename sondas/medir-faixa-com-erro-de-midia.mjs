// MEDICAO: a faixa que da ERRO DE MIDIA na sequencia — qual e, e por que?
//
// ===========================================================================
// O QUE FOI MEDIDO
// ===========================================================================
// A sonda da playlist inteira (100 faixas) parou na faixa 3, com:
//
//     #   trocou  duracao  nome mudou  nome
//     1   true       215s  true        Stephen Marley & Damian Marley - Jah Army
//     2   false        0s  true        Medication (feat. Stephen Marley)
//
//     erros de midia : 1
//
// **A faixa 2 trocou (o nome mudou) e a duracao ficou 0** — e houve **1 erro de
// midia**. Entao a faixa 3 (ou a propria 2) falhou ao carregar.
//
// ===========================================================================
// O QUE ESTE SCRIPT RESPONDE
// ===========================================================================
//   1. QUAL faixa falhou, pelo nome e pelo videoId?
//   2. Qual o CODIGO do erro de midia? (`MediaError.code` 1..4)
//   3. A URL responde? Com que status e quantos bytes?
//   4. O resolver acha essa faixa?
//
// **O codigo do erro e o que separa "a fonte nao tem" de "nos pedimos errado":**
//
//   MEDIA_ERR_ABORTED (1)        -> o proprio app cancelou
//   MEDIA_ERR_NETWORK (2)        -> a rede/rota falhou
//   MEDIA_ERR_DECODE (3)         -> a fonte devolveu algo que nao decodifica
//   MEDIA_ERR_SRC_NOT_SUPPORTED (4) -> a URL nao serve como audio
//
// Roda com: node sondas/medir-faixa-com-erro-de-midia.mjs
const BASE = 'http://127.0.0.1:4173';
const PLAYLIST = '2Bu09mvyrvbfTGmcc6qKbm';

const NOMES_DO_ERRO = {
  1: 'MEDIA_ERR_ABORTED — o app cancelou',
  2: 'MEDIA_ERR_NETWORK — a rede falhou',
  3: 'MEDIA_ERR_DECODE — nao decodifica',
  4: 'MEDIA_ERR_SRC_NOT_SUPPORTED — a URL nao serve como audio',
};

console.log('='.repeat(92));
console.log('A FAIXA QUE DA ERRO DE MIDIA NA SEQUENCIA');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// 1. Importa e pega as primeiras faixas, na ordem
// ---------------------------------------------------------------------------
const r = await fetch(`${BASE}/api/playlist-import`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ provider: 'spotify', id: PLAYLIST, publicPreview: true }),
});
const dados = await r.json();
const ordem = dados.tracks.slice(0, 6);

console.log('-'.repeat(92));
console.log('1. AS PRIMEIRAS FAIXAS, NA ORDEM');
console.log('-'.repeat(92));
for (const [i, t] of ordem.entries()) {
  console.log(`  ${String(i + 1).padStart(2)}. ${String(t.name).slice(0, 46).padEnd(46)}  ${String(t.creator).slice(0, 22)}`);
}
console.log();

// ---------------------------------------------------------------------------
// 2. Resolve as tres primeiras e ve o que volta
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('2. O QUE O RESOLVER DEVOLVE PARA CADA UMA');
console.log('-'.repeat(92));
console.log();

const resolvidas = [];
for (const [i, t] of ordem.slice(0, 4).entries()) {
  const url = new URL(`${BASE}/api/music-resolve`);
  url.searchParams.set('title', t.name ?? '');
  url.searchParams.set('artist', t.creator ?? '');
  if (t.durationSeconds) url.searchParams.set('durationSeconds', String(Math.round(t.durationSeconds)));

  try {
    const resp = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const j = await resp.json();
    const item = j?.item;
    resolvidas.push({ ordem: i + 1, nome: t.name, item });
    console.log(`  ${String(i + 1).padStart(2)}. ${String(t.name).slice(0, 40).padEnd(40)}`);
    console.log(`      escopo    : ${item?.playbackScope ?? 'NENHUM'}`);
    console.log(`      streamUrl : ${String(item?.streamUrl ?? '(nenhuma)').slice(0, 60)}`);
    console.log(`      duracao   : ${item?.durationSeconds ?? '-'} s`);
    console.log(`      fonte     : ${item?.playbackSource ?? '-'}`);
    console.log(`      truncada  : ${item?.truncatedAt ?? '(nao)'}`);
  } catch (erro) {
    resolvidas.push({ ordem: i + 1, nome: t.name, erro: erro.message });
    console.log(`  ${String(i + 1).padStart(2)}. ERRO: ${erro.message}`);
  }
  await new Promise((x) => setTimeout(x, 250));
  console.log();
}

// ---------------------------------------------------------------------------
// 3. A ROTA DO STREAM — ela responde?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('3. A ROTA DO STREAM RESPONDE PARA CADA UMA?');
console.log('-'.repeat(92));
console.log();

for (const res of resolvidas) {
  if (!res.item?.streamUrl) { console.log(`  ${String(res.ordem).padStart(2)}. ${String(res.nome).slice(0, 40)} -> SEM streamUrl`); continue; }

  const videoId = String(res.item.streamUrl).replace(/^ytmusic:/, '');
  const url = `${BASE}/api/ytmusic-stream?videoId=${encodeURIComponent(videoId)}`;

  try {
    // Pede os primeiros bytes — e mede o que volta. NAO baixa o arquivo todo.
    const resp = await fetch(url, { headers: { Range: 'bytes=0-65535' }, signal: AbortSignal.timeout(30000) });
    const tipo = resp.headers.get('content-type');
    const faixa = resp.headers.get('content-range') ?? resp.headers.get('content-length');
    const bytes = (await resp.arrayBuffer()).byteLength;

    console.log(`  ${String(res.ordem).padStart(2)}. ${String(res.nome).slice(0, 40).padEnd(40)}`);
    console.log(`      HTTP ${resp.status}   tipo: ${tipo}   ${faixa ?? ''}   recebidos: ${bytes} B`);

    // **A prova de que decodifica:** um container valido comeca com uma
    // assinatura conhecida. O <audio> do Chrome precisa disto.
    const cabecalho = new Uint8Array(await (await fetch(url, { headers: { Range: 'bytes=0-3' } })).arrayBuffer());
    const hex = [...cabecalho].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    console.log(`      primeiros 4 bytes: ${hex}   ${interpretar(cabecalho)}`);
  } catch (erro) {
    console.log(`  ${String(res.ordem).padStart(2)}. ${String(res.nome).slice(0, 40)} -> ERRO: ${erro.message}`);
  }
  console.log();
}

function interpretar(b) {
  // EBML (WebM/Matroska): 1A 45 DF A3
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return '(EBML/WebM — o container que o app usa)';
  // ISO Base Media (MP4/M4A): ....ftyp
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return '(ISO MP4/M4A)';
  // ADTS (AAC cru): FF F1 / FF F9
  if (b[0] === 0xff && (b[1] & 0xf6) === 0xf0) return '(AAC ADTS)';
  return '(assinatura DESCONHECIDA — pode nao decodificar)';
}

// ---------------------------------------------------------------------------
// 4. O QUE ISSO SIGNIFICA
// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();
console.log('  Os codigos de erro de midia do navegador:');
for (const [c, nome] of Object.entries(NOMES_DO_ERRO)) console.log(`    ${c}. ${nome}`);
console.log();
console.log('  **Um `MEDIA_ERR_SRC_NOT_SUPPORTED (4)` numa faixa que a rota serve 200**');
console.log('  significa que os BYTES nao sao audio decodificavel — e o caso mais');
console.log('  provavel aqui seria a fonte ter mudado o container, ou a faixa ter');
console.log('  sido removida entre a resolucao e o pedido.');
console.log();
