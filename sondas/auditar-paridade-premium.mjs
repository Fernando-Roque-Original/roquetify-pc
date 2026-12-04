// language: JavaScript — auditoria de paridade Premium COM EVIDENCIA
//
// ===========================================================================
// POR QUE ESTA AUDITORIA EXISTE
// ===========================================================================
// Minha primeira auditoria de paridade Premium usou `grep` e ERROU:
//
//   "letras sincronizadas por linha — AUSENTE"     <- FALSO, ja estava pronto
//   "sleep timer — existe"                          <- certo
//   "mediaSession — so metadata"                    <- FALSO, tinha handlers
//
// O erro: eu procurei o NOME das coisas e nao o USO. `parseSyncedLyrics`
// existia e era importado, e eu parei ali — sem conferir se a interface
// destacava a linha ativa conforme o audio toca. Destacava, desde antes.
//
// Esta versao exige EVIDENCIA para cada item: a funcao que faz, o ponto exato
// onde e chamada, e o gatilho que a dispara.
//
// Roda com: node sondas/auditar-paridade-premium.mjs
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');
const app = readFileSync(join(APP, 'src', 'app.js'), 'utf8');
const html = readFileSync(join(APP, 'index.html'), 'utf8');

const linhasDe = (texto) => texto.split('\n');

/** Procura um padrao e devolve a LINHA e o CONTEUDO — evidencia, nao booleano. */
function evidencia(fonte, padrao, rotulo) {
  const linhas = linhasDe(fonte);
  const achados = [];
  linhas.forEach((l, i) => { if (padrao.test(l)) achados.push({ n: i + 1, texto: l.trim() }); });
  return { rotulo, achados };
}

const RECURSOS = [
  {
    nome: 'Fila reordenavel por arrastar',
    exige: [
      evidencia(app, /addEventListener\("dragstart"/, 'handler dragstart'),
      evidencia(app, /function reordenarFila/, 'funcao reordenarFila'),
      evidencia(app, /moverAntesDe/, 'usa o modulo de reordenacao'),
    ],
  },
  {
    nome: 'Letras sincronizadas por linha',
    exige: [
      evidencia(app, /parseSyncedLyrics\(/, 'parseia LRC'),
      evidencia(app, /classList\.add\("is-active"\)/, 'destaca a linha ativa'),
      evidencia(app, /activeTimedLineIndex/, 'calcula o indice pelo tempo tocado'),
      evidencia(app, /scrollIntoView/, 'rola ate a linha ativa'),
      evidencia(app, /seekActive\(line\.time\)/, 'clique na linha faz seek'),
    ],
  },
  {
    nome: 'Sleep timer',
    exige: [
      evidencia(html, /id="sleep-timer"/, 'o <select> existe'),
      evidencia(app, /sleepTimer\.addEventListener/, 'handler do timer'),
      evidencia(app, /pauseActive\(\)/, 'pausa ao terminar'),
    ],
  },
  {
    nome: 'Teclas de midia (mediaSession)',
    exige: [
      evidencia(app, /mediaSession\.metadata/, 'metadata'),
      evidencia(app, /setActionHandler/, 'action handlers'),
      evidencia(app, /nexttrack:/, 'proxima faixa'),
      evidencia(app, /seekto:/, 'seek pelas teclas'),
    ],
  },
  {
    nome: 'Prefetch da proxima faixa',
    exige: [
      evidencia(app, /JANELA_PREFETCH/, 'janela declarada'),
      evidencia(app, /talvezPrepararProxima/, 'funcao de preparo'),
      evidencia(app, /queueContinuation\.isReady/, 'consulta se ja esta pronta'),
    ],
  },
  {
    nome: 'Download em arquivo real',
    exige: [
      evidencia(app, /gravarArquivoDeDownload/, 'funcao no renderer'),
      evidencia(app, /roquetifyDesktop/, 'usa a ponte do Electron'),
    ],
  },
  {
    nome: 'Historico de reproducao',
    exige: [
      evidencia(app, /function recordPlayback/, 'registra'),
      evidencia(app, /mergePlaybackHistory/, 'mescla sem duplicar'),
    ],
  },
  {
    nome: 'Velocidade de reproducao',
    exige: [
      evidencia(html, /id="playback-speed"/, 'o <select> existe'),
      evidencia(app, /playbackRate = Number\(playbackSpeed/, 'aplica'),
    ],
  },
  {
    nome: 'Equalizador',
    exige: [
      evidencia(app, /BiquadFilter|createGain|AudioContext/, 'no de audio'),
      evidencia(html, /equaliz/i, 'interface de EQ'),
    ],
  },
  {
    nome: 'Crossfade / gapless',
    exige: [
      evidencia(app, /crossfade|gapless/i, 'logica de transicao'),
    ],
  },
];

console.log('='.repeat(84));
console.log('AUDITORIA DE PARIDADE PREMIUM — com evidencia, nao com grep de nome');
console.log('='.repeat(84));
console.log();

let prontos = 0;
const faltando = [];

for (const r of RECURSOS) {
  // Um recurso conta como EXISTENTE quando TODAS as evidencias aparecem.
  // Exigir todas e proposital: `parseSyncedLyrics` sozinho nao prova que a
  // linha e destacada — foi esse o erro da auditoria anterior.
  const completas = r.exige.filter((e) => e.achados.length > 0);
  const ok = completas.length === r.exige.length;

  if (ok) prontos += 1;
  else faltando.push({ nome: r.nome, faltam: r.exige.filter((e) => !e.achados.length).map((e) => e.rotulo) });

  console.log(`${ok ? '[ok]' : '[  ]'} ${r.nome.toUpperCase()}`);
  for (const e of r.exige) {
    const marca = e.achados.length ? 'ok' : 'FALTA';
    const primeiro = e.achados[0];
    console.log(`       ${marca.padEnd(5)} ${e.rotulo}${primeiro ? `   (app.js:${primeiro.n})` : ''}`);
  }
  console.log();
}

console.log('='.repeat(84));
console.log(`PRONTOS: ${prontos}/${RECURSOS.length}`);
console.log('='.repeat(84));
console.log();

if (faltando.length) {
  console.log('FALTANDO — com o que exatamente nao foi encontrado:');
  for (const f of faltando) {
    console.log(`  ${f.nome}`);
    for (const x of f.faltam) console.log(`      - ${x}`);
  }
} else {
  console.log('Nada faltando nesta lista.');
}
console.log();
console.log('NOTA: "pronto" aqui significa que as evidencias existem no codigo.');
console.log('      Nao substitui execucao — ver as sondas de navegador.');
