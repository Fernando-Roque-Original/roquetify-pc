// A PREVIA DA BUSCA JA VIRA FAIXA COMPLETA AO TOCAR?  (a opcao E, medida)
//
// ===========================================================================
// A PERGUNTA QUE DECIDE ENTRE "PRECISA MUDAR A BUSCA" E "NAO PRECISA"
// ===========================================================================
// MEDIDO: a busca mostra 4 itens por secao, e **a posicao media do primeiro
// COMPLETO e 4,3** — a tela pega a previa. **182 de 335 itens sao completos** e
// nao aparecem.
//
// **Duas leituras opostas, e a diferenca e enorme:**
//
//   A) **A previa na busca e um problema de AUDIO.** Clicar nela toca 30 s, e o
//      usuario precisa achar o item completo na lista. -> a busca precisa mudar.
//
//   B) **A previa e so METADADO.** Clicar nela **resolve a faixa completa**, e o
//      iTunes/Deezer servem de identidade enquanto o audio vem do Audius/YouTube
//      Music. -> **a busca esta certa**, e o desenho e o correto: catalogo amplo
//      para ACHAR, resolutor para TOCAR.
//
// **A diferenca entre A e B e o `fullOnly`.** Se a faixa do iTunes entra no
// resolutor com `fullOnly: true`, a previa NUNCA toca — ela vira a completa.
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE — o caminho REAL, sem supor
// ===========================================================================
//   1. pega um item de PREVIA da busca (itunes/deezer)
//   2. manda ele ao `/api/music-resolve` como o app manda
//   3. le o `playbackScope` que volta, e a duracao
//   4. compara com a duracao que o CATALOGO declarou
//
// **Se voltar `full` e a duracao do catalogo, a leitura B esta certa.**
//
// Roda com: node sondas/medir-previa-vira-completa.mjs
const BASE = 'http://127.0.0.1:4173';

console.log('='.repeat(92));
console.log('A PREVIA DA BUSCA VIRA FAIXA COMPLETA AO RESOLVER?');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// 1. Pega itens de PREVIA da busca
// ---------------------------------------------------------------------------
const url = new URL(`${BASE}/api/music-search`);
url.searchParams.set('q', 'lofi hip hop');
url.searchParams.set('category', 'tracks');
url.searchParams.set('limit', '16');
const busca = await (await fetch(url)).json();
const itens = busca.items ?? [];

// **A previa e o que a TELA mostra** — as 4 primeiras da `search.js:290`.
const osQuatro = itens.slice(0, 4);

console.log('-'.repeat(92));
console.log('O QUE A TELA MOSTRA   (as 4 primeiras, o corte da search.js:290)');
console.log('-'.repeat(92));
for (const [i, it] of osQuatro.entries()) {
  console.log(`  ${i + 1}. [${String(it.source).padEnd(14)}] ${String(it.name).slice(0, 40)}  (${it.durationSeconds}s)`);
}
console.log();

// ---------------------------------------------------------------------------
// 2. Manda cada uma ao RESOLVER — como o app faz
// -------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('O QUE O RESOLVER DEVOLVE');
console.log('-'.repeat(92));
console.log();

const resultados = [];

for (const [i, it] of osQuatro.entries()) {
  const u = new URL(`${BASE}/api/music-resolve`);
  u.searchParams.set('title', it.name ?? '');
  u.searchParams.set('artist', it.creator ?? '');
  if (it.durationSeconds) u.searchParams.set('durationSeconds', String(Math.round(it.durationSeconds)));

  const t0 = Date.now();
  let item = null; let erro = null;
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(45000) });
    const j = await r.json();
    item = j?.item ?? null;
  } catch (e) { erro = e.message; }
  const ms = Date.now() - t0;

  const declarada = Number(it.durationSeconds) || 0;
  const resolvida = Number(item?.durationSeconds) || 0;
  const escopo = item?.playbackScope ?? 'NENHUM';

  resultados.push({ posicao: i + 1, fonte: it.source, nome: it.name, declarada, escopo, resolvida, fonteDoAudio: item?.playbackSource ?? item?.source ?? '-', ms, erro });

  console.log(`  ${i + 1}. [${String(it.source).padEnd(12)}] "${String(it.name).slice(0, 34)}"`);
  if (erro) { console.log(`      ERRO: ${erro}`); console.log(); continue; }
  console.log(`      catalogo declarou : ${declarada} s`);
  console.log(`      resolver devolveu : ${escopo}  ${resolvida} s   fonte do audio: ${item?.playbackSource ?? item?.source ?? '-'}`);
  console.log(`      tempo             : ${ms} ms`);
  console.log();
  await new Promise((x) => setTimeout(x, 300));
}

// ---------------------------------------------------------------------------
// 3. A LEITURA — qual das duas hipoteses o numero sustenta
// ---------------------------------------------------------------------------
const completas = resultados.filter((r) => r.escopo === 'full').length;
const previas = resultados.filter((r) => r.escopo === 'preview').length;
const falhas = resultados.filter((r) => r.escopo === 'NENHUM' || r.erro).length;

console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();
console.log(`  das 4 que a tela mostra:`);
console.log(`    viram COMPLETAS ao resolver : ${completas}`);
console.log(`    continuam PREVIA            : ${previas}`);
console.log(`    nao resolveram              : ${falhas}`);
console.log();

if (completas === 4) {
  console.log('  **HIPOTESE B CONFIRMA: a previa da busca e so METADADO.**');
  console.log('  Clicar nela resolve a faixa COMPLETA — o iTunes/Deezer servem de');
  console.log('  identidade, e o audio vem do catalogo completo.');
  console.log();
  console.log('  >>> **A busca NAO precisa mudar.** O desenho esta certo:');
  console.log('      catalogo amplo para ACHAR, resolutor para TOCAR.');
} else if (previas > 0) {
  console.log('  **HIPOTESE A CONFIRMA: a previa TOCA como previa.**');
  console.log(`  ${previas} das 4 continuam previa depois do resolver.`);
  console.log();
  console.log('  >>> **A busca precisa mudar** — ou a ordem, ou o que entra na secao.');
} else {
  console.log('  **Resultado misto ou nao medido.** Ver a tabela acima.');
}
console.log();
