// O TESTE QUE O OPERADOR PEDIU: as 100 faixas da playlist dele resolvem COMPLETAS?
//
// ===========================================================================
// O PEDIDO, textual
// ===========================================================================
//   "faz o teste de colocar o link de uma playlist de ela tocar todas as
//    musicas e salvar ela em playlist salvas no nosso app para tocar nele
//    SEM SER AS PREVIAS"
//
//   https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm
//
// ===========================================================================
// O QUE ESTE SCRIPT MEDE — e o que ele NAO mede
// ===========================================================================
// MEDE:
//   1. quantas das 100 faixas resolvem `full` (a regra do ADR-003);
//   2. se alguma resolve `preview` — **violaria o ADR-003**;
//   3. quanto tempo leva para resolver a playlist inteira;
//   4. quantas falham, e por que.
//
// NAO MEDE (e dira isso no fim):
//   - se as faixas TOCAM (isso e a sonda de browser, com o <audio> real);
//   - se a playlist PERSISTE na biblioteca (precisa do localStorage);
//   - se a ordem se mantem ao tocar em sequencia.
//
// **O `fullOnly` do pedido: o servidor NAO conhece esse parametro.** Este script
// mede o que ele faz HOJE, sem inventar um parametro que nao existe.
//
// Roda com: node sondas/medir-playlist-do-operador.mjs
const PLAYLIST = process.argv[2] ?? '2Bu09mvyrvbfTGmcc6qKbm';
const BASE = 'http://127.0.0.1:4173';
const PAUSA_ENTRE = Number(process.argv[3] ?? 250);

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('='.repeat(92));
console.log('A PLAYLIST DO OPERADOR — cada faixa resolve COMPLETA?');
console.log('='.repeat(92));
console.log();
console.log(`  playlist : ${PLAYLIST}`);
console.log();

// ---------------------------------------------------------------------------
// 1. O SERVIDOR ESTA NO AR?  (a licao do EADDRINUSE)
// ---------------------------------------------------------------------------
try {
  const r = await fetch(`${BASE}/`, { signal: AbortSignal.timeout(1500) });
  if (!r.ok) throw new Error(String(r.status));
  console.log('  servidor : ja estava no ar');
} catch {
  console.error(`  [XX] nada atendendo em ${BASE} — suba o servidor antes`);
  process.exit(1);
}
console.log();

// ---------------------------------------------------------------------------
// 2. IMPORTA A PLAYLIST
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('1. A IMPORTACAO');
console.log('-'.repeat(92));

const comecouImport = Date.now();
const resposta = await fetch(`${BASE}/api/playlist-import`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ provider: 'spotify', id: PLAYLIST, publicPreview: true }),
});
const importado = await resposta.json();
const msImport = Date.now() - comecouImport;

if (!resposta.ok || importado.error) {
  console.error(`  [XX] HTTP ${resposta.status}: ${importado.error ?? '(sem erro declarado)'}`);
  process.exit(1);
}

const faixas = importado.tracks ?? [];
console.log(`  nome       : ${importado.name}`);
console.log(`  faixas     : ${faixas.length}`);
console.log(`  tempo      : ${msImport} ms`);
console.log(`  completude : ${JSON.stringify(importado.importCompleteness)}`);
console.log(`  avisos     : ${(importado.warnings ?? []).map((w) => w.code).join(', ') || '(nenhum)'}`);
console.log();

