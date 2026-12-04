// language: JavaScript
//
// A CASCATA INNERTUBE DO APP — mede a ordem, e compara com o oficial
// ---------------------------------------------------------------------------
// MEDIDO em `src/youtube-music.mjs`: a cascata e o array `CLIENTS`, com QUATRO
// degraus, nesta ordem:
//
//     1. VISIONOS
//     2. IOS
//     3. ANDROID
//     4. ANDROID_VR
//
// E o comentario de `:9` explica por que a ordem e essa:
//
//     "WEB_REMIX, que o player web usa, devolve UNPLAYABLE. O ANDROID_VR so
//      [...] o ANDROID_VR ainda serve para parte do acervo."
//
// ---------------------------------------------------------------------------
// A COMPARACAO COM O OFICIAL (medida em `sondas/ler-clientes-do-ytmusic.py`)
// ---------------------------------------------------------------------------
// O app OFICIAL nomeia dez clientes, e a frequencia diz quais ele usa mais:
//
//     WEB         305 ocorrencias em 5 DEX
//     ANDROID     186 em 5 DEX
//     IOS          72 em 4 DEX
//     TVHTML5      59 em 3 DEX
//     MWEB         14 em 2 DEX
//     WEB_REMIX     3 em 2 DEX
//     ANDROID_MUSIC 2 em 1 DEX
//     ANDROID_VR    1 em 1 DEX
//     IOS_MUSIC     1 em 1 DEX
//     TVHTML5_SIMPLY_EMBEDDED_PLAYER 1 em 1 DEX
//
// **Onde eles coincidem, e onde nao:**
//
//     ANDROID   -> o app usa como 3o degrau; o oficial e o 2o mais frequente
//     IOS       -> 2o degrau; 3o mais frequente no oficial
//     ANDROID_VR -> ULTIMO degrau do app; ULTIMO no oficial (1 ocorrencia)
//     VISIONOS  -> 1o degrau do app; **NAO nomeado no oficial**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a cascata tem os quatro degraus, e a ordem esta declarada;
// 2. **o `ANDROID_VR` e o ULTIMO** — e no oficial ele tambem e o menos citado;
// 3. o `WEB_REMIX` NAO esta na cascata de player (esta em `SEARCH_CLIENT`);
// 4. a cascata nao cresce sem alguem decidir.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerCliente = () => readFile(join(APP, 'src', 'youtube-music.mjs'), 'utf8');

/** Os nomes de cliente, na ordem em que aparecem no arquivo. */
function degraus(fonteBruta) {
  const codigo = soCodigo(fonteBruta);
  const array = codigo.slice(codigo.indexOf('const CLIENTS = ['));
  const fim = array.indexOf('\n];');
  return [...array.slice(0, fim).matchAll(/name:\s*"([A-Z0-9_]+)"/g)].map((m) => m[1]);
}

test('a cascata tem quatro degraus, nesta ordem', async () => {
  const nomes = degraus(await lerCliente());

  assert.deepEqual(nomes, ['VISIONOS', 'IOS', 'ANDROID', 'ANDROID_VR'],
    `a cascata mudou: ${nomes.join(' -> ')}. Se foi de proposito, atualize este teste e o documento da pendencia do YouTube Music`);
});

test('o `ANDROID_VR` e o ULTIMO degrau — e o oficial concorda', async () => {
  // =======================================================================
  // A COINCIDENCIA QUE VALE REGISTRAR
  // =======================================================================
  // No app, `ANDROID_VR` e o ultimo recurso. No binario oficial, e o cliente
  // **menos citado** (1 ocorrencia em 1 DEX, entre dez nomeados).
  //
  // **Dois metodos independentes chegando ao mesmo lugar:** o app por medicao
  // de qual degrau responde, o oficial por frequencia de uso no codigo.
  const nomes = degraus(await lerCliente());
  assert.equal(nomes.at(-1), 'ANDROID_VR',
    'o `ANDROID_VR` deixou de ser o ultimo — se a medicao mudou, registre');
});

test('o `WEB_REMIX` esta na BUSCA, e nao no player', async () => {
  // O comentario de `:9` diz que o player do `WEB_REMIX` morreu, e a busca
  // continua. **A distincao importa:** um cliente que serve para buscar e nao
  // para tocar nao pode entrar na cascata de player.
  const codigo = soCodigo(await lerCliente());

  assert.match(codigo, /const SEARCH_CLIENT = \{[^}]*clientName:\s*"WEB_REMIX"/,
    'o `WEB_REMIX` tem de estar em `SEARCH_CLIENT` — e o cliente de BUSCA');

  const player = degraus(await lerCliente());
  assert.ok(!player.includes('WEB_REMIX'),
    'o `WEB_REMIX` entrou na cascata de PLAYER — o comentario de :9 diz que o player dele devolve UNPLAYABLE');
});

test('so o VISIONOS declara `clientNameNum` — e a excecao e medida', async () => {
  // =======================================================================
  // A MINHA SUPOSICAO ESTAVA ERRADA
  // =======================================================================
  // Eu escrevi "cada degrau declara o `clientNameNum`", supondo que a API o
  // exigisse de todos. **Medido: so o VISIONOS tem** (`:201`), e o consumo e
  // condicional (`:304`):
  //
  //     if (client.clientNameNum) { cabecalhos["x-youtube-client-name"] = ... }
  //
  // **E o comentario de `:209` diz por que:**
  //
  //     "Sem isto o VISIONOS devolve LOGIN_REQUIRED."
  //
  // Um teste que exige o numero de todos **reprova o codigo certo** — e a
  // correcao e medir o que o codigo faz, e nao o que eu imaginei.
  const codigo = soCodigo(await lerCliente());
  const array = codigo.slice(codigo.indexOf('const CLIENTS = ['));
  const bloco = array.slice(0, array.indexOf('\n];'));

  const numeros = (bloco.match(/clientNameNum:\s*(\d+)/g) ?? []);
  assert.equal(numeros.length, 1,
    `esperado UM \`clientNameNum\` (o VISIONOS), achou ${numeros.length}`);

  // E ele tem de estar no VISIONOS, e nao noutro degrau.
  const posVisionos = bloco.indexOf('name: "VISIONOS"');
  const posNumero = bloco.indexOf('clientNameNum');
  const posProximo = bloco.indexOf('name: "IOS"');
  assert.ok(posNumero > posVisionos && posNumero < posProximo,
    'o `clientNameNum` saiu do VISIONOS — se outro degrau passou a precisar dele, registre a medicao');

  // E o codigo CONSOME ele de forma condicional.
  assert.match(codigo, /if \(client\.clientNameNum\)/,
    'o consumo tem de continuar condicional — nem todo cliente manda esse cabecalho');
});

test('a cascata nao ganha degrau sem alguem decidir', async () => {
  // Um quinto degrau acrescentado sem medicao mudaria o comportamento de
  // resolucao em silencio — e a cascata e o caminho mais quente do app.
  const nomes = degraus(await lerCliente());
  assert.ok(nomes.length <= 4,
    `a cascata tem ${nomes.length} degraus — acima de 4 ela precisa de medicao e documento`);
});
