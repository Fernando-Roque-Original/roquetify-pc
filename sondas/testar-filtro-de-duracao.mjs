// language: JavaScript — o filtro de DURACAO e o que faz o resolver falhar?
//
// ===========================================================================
// A HIPOTESE, e de onde ela veio
// ===========================================================================
// O `AmarElo` falhou DUAS vezes com `durationSeconds` real (extraido do
// catalogo) e passou quando mandei `durationSeconds: 0`.
//
// Medi antes:
//
//   resolve?title=AmarElo&artist=Emicida&durationSeconds=200  ->  HTTP 404
//   resolve?title=AmarElo&artist=Emicida&durationSeconds=0    ->  HTTP 200
//
// Se isso se confirmar, o defeito nao e "nao acha a faixa" — e **o filtro de
// duracao rejeitando o candidato certo**. E seria pior do que parece: o
// `durationSeconds` real e o que o catalogo informa, entao o app estaria
// falhando JUSTAMENTE quando tem mais informacao.
//
// Este script testa a mesma faixa com duracoes diferentes, variando so isso.
//
// Roda com: node sondas/testar-filtro-de-duracao.mjs
const BASE = process.env.ROQUETIFY_URL || 'http://127.0.0.1:4173';

// Duracao real do AmarElo (Emicida): 4:36 = 276 s.
// As variacoes cobrem: 0 (sem filtro), o valor real, proximo, e absurdo.
const CASOS = [
  { title: 'AmarElo', artist: 'Emicida', duracoes: [0, 276, 270, 285, 300, 400] },
  { title: 'Get Lucky', artist: 'Daft Punk', duracoes: [0, 242, 240, 250, 369] },
  { title: 'Blinding Lights', artist: 'The Weeknd', duracoes: [0, 200, 195, 210] },
];

console.log('='.repeat(90));
console.log('O FILTRO DE DURACAO FAZ O RESOLVER FALHAR?');
console.log('='.repeat(90));
console.log();

const resumo = [];

for (const caso of CASOS) {
  console.log(`--- ${caso.title} / ${caso.artist} ---`);
  const porDuracao = [];

  for (const d of caso.duracoes) {
    const p = new URLSearchParams({
      title: caso.title, artist: caso.artist, isrc: '',
      catalogSource: 'musicbrainz', durationSeconds: String(d),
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
    const ok = http === 200 && Boolean(item);
    porDuracao.push({ d, http, ok, ms, erro: corpo.error });

    const detalhe = ok
      ? `${item.playbackSource ?? item.source} / ${item.playbackScope ?? '?'} / ${item.durationSeconds ?? '?'}s`
      : (corpo.error ?? '').slice(0, 60);
    console.log(`  durationSeconds=${String(d).padStart(4)}  HTTP ${http}  ${String(ms).padStart(6)}ms  ${ok ? '[ok]' : '[XX]'}  ${detalhe}`);
  }

  const okSemFiltro = porDuracao.find((x) => x.d === 0)?.ok;
  const okComReal = porDuracao.find((x) => x.d !== 0 && x.ok);
  const falhouComReal = porDuracao.filter((x) => x.d !== 0 && !x.ok).length;

  console.log();
  console.log(`  sem filtro (0)        : ${okSemFiltro ? 'RESOLVE' : 'FALHA'}`);
  console.log(`  com filtro real       : ${okComReal ? 'RESOLVE' : 'FALHA'}  (${falhouComReal} de ${porDuracao.length - 1} duracoes falharam)`);
  console.log();

  resumo.push({ caso: caso.title, okSemFiltro, okComReal, falhouComReal, total: porDuracao.length - 1 });
}

console.log('='.repeat(90));
console.log('PLACAR');
console.log('='.repeat(90));
console.log();

const comFiltroFalhou = resumo.filter((r) => r.falhouComReal > 0);
const semFiltroOk = resumo.every((r) => r.okSemFiltro);

console.log(`  com durationSeconds=0   : ${semFiltroOk ? 'TODAS resolveram' : 'alguma falhou'}`);
console.log(`  com filtro de duracao   : ${comFiltroFalhou.length} de ${resumo.length} casos tiveram falha`);
console.log();

if (comFiltroFalhou.length) {
  console.log('  ==> HIPOTESE CONFIRMADA: o filtro de duracao REJEITA candidatos validos.');
  console.log('      O app falha justamente quando tem mais informacao do catalogo.');
  console.log();
  for (const r of comFiltroFalhou) {
    console.log(`      ${r.caso}: ${r.falhouComReal}/${r.total} duracoes falharam`);
  }
} else if (semFiltroOk) {
  console.log('  ==> O filtro NAO e a causa. As falhas anteriores eram intermitentes:');
  console.log('      rede, rate limit ou variacao da propria busca do YouTube.');
  console.log('      Nesse caso a correcao NAO e mexer no filtro — e tratar a falha');
  console.log('      transitoria (repetir, ou cair para outra fonte).');
} else {
  console.log('  ==> Resultado misto. Investigar caso a caso.');
}
console.log();