if (!faixas.length) {
  console.log('  [XX] nenhuma faixa importada');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// 3. RESOLVE CADA FAIXA — uma a uma, com pausa
// ---------------------------------------------------------------------------
// A pausa existe de proposito: 100 consultas em rajada podem ser lidas como
// abuso. **O teste tem de medir a capacidade, nao a paciencia do provedor.**
console.log('-'.repeat(92));
console.log(`2. RESOLVENDO AS ${faixas.length} FAIXAS — o teste do ADR-003`);
console.log('-'.repeat(92));
console.log();
console.log('  #    escopo     dur(s)   titulo');
console.log('  ' + '-'.repeat(88));

const resultados = [];
const comecouResolve = Date.now();

for (let i = 0; i < faixas.length; i += 1) {
  const f = faixas[i];
  const numero = String(i + 1).padStart(3);
  const titulo = String(f.name ?? '(sem nome)').slice(0, 46).padEnd(46);

  let linha;
  try {
    const url = new URL(`${BASE}/api/music-resolve`);
    url.searchParams.set('title', f.name ?? '');
    url.searchParams.set('artist', f.creator ?? '');
    if (f.durationSeconds) url.searchParams.set('durationSeconds', String(Math.round(f.durationSeconds)));

    const t0 = Date.now();
    const r = await fetch(url, { signal: AbortSignal.timeout(30000) });
    const dados = await r.json();
    const ms = Date.now() - t0;

    const item = dados?.item;
    const escopo = item?.playbackScope ?? 'NENHUM';
    const dur = item?.durationSeconds ? Number(item.durationSeconds).toFixed(0) : '-';

    resultados.push({
      indice: i + 1, titulo: f.name, artista: f.creator,
      escopo, ms, durationSeconds: item?.durationSeconds ?? null,
      streamUrl: item?.streamUrl ?? null, playbackSource: item?.playbackSource ?? null,
      tempoDeclarado: f.durationSeconds ?? null,
    });

    const marca = escopo === 'full' ? '   ' : (escopo === 'preview' ? ' ! ' : ' X ');
    linha = `${marca}${numero}  ${String(escopo).padEnd(10)} ${String(dur).padStart(5)}   ${titulo}`;
  } catch (erro) {
    resultados.push({ indice: i + 1, titulo: f.name, artista: f.creator, escopo: 'ERRO', erro: erro.message });
    linha = ` X ${numero}  ${'ERRO'.padEnd(10)} ${'-'.padStart(5)}   ${titulo}`;
  }

  console.log(`  ${linha}`);
  if (i < faixas.length - 1) await esperar(PAUSA_ENTRE);
}

const msResolve = Date.now() - comecouResolve;

// ---------------------------------------------------------------------------
// 4. O PLACAR
// ---------------------------------------------------------------------------
const porEscopo = {};
for (const r of resultados) porEscopo[r.escopo] = (porEscopo[r.escopo] ?? 0) + 1;

console.log();
console.log('-'.repeat(92));
console.log('3. O PLACAR');
console.log('-'.repeat(92));
console.log();
for (const [escopo, n] of Object.entries(porEscopo).sort((a, b) => b[1] - a[1])) {
  const pct = ((n / resultados.length) * 100).toFixed(1);
  console.log(`  ${String(escopo).padEnd(12)} ${String(n).padStart(4)}  (${pct}%)`);
}
console.log();

const completas = resultados.filter((r) => r.escopo === 'full');
const previas = resultados.filter((r) => r.escopo === 'preview');
const falhas = resultados.filter((r) => r.escopo !== 'full' && r.escopo !== 'preview');

console.log('-'.repeat(92));
console.log('4. AS METRICAS QUE IMPORTAM');
console.log('-'.repeat(92));
console.log();
console.log(`  faixas na playlist         : ${resultados.length}`);
console.log(`  resolvem COMPLETAS         : ${completas.length}`);
console.log(`  resolvem como PREVIA       : ${previas.length}   ${previas.length ? '<- VIOLA o ADR-003' : '(nenhuma)'}`);
console.log(`  nao resolveram             : ${falhas.length}`);
console.log();
console.log(`  tempo de importacao        : ${(msImport / 1000).toFixed(1)} s`);
console.log(`  tempo de resolucao         : ${(msResolve / 1000).toFixed(1)} s`);
console.log(`  media por faixa            : ${(msResolve / resultados.length / 1000).toFixed(2)} s`);
console.log();

// A taxa de completude e O numero do ADR-003.
const taxa = (completas.length / resultados.length) * 100;
console.log('='.repeat(92));
console.log(`  TAXA DE COMPLETUDE : ${taxa.toFixed(1)}%   (${completas.length}/${resultados.length})`);
console.log('='.repeat(92));
console.log();

if (falhas.length) {
  console.log('-'.repeat(92));
  console.log('AS QUE NAO RESOLVERAM');
  console.log('-'.repeat(92));
  for (const f of falhas.slice(0, 25)) {
    console.log(`  ${String(f.indice).padStart(3)}  ${String(f.escopo).padEnd(10)} ${String(f.titulo).slice(0, 44).padEnd(44)}  ${f.erro ?? ''}`);
  }
  if (falhas.length > 25) console.log(`  ... e mais ${falhas.length - 25}`);
  console.log();
}

if (previas.length) {
  console.log('-'.repeat(92));
  console.log('PREVIAS — isto violaria o ADR-003');
  console.log('-'.repeat(92));
  for (const p of previas) console.log(`  ${String(p.indice).padStart(3)}  ${p.titulo} — ${p.artista}`);
  console.log();
}

// ---------------------------------------------------------------------------
// 5. O QUE NAO FOI MEDIDO
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('O QUE ESTE TESTE NAO MEDE');
console.log('-'.repeat(92));
console.log();
console.log('  - se as faixas TOCAM (precisa do <audio> real, numa sonda de browser)');
console.log('  - se a playlist PERSISTE na biblioteca (precisa do localStorage)');
console.log('  - se a ordem se mantem ao tocar em sequencia');
console.log('  - se as faixas foram SALVAS em "playlists salvas"');
console.log();
