// A CONSULTA COM MULTIPLOS ARTISTAS E O DEFEITO?
//
// ===========================================================================
// O ACHADO, medido
// ===========================================================================
// A playlist do operador (100 faixas) teve ~40% de falhas. E o padrao era:
// **as que falham tem MAIS DE UM artista.**
//
// A mesma faixa, 4 consultas:
//
//   "FE!N (feat. Playboi Carti)" / "Travis Scott, Playboi Carti"   NENHUM  4322ms
//   "FE!N"                       / "Travis Scott"                   full    1728ms
//   "FE!N"                       / "Travis Scott, Playboi Carti"    NENHUM  3957ms
//   "FE!N (feat. Playboi Carti)" / "Travis Scott"                   full    3529ms
//
// **A variavel nao e o `feat.` — e a VIRGULA.** As duas linhas que falham tem
// lista de artistas; as duas que funcionam tem um artista so.
//
// E a origem: `playlist-import-providers.mjs:123`
//
//     creator = (track?.artists ?? []).map(a => a?.name).join(", ");
//
// ===========================================================================
// O QUE ESTE SCRIPT FAZ
// ===========================================================================
// Mede as DUAS variantes numa AMOSTRA GRANDE — nao numa faixa. Escolher pela
// amostra de 1 e o erro que eu ja cometi hoje.
//
//   A) como esta hoje : titulo inteiro + todos os artistas com virgula
//   B) so o primeiro  : titulo inteiro + o primeiro artista
//   C) sem o feat.    : titulo limpo  + o primeiro artista
//
// Roda com: node sondas/medir-consulta-com-varios-artistas.mjs
const PLAYLIST = process.argv[2] ?? '2Bu09mvyrvbfTGmcc6qKbm';
const BASE = 'http://127.0.0.1:4173';
const AMOSTRA = Number(process.argv[3] ?? 12);

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// 1. Importa e separa as faixas COM e SEM multiplos artistas
// ---------------------------------------------------------------------------
const resposta = await fetch(`${BASE}/api/playlist-import`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ provider: 'spotify', id: PLAYLIST, publicPreview: true }),
});
const importado = await resposta.json();
const faixas = importado.tracks ?? [];

const comVirgula = faixas.filter((f) => String(f.creator ?? '').includes(','));
const semVirgula = faixas.filter((f) => !String(f.creator ?? '').includes(','));

console.log('='.repeat(92));
console.log('A CONSULTA COM MULTIPLOS ARTISTAS E O DEFEITO?');
console.log('='.repeat(92));
console.log();
console.log(`  playlist              : ${importado.name}`);
console.log(`  faixas                : ${faixas.length}`);
console.log(`  com MAIS de 1 artista : ${comVirgula.length}`);
console.log(`  com 1 artista so      : ${semVirgula.length}`);
console.log();

/**
 * Resolve uma faixa. Devolve o escopo e o tempo.
 */
async function resolver(titulo, artista, duracao) {
  const url = new URL(`${BASE}/api/music-resolve`);
  url.searchParams.set('title', titulo);
  url.searchParams.set('artist', artista);
  if (duracao) url.searchParams.set('durationSeconds', String(Math.round(duracao)));
  const t0 = Date.now();
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const d = await r.json();
    return { escopo: d?.item?.playbackScope ?? 'NENHUM', nome: d?.item?.name ?? null, ms: Date.now() - t0 };
  } catch (erro) {
    return { escopo: 'ERRO', nome: null, ms: Date.now() - t0, erro: erro.message };
  }
}

/** Tira o `(feat. ...)`, `[feat. ...]`, `- feat. ...` do titulo. */
function semFeat(titulo) {
  return String(titulo)
    .replace(/\s*[([]\s*(?:feat|ft|with|com)\.?\s[^)\]]*[)\]]/gi, '')
    .replace(/\s*-\s*(?:feat|ft|with|com)\.?\s.*$/gi, '')
    .trim();
}

// ---------------------------------------------------------------------------
// 2. A AMOSTRA — so as que tem virgula, que sao as suspeitas
// ---------------------------------------------------------------------------
const alvo = comVirgula.length >= AMOSTRA ? comVirgula.slice(0, AMOSTRA) : comVirgula;

