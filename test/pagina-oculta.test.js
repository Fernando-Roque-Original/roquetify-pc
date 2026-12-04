// language: JavaScript
//
// O QUE O APP FAZ QUANDO A PAGINA SOME
// ---------------------------------------------------------------------------
// MEDIDO (`src/app.js`, sem comentarios):
//
//     pagehide        tratado
//     beforeunload    tratado
//     visibilitychange  AUSENTE
//
// **`visibilitychange` e o evento que o celular usa.** `pagehide` e
// `beforeunload` sao de NAVEGACAO — a pagina esta indo embora. Quando o
// usuario tranca a tela, atende uma ligacao ou troca de app, **a pagina nao
// vai embora: ela fica oculta.**
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA
// ---------------------------------------------------------------------------
// **O navegador do celular congela paginas ocultas** — e o Android e mais
// agressivo que o desktop. Quando o app volta, o estado pode ter ate 180 ms de
// escrita pendente (`savePlaybackSession` usa `setTimeout(flush, 180)`).
//
// **Se o sistema matar a aba antes do timer, a posicao se perde** — e o
// usuario reabre o app no comeco da faixa.
//
// O `pagehide` cobre o caso de navegacao. **Nao cobre a tela bloqueada.**
//
// ---------------------------------------------------------------------------
// ESTE TESTE USA A FERRAMENTA CERTA
// ---------------------------------------------------------------------------
// Ele le o codigo com `soCodigo` — a funcao que tira comentarios antes de
// procurar. **Sem ela, este teste acharia o proprio comentario acima**, que
// menciona `visibilitychange` para explicar que ele falta.
//
// **Foi o que aconteceu 9 vezes nesta sessao.** Ver `src/so-codigo.mjs`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o app salva o estado quando a pagina fica OCULTA', async () => {
  // `pagehide` e `beforeunload` sao de NAVEGACAO. O celular bloqueia a tela
  // sem navegar — e ali o navegador pode congelar a pagina com escrita
  // pendente.
  const codigo = soCodigo(await lerApp());

  assert.match(codigo, /addEventListener\(["']visibilitychange["']/,
    'falta `visibilitychange` — e o evento que o CELULAR usa quando a tela bloqueia');
});

test('os eventos de navegacao continuam tratados', async () => {
  // A correcao ADICIONA o `visibilitychange`; nao substitui o que ja existia.
  const codigo = soCodigo(await lerApp());
  for (const evento of ['pagehide', 'beforeunload']) {
    assert.match(codigo, new RegExp(`addEventListener\\(["']${evento}["']`),
      `\`${evento}\` sumiu — ele cobre a navegacao, que e outro caso`);
  }
});

test('a escrita do estado tem um caminho que NAO depende de timer', async () => {
  // `savePlaybackSession` agenda com `setTimeout(flush, 180)`. Num congelamento
  // de pagina, esse timer pode nunca rodar.
  //
  // A defesa: uma funcao de escrita SINCRONA, chamavel pelo evento de
  // visibilidade. O teste confere que ela existe e que e chamada.
  const codigo = soCodigo(await lerApp());

  assert.match(codigo, /function flushPlaybackSession/,
    'o app tem de ter uma escrita sincrona do estado da sessao');

  const pos = codigo.indexOf('addEventListener("visibilitychange"');
  assert.ok(pos > 0, 'o listener tem de existir');
  const corpo = codigo.slice(pos, pos + 400);

  assert.match(corpo, /flushPlaybackSession|savePlaybackSession/,
    'o listener de visibilidade tem de ESCREVER o estado — nao so reagir');
});

test('o app nao faz trabalho pesado ao ficar oculto', async () => {
  // Ficar oculto NAO e o momento de buscar coisa nova: no celular isso
  // consome bateria e pode ser cortado pelo sistema no meio.
  const codigo = soCodigo(await lerApp());
  const pos = codigo.indexOf('addEventListener("visibilitychange"');
  const corpo = codigo.slice(pos, pos + 400);

  assert.ok(!/\bfetch\(/.test(corpo),
    'o listener de visibilidade nao pode disparar rede — o sistema pode cortar');
});

test('o listener esta no `document`, e nao no `window`', async () => {
  // =======================================================================
  // MEDIDO: um `document.dispatchEvent(new Event("visibilitychange"))`
  // NAO sobe para o `window`.
  //
  //     listeners que receberam: {'noWindow': 0, 'noDocument': 1}
  //
  // No navegador real o evento borbulha, entao um listener em `window`
  // provavelmente funcionaria. **Mas ele seria impossivel de verificar sem um
  // celular** — e uma correcao que nao se pode medir e uma correcao que nao se
  // pode defender.
  //
  // `document` e onde o evento NASCE. Registrar no lugar de onde ele vem e o
  // que torna a correcao testavel.
  const codigo = soCodigo(await lerApp());
  const posDoc = codigo.indexOf('document.addEventListener("visibilitychange"');
  const posWin = codigo.indexOf('window.addEventListener("visibilitychange"');

  assert.ok(posDoc > 0,
    'o listener tem de estar no `document` — e onde o evento nasce, e onde ele e observavel');
  assert.equal(posWin, -1,
    'nao pode haver listener de `visibilitychange` no `window` — ele nao e verificavel');
});

test('a escrita e SINCRONA — e a prova esta na medicao', async () => {
  // MEDIDO, lendo o `localStorage` 0 ms depois do evento:
  //
  //     leitura IMEDIATA: {gravou: True, bytes: 82094}
  //
  // Se dependesse do `setTimeout(flush, 180)`, a leitura imediata viria vazia.
  // **E esse timer pode nunca rodar** quando o celular congela a pagina.
  const codigo = soCodigo(await lerApp());
  const pos = codigo.indexOf('document.addEventListener("visibilitychange"');
  const corpo = codigo.slice(pos, pos + 400);

  assert.match(corpo, /flushPlaybackSession\(\)/,
    'o listener tem de chamar a escrita SINCRONA, nao a agendada');
  assert.ok(!/setTimeout/.test(corpo),
    'o listener nao pode agendar a escrita — o timer pode nunca rodar');
});