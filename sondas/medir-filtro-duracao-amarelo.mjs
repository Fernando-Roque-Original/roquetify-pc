// language: JavaScript — o filtro de duracao esta rejeitando a musica CERTA?
//
// ===========================================================================
// O DEFEITO MEDIDO
// ===========================================================================
// AmarElo / Emicida, com a duracao REAL do catalogo:
//
//   durationSeconds=  0  -> HTTP 200   youtube-music  full  321s   OK
//   durationSeconds=276  -> HTTP 404   <- a duracao real do catalogo
//
// E o filtro esta em `src/recording-candidates.mjs:6`:
//
//   recordingDurationMatches(expected, actual) {
//     Math.abs(expected - actual) <= Math.max(12, expected * .10)
//   }
//
// Para AmarElo: |276 - 321| = 45, e a tolerancia e max(12, 27.6) = 27.6.
// 45 > 27.6, entao o candidato e DESCARTADO pelo `.filter()` em
// server.mjs:922 — antes de qualquer tentativa.
//
// ===========================================================================
// A TENSAO REAL, e nao se resolve afrouxando o numero
// ===========================================================================
// O filtro existe por um motivo bom: sem ele, o resolver aceitaria qualquer
// video com o mesmo titulo — ao vivo, cover, remix longo. Foi esse defeito que
// o caso "adele hello" documentou.
//
// Mas ele tambem transforma DISCORDANCIA DE METADADO em musica que nao toca.
// O catalogo diz 276 s, o YouTube diz 321 s — e o YouTube provavelmente esta
// certo, porque 321 s e a duracao real da faixa.
//
// AFROUXAR O NUMERO traria de volta o defeito dos covers. A saida e outra:
// quando o filtro rejeita TUDO, tentar mesmo assim o melhor candidato por
// IDENTIDADE — e marcar o resultado para a interface poder avisar.
//
// Este script mede essa hipotese ANTES de qualquer alteracao.
//
// Roda com: node sondas/medir-filtro-duracao-amarelo.mjs
import { recordingDurationMatches } from '../src/recording-candidates.mjs';

const CASOS = [
  // Do mundo real, medidos agora.
  { titulo: 'AmarElo', artista: 'Emicida', catalogo: 276, youtube: 321, real: true },
  { titulo: 'Get Lucky', artista: 'Daft Punk', catalogo: 242, youtube: 249, real: true },
  { titulo: 'Blinding Lights', artista: 'The Weeknd', catalogo: 200, youtube: 202, real: true },
  // Controles: o filtro PRECISA continuar rejeitando estes.
  { titulo: 'Blinding Lights', artista: 'The Weeknd', catalogo: 200, youtube: 3600, real: false, porque: 'ao vivo de 1 hora' },
  { titulo: 'Creep', artista: 'Radiohead', catalogo: 238, youtube: 480, real: false, porque: 'versao estendida' },
  { titulo: 'Hello', artista: 'Adele', catalogo: 295, youtube: 30, real: false, porque: 'previa' },
];

console.log('='.repeat(92));
console.log('O FILTRO DE DURACAO — o que ele aceita e o que ele rejeita');
console.log('='.repeat(92));
console.log();
console.log('  faixa                          cat  yt   diff  tolerancia  filtro   deveria');
console.log('  ' + '-'.repeat(86));

let acertos = 0;
let erros = [];

for (const c of CASOS) {
  const diff = Math.abs(c.catalogo - c.youtube);
  const tol = Math.max(12, c.catalogo * 0.10);
  const aceito = recordingDurationMatches(c.catalogo, c.youtube);
  const correto = aceito === c.real;
  if (correto) acertos += 1;
  else erros.push({ ...c, aceito, diff, tol });

  console.log(
    `  ${String(c.titulo + ' / ' + c.artista).slice(0, 30).padEnd(31)}` +
    `${String(c.catalogo).padStart(4)} ${String(c.youtube).padStart(4)} ` +
    `${String(diff).padStart(5)} ${tol.toFixed(1).padStart(11)} ` +
    `${(aceito ? 'ACEITA' : 'rejeita').padEnd(8)} ` +
    `${c.real ? 'aceitar' : 'rejeitar'}` +
    (correto ? '' : '   <<< ERRO' + (c.porque ? ' (' + c.porque + ')' : ''))
  );
}

console.log();
console.log('='.repeat(92));
console.log(`ACERTOS DO FILTRO: ${acertos}/${CASOS.length}`);
console.log('='.repeat(92));
console.log();

if (erros.length === 0) {
  console.log('  O filtro esta correto em TODOS os casos deste conjunto.');
} else {
  console.log('  O filtro ERRA nestes casos:');
  for (const e of erros) {
    console.log(`    ${e.titulo} / ${e.artista}: cat=${e.catalogo}s yt=${e.youtube}s diff=${e.diff}s tol=${e.tol.toFixed(1)}s`);
    console.log(`        filtro ${e.aceito ? 'ACEITA' : 'rejeita'} mas deveria ${e.real ? 'ACEITAR' : 'rejeitar'}`);
    if (e.porque) console.log(`        motivo: ${e.porque}`);
  }
  console.log();
  console.log('  ==> CONFIRMADO: o filtro rejeita faixa real quando o catalogo erra a duracao.');
  console.log('      E o AmarElo e exatamente esse caso: 276s no catalogo, 321s no YouTube.');
  console.log();
  console.log('  A CORRECAO NAO E AFROUXAR O NUMERO — isso readmitiria o ao vivo de 1 hora.');
  console.log('  E: quando o filtro rejeita TUDO, tentar o melhor por IDENTIDADE e marcar.');
}
console.log();
