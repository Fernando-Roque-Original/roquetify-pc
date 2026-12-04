// language: JavaScript — por que a sessao gravada nao restaura?
//
// A sonda `diagnosticar-fila.mjs` mostrou:
//   sessaoAindaGravada = true      (a chave existe)
//   sessaoTemCurrent   = false     (o conteudo virou outra coisa)
//   sessaoTemFila      = 0
//
// Ou seja: o app REESCREVEU a sessao com conteudo vazio. Este script isola
// QUAL elo da cadeia falha, em Node puro, sem navegador.
//
// Roda com: node sondas/investigar-restauracao.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');

const { normalizePlaybackSession } = await import(
  'file:///' + join(APP, 'src', 'session.js').replace(/\\/g, '/')
);

// A sessao EXATA que a sonda gravou.
const faixas = [
  { id: 'sonda:A', name: 'Alfa', creator: 'Banda A', streamUrl: 'audius:sondaA' },
  { id: 'sonda:B', name: 'Bravo', creator: 'Banda B', streamUrl: 'audius:sondaB' },
];
const sessao = {
  currentTrack: faixas[0],
  queueTracks: faixas,
  position: 0, volume: 0.8, playbackRate: 1,
  shuffleEnabled: false, repeatMode: 0, savedAt: Date.now(),
};

console.log('='.repeat(78));
console.log('1. A sessao passa em normalizePlaybackSession?');
console.log('='.repeat(78));
const r = normalizePlaybackSession(sessao);
console.log('  currentTrack : ' + (r.currentTrack ? r.currentTrack.name : 'NULO'));
console.log('  queueTracks  : ' + r.queueTracks.length + ' faixas');
console.log('  ordem        : ' + JSON.stringify(r.queueTracks.map((t) => t.name)));
console.log();

const restaurou = Boolean(r.currentTrack) && r.queueTracks.length > 0;
console.log('  ==> ' + (restaurou ? 'A RESTAURACAO FUNCIONA em Node' : 'A RESTAURACAO FALHA — a causa esta aqui'));
console.log();

// ---------------------------------------------------------------------------
// 2. O que o app GRAVA depois, que apaga a fila?
// ---------------------------------------------------------------------------
console.log('='.repeat(78));
console.log('2. O que o app grava quando NAO restaurou (flushPlaybackSession)');
console.log('='.repeat(78));

// Reproduz `flushPlaybackSession` com o estado pos-falha: currentTrack nulo e
// queueTracks vazio. E o que a sonda observou.
const appJs = readFileSync(join(APP, 'src', 'app.js'), 'utf8');

console.log('  `flushPlaybackSession` grava:');
console.log('    currentTrack: currentTrack ? storeableTrack(currentTrack) : null');
console.log('    queueTracks : queueTracks.map(storeableTrack)');
console.log();
console.log('  Com currentTrack = null e queueTracks = [], o que fica gravado e');
console.log('  exatamente o que a sonda viu: `currentTrack: null`, `queueTracks: []`.');
console.log();

// ---------------------------------------------------------------------------
// 3. Quem dispara o flush no boot?
// ---------------------------------------------------------------------------
console.log('='.repeat(78));
console.log('3. Quem grava a sessao no boot, antes de restaurar?');
console.log('='.repeat(78));

const chamadas = [...appJs.matchAll(/savePlaybackSession\(\)|flushPlaybackSession\(\)|writeStored\(SESSION_KEY/g)]
  .map((m) => {
    const antes = appJs.slice(0, m.index);
    const linha = antes.split('\n').length;
    const contexto = appJs.split('\n')[linha - 1].trim().slice(0, 72);
    return { linha, chamada: m[0], contexto };
  })
  .sort((a, b) => a.linha - b.linha);

for (const c of chamadas) {
  console.log(`  L${String(c.linha).padStart(5)}  ${c.chamada.padEnd(24)} ${c.contexto}`);
}

console.log();
console.log('='.repeat(78));
console.log('4. Onde `restorePlaybackSession()` e chamada');
console.log('='.repeat(78));
const lr = appJs.split('\n').findIndex((l) => l.includes('restorePlaybackSession();')) + 1;
console.log('  L' + lr + ' — no boot, apos ' + appJs.split('\n').slice(0, lr - 1).filter((l) => l.includes('();')).slice(-2).map((l) => l.trim().slice(0, 40)).join(' | '));

// ---------------------------------------------------------------------------
// 4. A HIPOTESE
// ---------------------------------------------------------------------------
console.log();
console.log('='.repeat(78));
console.log('HIPOTESE');
console.log('='.repeat(78));
console.log();
console.log('  A sessao NAO chega ao `restorePlaybackSession`. Se algo chama');
console.log('  `savePlaybackSession()` ANTES dele, o app grava o estado vazio por');
console.log('  cima da sessao do usuario — e a fila evapora.');
console.log();
console.log('  Se a restauracao FALHAR por qualquer motivo (um erro antes dela, uma');
console.log('  excecao em `normalizePlaybackSession`), o mesmo acontece: o app');
console.log('  grava vazio depois.');
console.log();
console.log('  ISTO E UM DEFEITO, nao um efeito da sonda: existe um caminho em que');
console.log('  a fila persistida do usuario e APAGADA por uma gravacao vazia.');
