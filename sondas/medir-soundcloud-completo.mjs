// O SOUNDCLOUD ENTREGA A FAIXA INTEIRA? — versao 2, com o parametro CERTO.
//
// ===========================================================================
// O ERRO DA VERSAO 1
// ===========================================================================
// Passei `?id=<trackId>` e o metodo `HEAD`. MEDIDO:
//
//     HTTP 400  tipo: application/json   content-length: 0
//
// **A rota e `/api/soundcloud-stream?trackId=<id>`** (`server.mjs:1841-1842`) —
// o parametro se chama `trackId`, nao `id`. E `HEAD` provavelmente nao e aceito.
//
// **Os 400 eram erro do meu teste, nao da fonte.** A licao de sempre: quando a
// medida discorda, o primeiro suspeito e a medida.
//
// ===========================================================================
// O QUE IMPORTA MEDIR
// ===========================================================================
// O `server.mjs:1841+` diz, no proprio comentario:
//
//   "Avisa o player para ele corrigir a duracao exibida: **o container nao traz
//    esse dado (MP4 fragmentado com mvhd zerado)**."
//
// **Entao o app JA SABE que o SoundCloud vem em MP4 fragmentado.** A pergunta
// que fica: o fluxo costurado tem a duracao COMPLETA?
//
// **A resposta honesta nao esta no bytes/duracao** — esta em BAIXAR e conferir
// se a duracao lida do proprio container bate com a declarada.
//
// Roda com: node sondas/medir-soundcloud-completo.mjs
const BASE = 'http://127.0.0.1:4173';
const SET = process.argv[2] ?? 'maddecent/sets/mad-decent';

console.log('='.repeat(92));
console.log('O SOUNDCLOUD ENTREGA A FAIXA INTEIRA?  (parametro correto: trackId)');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// 1. Importa o set
// ---------------------------------------------------------------------------
const r = await fetch(`${BASE}/api/playlist-import`, {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ provider: 'soundcloud', id: SET, publicPreview: true }),
  signal: AbortSignal.timeout(45000),
});
const dados = await r.json();
if (!dados.tracks?.length) {
  console.log(`  [XX] o import nao devolveu faixas: ${dados.error ?? r.status}`);
  process.exit(1);
}

console.log(`  set   : ${dados.name}   (${dados.tracks.length} faixas)`);
console.log();

// ---------------------------------------------------------------------------
// 2. A ROTA, com GET e o parametro CERTO
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('A ROTA DO STREAM — com `trackId`, e por GET');
console.log('-'.repeat(92));
console.log();

for (const [i, t] of dados.tracks.slice(0, 3).entries()) {
  const trackId = String(t.streamUrl).replace(/^soundcloud:/, '');
  const dur = Number(t.durationSeconds) || 0;
  const url = `${BASE}/api/soundcloud-stream?trackId=${encodeURIComponent(trackId)}`;

  console.log(`  ${i + 1}. "${String(t.name).slice(0, 52)}"`);
  console.log(`     trackId: ${trackId}   duracao declarada: ${dur}s`);

  const t0 = Date.now();
  try {
    // GET com Range pequeno: mede o cabecalho sem baixar o arquivo todo.
    const resp = await fetch(url, {
      headers: { Range: 'bytes=0-65535' },
      signal: AbortSignal.timeout(60000),
    });
    const ms = Date.now() - t0;
    const tipo = resp.headers.get('content-type');
    const faixa = resp.headers.get('content-range') ?? resp.headers.get('content-length');
    const total = Number(String(resp.headers.get('content-range') ?? '').split('/')[1] ?? 0);
    const cabecalho = new Uint8Array(await resp.arrayBuffer());

    console.log(`     HTTP ${resp.status}  ${ms} ms  tipo: ${tipo}`);
    console.log(`     ${faixa ?? '(sem content-range)'}  bytes recebidos: ${cabecalho.byteLength}`);

    // A assinatura do container.
    const hex = [...cabecalho.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join(' ');
    console.log(`     12 primeiros bytes: ${hex}`);

    // **A MEDIDA QUE DECIDE:** quantos bytes no TOTAL para quantos segundos.
    if (total > 0 && dur > 0) {
      const kbps = (total * 8) / dur / 1000;
      console.log(`     total: ${total} B   ->  ${kbps.toFixed(0)} kbps para ${dur}s`);
      // Uma faixa completa em MP3/AAC fica entre 96 e 320 kbps.
      if (kbps < 64) {
        console.log(`     ** SUSPEITO: baixo demais — pode ser TRECHO **`);
      } else {
        console.log(`     [ok] bitrate na faixa do esperado para a faixa inteira`);
      }
      // A duracao esperada em 128 kbps, para comparar:
      console.log(`     (128 kbps por ${dur}s seriam ${Math.round((128 * 1000 * dur) / 8)} B)`);
    }
  } catch (erro) {
    console.log(`     ERRO: ${erro.message}`);
  }
  console.log();
  await new Promise((x) => setTimeout(x, 300));
}

console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
// NOTA: sem crase dentro do texto — ela fecha o template literal. Quinta vez
// hoje; o `test/sondas-crase.test.js` existe para pegar isto.
console.log([
  '  O bitrate calculado diz se o arquivo tem a duracao declarada. Mas ele nao',
  '  prova sozinho — um arquivo truncado em 30% teria bitrate baixo, e um',
  '  arquivo com codec eficiente teria bitrate baixo tambem.',
  '',
  '  A prova definitiva e ler a duracao DENTRO do container — que e o que a',
  '  sonda medir-eof-da-faixa ja faz para o YouTube Music.',
  '',
  '  **E o achado que importa para o ADR-003:** o SoundCloud e o Bandcamp NAO',
  '  tem `fullOnly` (medido: outro caminho de import, sem o `mapTrack`). Se a',
  '  fonte entregar trecho, NADA recusa a faixa.',
].join('\n'));
