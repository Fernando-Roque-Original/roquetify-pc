// O NUMERO QUE FECHA A DECISAO: quantas das 84 sao `full` e quantas sao PREVIA?
//
// ===========================================================================
// POR QUE ESTE NUMERO IMPORTA
// ===========================================================================
// MEDIDO: o servidor devolve **84 itens** para "lofi hip hop" com `limit=16`, e
// **`search.js:290` mostra 4 por secao**. O primeiro Audius esta na **posicao 17**.
//
// **As 4 primeiras da secao "Musicas" sao iTunes e Deezer** — e o
// `/api/providers` declara os dois como:
//
//     itunes  audioScope=preview  previewSeconds=30  seekable=False
//     deezer  audioScope=preview  previewSeconds=30  seekable=False
//
// **A pergunta que decide qual correcao aplicar:**
//
//   - se a MAIORIA das 84 e previa, mostrar 4 nao e o problema — o problema e
//     que quase nao ha opcao completa na lista;
//   - se a MAIORIA e completa, entao a tela esta mostrando justamente a minoria
//     ruim, e ha muito a ganhar mexendo na ORDEM ou no CORTE.
//
// **Sem este numero, qualquer escolha entre as opcoes A-E e palpite.**
//
// ===========================================================================
// COMO MEDIR — sem resolver 84 faixas (que custaria ~2 minutos de rede)
// ===========================================================================
// **O `playbackScope` vem do PROPRIO item**, e a rota ja o devolve. Medido em
// `playback-contract.mjs:26`:
//
//     scope: item?.playbackScope ?? provider.scope ?? provider.audioScope ?? "full"
//
// Entao se le o `playbackScope` de cada item, e cai para o escopo do PROVEDOR
// quando o item nao declara — que e exatamente a regra do app.
//
// **E a ordem importa:** este script conta tambem QUANTOS dos que a tela MOSTRA
// (as 4 primeiras de cada secao) sao completos.
//
// Roda com: node sondas/medir-completude-da-busca.mjs

const BASE = 'http://127.0.0.1:4173';
const CONSULTAS = ['lofi hip hop', 'jazz', 'the weeknd', 'rock'];

console.log('='.repeat(92));
console.log('QUANTAS DAS 84 SAO COMPLETAS, E QUANTAS SAO PREVIA?');
console.log('='.repeat(92));
console.log();

// ---------------------------------------------------------------------------
// 1. O escopo por PROVEDOR — a mesma tabela que o app usa
// ---------------------------------------------------------------------------
const provedores = await fetch(`${BASE}/api/providers`).then((r) => r.json());
const escopoDoProvedor = new Map();
for (const p of provedores.providers ?? []) {
  escopoDoProvedor.set(String(p.id), {
    scope: String(p.audioScope ?? 'full'),
    seconds: Number(p.previewSeconds) || 0,
  });
}

console.log('  escopo por provedor (a tabela do /api/providers):');
for (const [id, e] of escopoDoProvedor) {
  const marca = e.scope === 'full' ? 'COMPLETO' : e.scope.toUpperCase();
  console.log(`    ${id.padEnd(18)} ${String(e.scope).padEnd(9)} ${e.seconds ? `${e.seconds}s` : ''}  ${marca}`);
}
console.log();

/**
 * O escopo de um item — **a MESMA regra do `playback-contract.mjs:26`.**
 *
 * `item.playbackScope` primeiro; se nao houver, o escopo do PROVEDOR; e `full`
 * como ultimo recurso. Reproduzir a regra aqui e proposital: **um numero
 * calculado por uma regra diferente da do app nao serve para decidir sobre o app.**
 */
function escopoDoItem(item) {
  if (item?.playbackScope) return String(item.playbackScope);
  const provedor = escopoDoProvedor.get(String(item?.source ?? item?.playbackSource ?? ''));
  return provedor?.scope ?? 'full';
}

// ---------------------------------------------------------------------------
// 2. Mede cada consulta
// ---------------------------------------------------------------------------
const resumo = [];

