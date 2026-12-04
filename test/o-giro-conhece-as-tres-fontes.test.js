// language: JavaScript
//
// O GIRO CONHECE AS TRÊS FONTES — *o `is-tocando` deixa de ser meio estado*
// ===========================================================================
//
// ***A QUEIXA DO OPERADOR, e ela foi feita DUAS vezes:***
//
//     > ### *"faz o disco girar quando a musica tocar"*
//     > ### *"ao dar play rodar o disco ou o quadrado"*
//
// *E o disco girava — **mas só nas faixas do Deezer.**
//
// ---------------------------------------------------------------------------
// A MEDIÇÃO, com uma faixa do YOUTUBE a tocar
// ---------------------------------------------------------------------------
//
//     a musica ..................... a tocar em t=169s
//     o `<body>` ................... ** sem `is-tocando` **
//     o `transform` da capa ........ ** 6 amostras IDÊNTICAS em 3 s **
//     o `--disco-voltas` ........... congelado no `8` de uma sessão anterior
//
// ***`matrix(-0.823194, -0.56776, 0.56776, -0.823194…)` seis vezes seguidas
// com a musica a correr*** — *é `cos(-145°)`, `sin(-145°)`: **parado a `-145°`.***
//
// ---------------------------------------------------------------------------
// A CAUSA — *o `#301` na sua forma mais clara*
// ---------------------------------------------------------------------------
//
//     `audio.addEventListener("play")`   -> `marcarQueEstaTocando(true)`
//     `audio.addEventListener("pause")`  -> `marcarQueEstaTocando(false)`
//
//     o `onStateChange` do YouTube ......  ** nada **
//     o `playback_started` do Spotify ...  ** nada **
//
// ***Há DUAS fontes de reprodução, e só UMA escrevia o estado.***
//
// *E os dois caminhos já faziam as MESMAS duas coisas — pintar o botão e
// anunciar à `mediaSession`:*
//
//     pintarOPlayDeTodos("pause", "Pausar");
//     navigator.mediaSession.playbackState = "playing";
//
// > ### ***"A terceira coisa era a que faltava — e era a única que não se via***
// > ### ***no botão."***
//
// ---------------------------------------------------------------------------
// E O DEFEITO PIOR ESTAVA ESCONDIDO ATRÁS DESTE
// ---------------------------------------------------------------------------
// ***O `pause` do `<audio>` tem a guarda `isYouTubeTrack() || ... || return`***
// — *logo **nunca corria para o YouTube nem para o Spotify.***
//
// **E é ele o único sítio que reinicia o `--disco-voltas`:**
//
//     if (!tocando) { voltasDoDisco = 1; ... }
//
// *Logo, ao trocar de uma faixa Deezer para uma do YouTube, o número ficava
// **preso no valor que tinha** — e como o CSS lê
// `animation-iteration-count: var(--disco-voltas)`, a animação **acabava e não
// voltava a começar.***
//
// > ### ***"O número só sabia subir, e o único sítio que o reiniciava era um***
// > ### ***`pause` que nunca chegava."***
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// *Ele lê o FICHEIRO CRU — não corre a app.* **É deliberado:** *o defeito não
// era uma função a calcular mal, era uma chamada que não existia. Uma chamada
// ausente não tem como ser testada por comportamento sem um browser inteiro —
// *e o que se quer travar é exactamente a ausência.*

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ARQUIVO = join(APP, 'src', 'app.js');
const ler = () => readFile(ARQUIVO, 'utf8');

/**
 * *Tira os comentários — *o teste tem de ler CÓDIGO, e não a explicação dele.*
 *
 * ***A primeira versão desta função estava avariada, e o `#192` explica porquê:***
 * *um comentário que **contém** `//` — como este — faz o removedor de linhas
 * comer tudo o que vem depois, até ao fim do ficheiro.*
 *
 * > ### ***"Um instrumento que se estraga com o próprio texto que lê não***
 * > ### ***mediu o código — mediu-se a si."***
 *
 * *A cura: **os `//` DENTRO de um `/* ... *\/` ainda aberto não são comentários
 * de linha.*** *Por isso o bloco sai primeiro — mas com um marcador, para o
 * texto sobreviver à segunda passagem.*
 */
