// A FREQUENCIA DO `NENHUM` — quantas faixas da busca o app NAO consegue resolver?
//
// ===========================================================================
// O UNICO DEFEITO REAL QUE SOBROU DA INVESTIGACAO DA BUSCA
// ===========================================================================
// MEDIDO: clicar numa previa do iTunes/Deezer **resolve a faixa COMPLETA** —
// 3 de 4, zero continuam previa. **A busca esta certa.**
//
// **Mas 1 de 4 deu `NENHUM`:** `"Lofi Hip-Hop"` de `"Chill Hip-Hop Beats &
// Coffe Lofi"` — um nome generico que existe para dezenas de faixas, com um
// "artista" que e um catalogo de fundo.
//
// **A pergunta que decide se vale mexer:** qual a FREQUENCIA?
//
//   - se for raro (1 em 20), e o comportamento honesto num caso ambiguo
//   - se for comum (1 em 4), e um buraco na experiencia
//
// **Sem este numero, "recusar e melhor que escolher errado" e uma opiniao.**
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE
// ===========================================================================
// Ele pega os itens que a TELA MOSTRA (as 4 primeiras de cada consulta, que e o
// corte da `search.js:290`) e resolve **todos**, contando:
//
//   - quantos dao `full`      -> a previa virou completa
//   - quantos dao `preview`   -> ficou previa (o defeito que o ADR-003 proibe)
//   - quantos dao `NENHUM`    -> o app recusou
//
// **E a taxa do `NENHUM` e o numero que decide.**
//
// Roda com: node sondas/medir-frequencia-do-nenhum.mjs
const BASE = 'http://127.0.0.1:4173';
const CONSULTAS = ['lofi hip hop', 'jazz', 'the weeknd', 'rock', 'funk brasileiro', 'ac dc'];

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('='.repeat(92));
console.log('A FREQUENCIA DO `NENHUM` — o que a tela mostra, o app consegue tocar?');
console.log('='.repeat(92));
console.log();

const todos = [];

for (const termo of CONSULTAS) {
  const url = new URL(`${BASE}/api/music-search`);
  url.searchParams.set('q', termo);
  url.searchParams.set('category', 'tracks');
  url.searchParams.set('limit', '16');
  const busca = await (await fetch(url)).json();
  const itens = (busca.items ?? []).slice(0, 4);   // o corte da search.js:290

  console.log('-'.repeat(92));
  console.log(`"${termo}"  —  as ${itens.length} que a TELA mostra`);
  console.log('-'.repeat(92));

  for (const [i, it] of itens.entries()) {
    const u = new URL(`${BASE}/api/music-resolve`);
    u.searchParams.set('title', it.name ?? '');
    u.searchParams.set('artist', it.creator ?? '');
    if (it.durationSeconds) u.searchParams.set('durationSeconds', String(Math.round(it.durationSeconds)));

    const t0 = Date.now();
    let item = null;
    try {
      const r = await fetch(u, { signal: AbortSignal.timeout(45000) });
      item = (await r.json())?.item ?? null;
    } catch { /* conta como NENHUM */ }
    const ms = Date.now() - t0;

    const escopo = item?.playbackScope ?? 'NENHUM';
    const marca = escopo === 'full' ? 'COMPLETA' : (escopo === 'preview' ? 'PREVIA  ' : 'NENHUM  ');

    todos.push({ termo, fonte: it.source, nome: it.name, artista: it.creator, escopo, ms, declarada: it.durationSeconds });

    console.log(`  ${i + 1}. ${marca}  ${String(ms).padStart(5)} ms  [${String(it.source).padEnd(12)}] ${String(it.name).slice(0, 38)}`);
    if (escopo === 'NENHUM') console.log(`         artista: "${String(it.creator).slice(0, 56)}"`);
    await esperar(250);
  }
  console.log();
  await esperar(400);
}

// ---------------------------------------------------------------------------
// O PLACAR
// ---------------------------------------------------------------------------
const conta = {};
for (const t of todos) conta[t.escopo] = (conta[t.escopo] ?? 0) + 1;

console.log('='.repeat(92));
console.log('O PLACAR — o que a tela mostra, o app consegue tocar?');
console.log('='.repeat(92));
console.log();
console.log(`  itens resolvidos (o corte da tela) : ${todos.length}`);
console.log();
for (const [e, n] of Object.entries(conta).sort((a, b) => b[1] - a[1])) {
  const pct = ((n / todos.length) * 100).toFixed(1);
  const barra = '#'.repeat(Math.round((n / todos.length) * 40)).padEnd(40, '.');
  console.log(`  ${String(e).padEnd(10)} ${String(n).padStart(3)}  ${pct.padStart(5)}%  ${barra}`);
}
console.log();

const completas = conta.full ?? 0;
const previas = conta.preview ?? 0;
const nenhum = conta.NENHUM ?? 0;
const medias = todos.filter((t) => t.escopo === 'full');
const tempoMedio = medias.length ? medias.reduce((a, t) => a + t.ms, 0) / medias.length : 0;

console.log(`  taxa de sucesso (vira completa) : ${((completas / todos.length) * 100).toFixed(1)}%`);
console.log(`  taxa de PREVIA                  : ${((previas / todos.length) * 100).toFixed(1)}%   ${previas === 0 ? '<- o ADR-003 esta intacto' : '<- VIOLA o ADR-003'}`);
console.log(`  taxa de NENHUM                  : ${((nenhum / todos.length) * 100).toFixed(1)}%`);
console.log(`  tempo medio das que resolvem    : ${tempoMedio.toFixed(0)} ms`);
console.log();

// ---------------------------------------------------------------------------
// A LEITURA
// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('A LEITURA');
console.log('='.repeat(92));
console.log();

// **O ADR-003 e a regra inegociavel — uma previa e um defeito, nao um numero.**
if (previas > 0) {
  console.log(`  **${previas} faixa(s) tocaram como PREVIA — isto viola o ADR-003.**`);
  for (const p of todos.filter((t) => t.escopo === 'preview')) {
    console.log(`    "${p.nome}" (${p.fonte}) — ${p.declarada}s`);
  }
  console.log();
} else {
  console.log('  **Nenhuma previa. O ADR-003 esta intacto no caminho da busca.**');
  console.log();
}

if (nenhum === 0) {
  console.log('  **Todas resolveram.** O `NENHUM` que eu vi era um caso isolado.');
} else if (nenhum <= todos.length * 0.15) {
  console.log(`  **O \`NENHUM\` e RARO (${nenhum} de ${todos.length}).**`);
  console.log('  E o comportamento honesto num caso ambiguo — nomes genericos que');
  console.log('  existem para dezenas de faixas. **Nao vale mexer:** escolher errado');
  console.log('  seria pior que recusar.');
} else {
  console.log(`  **O \`NENHUM\` e COMUM (${nenhum} de ${todos.length}).**`);
  console.log('  **Isto e um buraco na experiencia** — uma em cada');
  console.log(`  ${(todos.length / nenhum).toFixed(1)} faixas que a tela mostra nao toca.`);
  for (const n of todos.filter((t) => t.escopo === 'NENHUM')) {
    console.log(`    "${n.nome}" — artista: "${String(n.artista).slice(0, 40)}"`);
  }
}
console.log();