console.log('-'.repeat(92));
console.log(`AS ${alvo.length} FAIXAS SUSPEITAS — a mesma faixa, as tres consultas`);
console.log('-'.repeat(92));
console.log();

const placar = { A: { full: 0, total: 0 }, B: { full: 0, total: 0 }, C: { full: 0, total: 0 } };
const detalhes = [];

for (let i = 0; i < alvo.length; i += 1) {
  const f = alvo[i];
  const primeiro = String(f.creator ?? '').split(',')[0].trim();
  const limpo = semFeat(f.name);

  const A = await resolver(f.name, f.creator, f.durationSeconds);
  await esperar(200);
  const B = await resolver(f.name, primeiro, f.durationSeconds);
  await esperar(200);
  const C = await resolver(limpo, primeiro, f.durationSeconds);

  placar.A.total += 1; placar.B.total += 1; placar.C.total += 1;
  if (A.escopo === 'full') placar.A.full += 1;
  if (B.escopo === 'full') placar.B.full += 1;
  if (C.escopo === 'full') placar.C.full += 1;

  const marca = (e) => (e === 'full' ? 'full' : e === 'preview' ? 'PREV' : '  - ');
  console.log(`  ${String(i + 1).padStart(2)}. ${String(f.name).slice(0, 38).padEnd(38)}`);
  console.log(`      A hoje    ${marca(A.escopo)}  ${String(A.ms).padStart(5)}ms   "${f.creator}"`);
  console.log(`      B 1o art  ${marca(B.escopo)}  ${String(B.ms).padStart(5)}ms   "${primeiro}"`);
  console.log(`      C + limpo ${marca(C.escopo)}  ${String(C.ms).padStart(5)}ms   "${limpo}"`);

  detalhes.push({ nome: f.name, A: A.escopo, B: B.escopo, C: C.escopo });
  if (i < alvo.length - 1) await esperar(250);
}

// ---------------------------------------------------------------------------
// 3. O PLACAR
// ---------------------------------------------------------------------------
console.log();
console.log('='.repeat(92));
console.log('O PLACAR — quantas resolvem COMPLETAS em cada variante');
console.log('='.repeat(92));
console.log();

const linha = (rotulo, r) => {
  const pct = r.total ? ((r.full / r.total) * 100).toFixed(0) : '0';
  const barra = '#'.repeat(Math.round((r.full / Math.max(r.total, 1)) * 40)).padEnd(40, '.');
  console.log(`  ${rotulo.padEnd(22)} ${String(r.full).padStart(3)}/${String(r.total).padEnd(3)}  ${String(pct).padStart(3)}%  ${barra}`);
};

linha('A) como esta hoje', placar.A);
linha('B) so o 1o artista', placar.B);
linha('C) 1o artista + limpo', placar.C);
console.log();

// ---------------------------------------------------------------------------
// 4. A CONCLUSAO — com o numero
// ---------------------------------------------------------------------------
const ganhoB = placar.B.full - placar.A.full;
const ganhoC = placar.C.full - placar.A.full;

console.log('='.repeat(92));
console.log('A CONCLUSAO');
console.log('='.repeat(92));
console.log();
console.log(`  A -> B (tirar a virgula)   : ${ganhoB >= 0 ? '+' : ''}${ganhoB} faixa(s)`);
console.log(`  A -> C (tirar virgula+feat): ${ganhoC >= 0 ? '+' : ''}${ganhoC} faixa(s)`);
console.log();

if (ganhoB > 0) {
  console.log('  **A virgula e o defeito.** Cortar no primeiro artista recupera faixas');
  console.log('  que a fonte TEM — a consulta e que nao casava.');
} else if (ganhoB === 0 && ganhoC === 0) {
  console.log('  **A virgula NAO e o defeito.** Nenhuma variante melhorou — as faixas');
  console.log('  realmente nao estao na fonte por este caminho.');
} else {
  console.log('  **Resultado misto** — ver a tabela acima.');
}

const previas = detalhes.filter((d) => d.A === 'preview' || d.B === 'preview' || d.C === 'preview');
console.log();
console.log(`  faixas que resolveram como PREVIA em alguma variante: ${previas.length}`);
if (previas.length) {
  console.log('  **Isto violaria o ADR-003 se fosse usado para tocar.**');
  for (const p of previas.slice(0, 10)) console.log(`    ${p.nome}`);
}
console.log();