function semComentarios(fonte) {
  // *1.º — os blocos dão lugar a um marcador inerte (sem `/` nenhum).*
  let s = fonte.replace(/\/\*[\s\S]*?\*\//g, '\u0000BLOCO\u0000');
  // *2.º — agora sim, os `//` que restam são comentários de linha a sério.*
  s = s.replace(/\/\/[^\n]*/g, '');
  // *3.º — e o marcador volta a ser um espaço, para não colar identificadores.*
  return s.replace(/\u0000BLOCO\u0000/g, ' ');
}

/**
 * ***O recorte por ÂNCORAS, e não por tamanho.***
 *
 * *A primeira versão cortava janelas de `1600` ou `4200` caracteres a contar do
 * índice da função. **E cada comentário que eu escrevia empurrava o código para
 * fora da janela.*** O teste 4 chegou a acusar o `embalarOGiro` de não ter
 * contador — com o contador **a 1998 caracteres** e a janela em `1600`.*
 *
 * > ### ***"O teste media o tamanho do comentário que eu escrevi,***
 * > ### ***e chamava-lhe defeito no código."***
 *
 * *A cura: **da âncora de início até à âncora de fim, contem o que contiver.***
 * *Assim o comentário pode crescer à vontade sem o teste deixar de medir.*
 */
function recorte(fonte, inicio, fim, { aPartirDe = null } = {}) {
  const de = aPartirDe ? fonte.indexOf(aPartirDe) : 0;
  assert.ok(de >= 0, `nao achei a ancora de partida ${aPartirDe}`);
  const i = fonte.indexOf(inicio, de);
  assert.ok(i >= 0, `nao achei a ancora de inicio ${inicio}`);
  const j = fonte.indexOf(fim, i + inicio.length);
  assert.ok(j > i, `nao achei a ancora de fim ${fim}`);
  return fonte.slice(i, j + fim.length);
}

// ═══════════════════════════════════════════════════════════════════════════
// 1. AS TRÊS FONTES ESCREVEM O ESTADO
// ═══════════════════════════════════════════════════════════════════════════

test('o YOUTUBE escreve o `is-tocando` ao tocar e ao pausar', async () => {
  // ***O `onStateChange` do YouTube fazia as duas coisas visíveis — pintar o
  // botão e falar à `mediaSession` — e não fazia a invisível.***
  //
  // *O recorte vai **do `onStateChange` até ao fim do handler** — e não uma
  // janela que os comentários possam empurrar.*
  const fonte = semComentarios(await ler());
  const trecho = recorte(fonte, 'onStateChange', 'handleTrackEnded();',
    { aPartirDe: 'isYouTubeTrack' });

  assert.match(trecho, /YT\.PlayerState\.PLAYING[\s\S]{0,600}?marcarQueEstaTocando\(true\)/,
    'o YouTube não escreve `is-tocando` ao tocar — *o disco fica parado nas faixas do YouTube*');
  assert.match(trecho, /YT\.PlayerState\.PAUSED[\s\S]{0,600}?marcarQueEstaTocando\(false\)/,
    'o YouTube não apaga `is-tocando` ao pausar');
});

test('o SPOTIFY escreve o `is-tocando` — *no sítio que sabe da pausa*', async () => {
  // ***E é no `syncSpotifyPlayback`, e não no `playback_started`.***
  //
  // > ### ***"O `playback_started` só sabe do princípio. E' o
  // > ### `syncSpotifyPlayback` que sabe da pausa E do fim."***
  const fonte = semComentarios(await ler());
  // *Da entrada da funcao ate' ao FIM dela — o `handleTrackEnded` e' o ultimo
  // gesto, e o `marcarQueEstaTocando` vem ANTES dele.*
  const trecho = recorte(fonte, 'function syncSpotifyPlayback', 'if (advancedToEnd) handleTrackEnded();');
  assert.match(trecho, /marcarQueEstaTocando\(!spotifyPlayback\.paused\)/,
    'o Spotify não escreve `is-tocando` — *o disco não gira nas faixas dele*');
});

test('a PAUSA unificada escreve o estado — *e é ela que o reinicia*', async () => {
  // ***O `pauseActive` é o ÚNICO ponto por onde as três fontes passam.***
  // *E era exactamente por isso que ele era o sítio certo: o `pause` do
  // `<audio>` só corria para o Deezer, e o `--disco-voltas` ficava preso.*
  const fonte = semComentarios(await ler());
  const trecho = recorte(fonte, 'function pauseActive', 'return audio.pause();');
  assert.match(trecho, /marcarQueEstaTocando\(false\)/,
    'a pausa unificada não apaga `is-tocando` — *o `--disco-voltas` fica preso*');

  // ***E tem de vir ANTES do despacho.*** *Quem pausa é quem sabe que a partir
  // daqui não há música a correr — e não o controlador, que pode recusar.*
  const posEstado = trecho.indexOf('marcarQueEstaTocando(false)');
  const posDespacho = trecho.search(/return (audio\.pause|spotifyController|youtubePlayer)/);
  assert.ok(posDespacho > posEstado,
    'o estado é escrito DEPOIS do despacho — *se o controlador recusar, fica a mentir*');
});

// ═══════════════════════════════════════════════════════════════════════════
// 2. AS GARANTIAS QUE A CURA NÃO PODE PERDER
// ═══════════════════════════════════════════════════════════════════════════

test('o `infinite` continua PROIBIDO — *o contador é que faz a repetição*', async () => {
  // ***Esta é a razão pela qual o contador existe, e ela não mudou:***
  //
  //     `motion-performance.test.js` .. `/animation\s*:[^;}]*\binfinite\b/` -> false
  //     `sessao-longa.test.js` ....... no máximo 4 animações infinitas
  //
  // *"Um app que fica aberto o dia inteiro não pode ter giro sem fim."*
  // **A cura não pode ser trocar o contador por uma palavra proibida.**
  const fonte = await ler();
  // *Do `function` ate' ao fim do `setInterval` — o corpo inteiro.*
  const bruto = recorte(fonte, 'function embalarOGiro', '}, passo);');
  const trecho = semComentarios(bruto);
  // ***A rede contra o instrumento — *o `#192` aplicado ao teste.***
  // *Se o recorte nao apanhar o contador, o teste tem de DIZER isso — e nao
  // acusar o codigo de um defeito que e' do recorte.*
  assert.match(bruto, /voltasDoDisco \+= 1/,
    'o recorte do `embalarOGiro` nem chegou ao contador');
  assert.doesNotMatch(trecho, /\binfinite\b/,
    'o `embalarOGiro` passou a usar `infinite` — *é a palavra que os testes proíbem*');
  assert.match(trecho, /voltasDoDisco \+= 1/,
    'o contador deixou de subir — *o disco daria uma volta e parava*');
  assert.match(trecho, /setProperty\("--disco-voltas"/,
    'o contador deixou de ser escrito no CSS');
});

test('ao PARAR, o contador volta a `1` — *é a única linha que o reinicia*', async () => {
  // *Sem ela o número só sabia subir.* **E o defeito era visível:**
  //
  //     pausa aos 7 s de uma volta ... o disco para a 126°
  //     volta a tocar ................ retoma — *mas de onde?*
  //
  // ***Do sítio onde parou*** — porque a animação não recomeçou: ela só ficou
  // sem voltas a seguir.
  const fonte = semComentarios(await ler());
  const trecho = recorte(fonte, 'function embalarOGiro', '}, passo);');
  assert.match(trecho, /if \(!tocando\)[\s\S]{0,400}?voltasDoDisco = 1/,
    'o contador não volta a `1` ao parar — *fica preso e a animação acaba para sempre*');
});

test('***A FOLGA*** — o relógio bate ANTES do fim da volta, e não no fim', async () => {
  // ***Este é o defeito que custou mais a encontrar, e o `#2565` explica-o:***
  //
  //     `DURACAO_DO_GIRO_S` ..... 20   (a volta)
  //     o passo do relógio ...... 20   ** o mesmo número **
  //
  // *Escrever `--disco-voltas` **muda `animation-iteration-count`, e mudar essa
  // propriedade REINICIA a animação.*** *Com o relógio a bater exactamente no
  // fim da volta, ele reiniciava-a sempre — e o disco nunca dava uma volta.*
  //
  //     `animationPlayState` ..... running      <<< dizia que corria
  //     `currentTime` ............ ** 0 **      <<< e estava no princípio
  //     `transform` .............. matrix(1,0,0,1,0,0)
  //
  // > ### ***"Duas peças, um dado — e o dado era o mesmo número.***
  // > ### ***A folga é o que separa as duas."***
  const fonte = await ler();
  const trecho = semComentarios(fonte);

  // *1.º — a folga tem de existir, e ser maior que `1`.*
  assert.match(trecho, /const FOLGA_DA_FILA_DE_VOLTAS = (\d+)/,
    'não há folga nenhuma — *o relógio volta a bater no fim da volta*');
  const folga = Number(trecho.match(/const FOLGA_DA_FILA_DE_VOLTAS = (\d+)/)[1]);
  assert.ok(folga > 1,
    `a folga é \`${folga}\` — *com \`1\` o relógio bate no fim exacto da volta e reinicia-a*`);

  // *2.º — e o passo tem de a USAR, e não a duração crua.*
  // *O recorte vai até ao FIM da função — o `Math.max` da fila vem depois do
  // `setInterval`, e cortar em `}, passo);` deixava-o de fora.*
  //
  // =======================================================================
  // 2026-10-26 — ***A ANCORA PEDIA `CRLF`, E O FICHEIRO E' `LF` — *e o `fonte`
  // ja' veio do `semComentarios`, que so' veio ACENTUAR isso***
  // =======================================================================
  // *Esta ancora dizia `'\\r\\n}\\r\\nmarcarQueEstaTocando(false);'` — e o
  // `app.js` tem **zero** bytes `CR` (medido: 11.764 linhas, `\\r\\n` = 0).*
  //
  // **Mas o defeito era maior do que o `CRLF` so':** *o `semComentarios` troca
  // CADA bloco `/* ... */` por um marcador de uma linha so', e o `\\r\\n` que
  // vinha DEPOIS do bloco fica orfao — passa a ser um `\\n` solto. Logo o
  // `\\r\\n}\\r\\n` **nunca** pode existir na saida, mesmo se a entrada fosse
  // `CRLF`.*
  //
  // > ### ***"A ancora pedia uma coisa que o instrumento, por construcao,***
  // > ### ***nunca podia devolver."***
  //
  // *A prova de que o instrumento esta' certo e' o teste 4, que passa:* ele
  // recorta do ficheiro **BRUTO** com a ancora `'}, passo);'`, **sem `\\r`**.*
  // =======================================================================
  // 2026-10-26 — ***A ANCORA PEDIA `LF`, E O FICHEIRO E' `CRLF`***
  // =======================================================================
  // *Esta ancora dizia `'\n}\nmarcarQueEstaTocando(false);'` — e o `app.js` e'
  // **`CRLF`**: **MEDIDO agora**, `11949` bytes `CR` e `11949` bytes `LF`,
  // *zero `LF` sozinho.*
  //
  // ***E o `recorte` faz `indexOf` de uma string literal.*** *Uma ancora com
  // `\n` num ficheiro com `\r\n` **nunca casa** — o `indexOf` devolve `-1`, e o
  // `assert.ok(j > i)` do `recorte` rebenta com «nao achei a ancora de fim».*
  //
  // > ### ***"A leitura anterior deste ficheiro dizia `ZERO CR bytes, pure LF`.***
  // > ### ***Era falsa — e foi ela que me levou a escrever a ancora errada."***
  //
  // ---------------------------------------------------------------------
  // ***A CURA: A ANCORA DEIXA DE MENCIONAR A QUEBRA DE LINHA***
  // ---------------------------------------------------------------------
  // *Um `\s*` entre os pedacos casa `\n` e `\r\n` sem escolher um.* *E' a
  // unica forma de isto nao voltar a acontecer quando alguem reconverter o
  // ficheiro — *e alguem ja' o reconverteu uma vez, e' o que o comentario
  // abaixo conta.*
  //
  // *Nota: o `semComentarios` **nao pode** ser a cura.* *Ele troca cada bloco
  // `/* ... */` por um marcador de uma linha, e o `\r\n` que vinha depois do
  // bloco fica orfao — *logo a ancora de duas linhas nunca pode existir na
  // saida dele.*
  // =======================================================================
  const fim = (() => {
    // *Acha o `}` de fecho do `embalarOGiro` e leva-o ate' a chamada seguinte,
    // sejam quais forem as quebras de linha.*
    const i = fonte.indexOf('function embalarOGiro');
    assert.ok(i >= 0, 'nao achei o `embalarOGiro`');
    const m = /\}\s*\r?\n\s*marcarQueEstaTocando\(false\);/.exec(fonte.slice(i));
    assert.ok(m, 'nao achei o fim do `embalarOGiro` — *a ancora tolerante falhou*');
    return i + m.index + m[0].length;
  })();
  const corpo = fonte.slice(fonte.indexOf('function embalarOGiro'), fim);
  assert.match(corpo, /FOLGA_DA_FILA_DE_VOLTAS/,
    'o passo do relógio ignora a folga — *volta a ser a duração, e o defeito volta*');
  assert.doesNotMatch(corpo, /const passo = Math\.max\(1, duracaoDoGiroEmSegundos\(\)\) \* 1000/,
    'o passo voltou a ser a duração da volta — *é exactamente o defeito*');

  // *3.º — e a fila tem de ARRANCAR com folga.*
  // *Escrever `voltasDoDisco` (=1) deixaria a fila com uma volta, e ao fim dela
  // o defeito voltava pela porta do lado.*
  assert.match(corpo, /voltasDoDisco = Math\.max\(voltasDoDisco, FOLGA_DA_FILA_DE_VOLTAS\)/,
    'a fila arranca com uma volta só — *acaba aos 20 s e o defeito volta*');
});

test('a duração do giro é lida do CSS, e não copiada', async () => {
  // ***Dois números para a mesma coisa acabam por divergir*** — *o `#2565`.*
  // *O `--disco-giro` está no CSS, e o JS tem de o ler de lá.*
  const fonte = semComentarios(await ler());
  const trecho = recorte(fonte, 'function duracaoDoGiroEmSegundos', 'DURACAO_DO_GIRO_S;');
  assert.match(trecho, /getPropertyValue\("--disco-giro"\)/,
    'a duração não é lida do CSS');
  // *E a rede contra o `NaN`* — *que mataria a animação em silêncio.*
  assert.match(trecho, /Number\.isFinite\(seg\)/,
    'não há rede contra um `NaN` — *`animation-iteration-count: NaN` mata a animação sem barulho*');
});

// ═══════════════════════════════════════════════════════════════════════════
// O CONTROLE — *a prova de que este teste distingue a cura do defeito*
// ═══════════════════════════════════════════════════════════════════════════
test('O CONTROLE: sem as chamadas novas, estes testes caem', async () => {
  // ***Um teste que passa dos dois lados não mediu nada.***
  //
  // *Simula o ficheiro como ele estava — **tirando as três linhas que a cura
  // acrescentou** — e confirma que as asserções acima passam a falhar.*
  //
  // > ### ***"E uma cura só é cura se o defeito voltar quando ela sai."***
  let fonte = semComentarios(await ler());

  // *A cura, e as três linhas exactas que ela acrescentou:*
  //
  // ***Só a LINHA sai — o ramo fica inteiro.*** *A primeira versão reescrevia
  // o ramo `PAUSED` todo, e o `}` de fecho ia com ele: a partir dali o recorte
  // por âncoras deixava de encontrar o `handleTrackEnded();` e falhava por um
  // motivo que não tem nada a ver com o defeito.*
  const antes = fonte;
  const tiraLinha = (re, rotulo) => {
    const depois = fonte.replace(re, '');
    assert.notEqual(depois, fonte, `o controlo nao conseguiu tirar a linha: ${rotulo}`);
    fonte = depois;
  };
  tiraLinha(/;\s*\n\s*pintarOPlayDeTodos\("pause", "Pausar"\);\s*\n\s*marcarQueEstaTocando\(true\);/, 'o YouTube a tocar');
  tiraLinha(/YT\.PlayerState\.PAUSED\) \{[^}]*?marcarQueEstaTocando\(false\);/, 'o YouTube a pausar');
  tiraLinha(/\n\s*marcarQueEstaTocando\(!spotifyPlayback\.paused\);/, 'o Spotify');
  tiraLinha(/\n\s*marcarQueEstaTocando\(false\);(?=[\s\S]{0,200}?return spotifyController)/, 'a pausa unificada');

  assert.notEqual(fonte, antes, 'o controlo não conseguiu tirar a cura — *não é controlo*');

  // ***E as MESMAS âncoras do teste a sério — *senão o controlo mede outro
  // recorte e a comparação não vale nada.***
  const trechoYt = recorte(fonte, 'onStateChange', 'handleTrackEnded();',
    { aPartirDe: 'isYouTubeTrack' });
  assert.doesNotMatch(trechoYt, /YT\.PlayerState\.PAUSED[\s\S]{0,600}?marcarQueEstaTocando\(false\)/,
    'o controlo não reproduziu o defeito do YouTube');

  const trechoSp = recorte(fonte, 'function syncSpotifyPlayback', 'if (advancedToEnd) handleTrackEnded();');
  assert.doesNotMatch(trechoSp, /marcarQueEstaTocando/,
    'o controlo não reproduziu o defeito do Spotify');

  const trechoPause = recorte(fonte, 'function pauseActive', 'return audio.pause();');
  assert.doesNotMatch(trechoPause, /marcarQueEstaTocando\(false\)/,
    'o controlo não reproduziu o defeito da pausa unificada');
});