for (const termo of CONSULTAS) {
  const url = new URL(`${BASE}/api/music-search`);
  url.searchParams.set('q', termo);
  url.searchParams.set('category', 'tracks');
  url.searchParams.set('limit', '16');     // o `PAGE_SIZE` do app (`app.js:42`)

  const r = await fetch(url, { signal: AbortSignal.timeout(45000) });
  const dados = await r.json();
  const itens = dados.items ?? [];

  const porEscopo = {};
  const porFonte = {};
  for (const it of itens) {
    const e = escopoDoItem(it);
    porEscopo[e] = (porEscopo[e] ?? 0) + 1;
    const f = String(it.source ?? '?');
    porFonte[f] = porFonte[f] ?? { total: 0, full: 0, preview: 0 };
    porFonte[f].total += 1;
    if (e === 'full') porFonte[f].full += 1;
    if (e === 'preview') porFonte[f].preview += 1;
  }

  // **E O QUE A TELA MOSTRA:** as 4 primeiras, que sao o corte da `search.js:290`.
  const asQuatro = itens.slice(0, 4).map((it) => ({
    posicao: itens.indexOf(it) + 1,
    fonte: it.source,
    escopo: escopoDoItem(it),
    nome: it.name,
  }));

  const posPrimeiroFull = itens.findIndex((it) => escopoDoItem(it) === 'full') + 1;

  resumo.push({ termo, total: itens.length, porEscopo, porFonte, asQuatro, posPrimeiroFull });

  console.log('-'.repeat(92));
  console.log(`"${termo}"  —  ${itens.length} itens`);
  console.log('-'.repeat(92));
  console.log(`  por escopo : ${Object.entries(porEscopo).map(([e, n]) => `${e}(${n})`).join('  ')}`);
  console.log(`  por fonte  :`);
  for (const [f, c] of Object.entries(porFonte).sort((a, b) => b[1].total - a[1].total)) {
    const pct = ((c.full / c.total) * 100).toFixed(0);
    console.log(`    ${f.padEnd(18)} ${String(c.total).padStart(3)} itens   full ${String(c.full).padStart(3)} (${pct.padStart(3)}%)   preview ${c.preview}`);
  }
  console.log();
  console.log(`  **O QUE A TELA MOSTRA** (as 4 primeiras, o corte da search.js:290):`);
  for (const a of asQuatro) {
    const marca = a.escopo === 'full' ? 'COMPLETO' : a.escopo.toUpperCase();
    console.log(`    ${String(a.posicao).padStart(2)}. [${String(a.fonte).padEnd(14)}] ${String(a.escopo).padEnd(8)} ${marca.padEnd(9)} ${String(a.nome).slice(0, 36)}`);
  }
  console.log(`  **posicao do PRIMEIRO item completo: ${posPrimeiroFull === 0 ? '(nenhum)' : posPrimeiroFull}**`);
  console.log();
  await new Promise((x) => setTimeout(x, 400));
}

// ---------------------------------------------------------------------------
// 3. A SOMA — o numero que decide
// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('A SOMA DAS QUATRO CONSULTAS');
console.log('='.repeat(92));
console.log();

let totalGeral = 0; const geral = {};
for (const r of resumo) {
  totalGeral += r.total;
  for (const [e, n] of Object.entries(r.porEscopo)) geral[e] = (geral[e] ?? 0) + n;
}

console.log(`  itens no total : ${totalGeral}`);
for (const [e, n] of Object.entries(geral).sort((a, b) => b[1] - a[1])) {
  const pct = ((n / totalGeral) * 100).toFixed(1);
  const barra = '#'.repeat(Math.round((n / totalGeral) * 40)).padEnd(40, '.');
  console.log(`  ${String(e).padEnd(12)} ${String(n).padStart(4)}  ${pct.padStart(5)}%  ${barra}`);
}
console.log();

const completos = geral.full ?? 0;
const previas = geral.preview ?? 0;
const outros = totalGeral - completos - previas;

console.log(`  COMPLETOS : ${completos}`);
console.log(`  PREVIAS   : ${previas}`);
console.log(`  outros    : ${outros}  (partial, live, metadata...)`);
console.log();

// ---------------------------------------------------------------------------
// 4. A LEITURA — qual opcao o numero sustenta
// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();

if (completos === 0) {
  console.log('  **NENHUM item completo na busca.** A tela nao tem o que mostrar de bom —');
  console.log('  o problema nao e a ORDEM nem o CORTE: e nao haver opcao completa.');
  console.log('  >>> A opcao E (priorizar na cascata do resolver) e a unica que serve.');
} else if (completos >= totalGeral * 0.5) {
  console.log(`  **A MAIORIA e completa (${completos} de ${totalGeral}).**`);
  console.log('  Entao a tela esta mostrando a MINORIA ruim — ha muito a ganhar');
  console.log('  mexendo na ORDEM (B) ou no que entra na secao (C).');
} else {
  console.log(`  **A MINORIA e completa (${completos} de ${totalGeral}).**`);
  console.log('  O corte (A) ou a marcacao (D) ajudam, mas nao resolvem:');
  console.log('  **a maior parte da lista e previa.**');
  console.log('  >>> O caminho e o RESOLVER (E) — trocar a previa pela faixa completa');
  console.log('      quando o usuario pede para tocar.');
}
console.log();

const posicoes = resumo.map((r) => r.posPrimeiroFull).filter((p) => p > 0);
if (posicoes.length) {
  const media = posicoes.reduce((a, b) => a + b, 0) / posicoes.length;
  console.log(`  posicao media do primeiro COMPLETO : ${media.toFixed(1)}`);
  console.log(`  (a tela mostra 4 — ${media > 4 ? 'o primeiro completo esta FORA da amostra' : 'o primeiro completo entra na amostra'})`);
}
console.log();
