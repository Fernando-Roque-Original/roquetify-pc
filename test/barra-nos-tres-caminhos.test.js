// language: JavaScript
//
// A BARRA DA TELA DE BLOQUEIO RECEBE TEMPO NOS TRES CAMINHOS
// ---------------------------------------------------------------------------
// O app tem TRES players, e cada um tem o proprio laco de tempo:
//
//     <audio>   -> `timeupdate`              (guarda: NAO e YouTube nem Spotify)
//     YouTube   -> `setInterval(updateYouTubeProgress, 500)`
//     Spotify   -> Web Playback SDK          (nao tem laco proprio no app)
//
// ---------------------------------------------------------------------------
// O ERRO QUE ESTE TESTE IMPEDE
// ---------------------------------------------------------------------------
// A primeira versao punha a chamada **dentro do `timeupdate`**, DEPOIS da
// guarda:
//
//     if (isYouTubeTrack() || isSpotifyTrack() || !audioRequest?.isCurrent()) return;
//     ...
//     atualizarPosicaoNaTelaDeBloqueio();
//
// **A guarda corta dois dos tres caminhos** — e o YouTube, que fica de fora, e
// o caminho MAIS usado. A barra ficaria parada justamente na maioria das
// faixas.
//
// *Funciona no teste e nao funciona no uso.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a chamada existe ANTES da guarda do `timeupdate`;
// 2. existe TAMBEM no laco do YouTube;
// 3. a funcao usa `activePosition`/`activeDuration`, e nao uma quarta fonte;
// 4. quem a chama nao inventa valores — a fonte e unica.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo, corpoDe } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('a chamada vem ANTES da guarda do `timeupdate`', async () => {
  const app = await lerApp();
  const posEvento = app.indexOf('audio.addEventListener("timeupdate"');
  assert.ok(posEvento > 0, 'o app tem de ter o `timeupdate` do audio');

  const posGuarda = app.indexOf('if (isYouTubeTrack() || isSpotifyTrack()', posEvento);
  const posChamada = app.indexOf('atualizarPosicaoNaTelaDeBloqueio()', posEvento);

  assert.ok(posGuarda > 0, 'a guarda do `timeupdate` tem de existir');
  assert.ok(posChamada > 0, 'a chamada da barra tem de estar no `timeupdate`');
  assert.ok(posChamada < posGuarda,
    'a chamada esta DEPOIS da guarda — o YouTube e o Spotify nunca chegariam nela');
});

test('existe chamada no laco do YouTube', async () => {
  // O `timeupdate` nao roda para o YouTube. Se nao houver chamada no laco dele,
  // a barra fica parada no caminho mais usado.
  const app = await lerApp();
  const corpo = corpoDe(app, 'updateYouTubeProgress');
  assert.ok(corpo, 'o app tem de ter `updateYouTubeProgress`');

  assert.match(corpo, /atualizarPosicaoNaTelaDeBloqueio\(\)/,
    'o laco do YouTube tem de atualizar a barra — e o caminho mais usado');
});

test('a funcao usa a fonte UNICA de posicao e duracao', async () => {
  // Escrever uma quarta leitura (`audio.currentTime`, `spotifyPlayback.position`
  // de novo) criaria uma segunda fonte de verdade — e as duas divergiriam.
  const app = await lerApp();
  const posFn = app.indexOf('function atualizarPosicaoNaTelaDeBloqueio()');
  assert.ok(posFn > 0, 'a funcao tem de existir');
  const corpo = corpoDe(app, 'atualizarPosicaoNaTelaDeBloqueio');

  assert.match(corpo, /activePosition\(\)/,
    'a funcao tem de usar `activePosition()` — ela cobre os tres players');
  assert.match(corpo, /activeDuration\(\)/,
    'a funcao tem de usar `activeDuration()`');

  // E NAO deve ler o <audio> direto.
  assert.ok(!/audio\.currentTime/.test(corpo),
    'a funcao nao pode ler `audio.currentTime` — isso so cobre um dos tres players');
});

test('`activePosition` e `activeDuration` cobrem os tres players', async () => {
  // A base de tudo: se estas duas nao cobrirem os tres, a barra mente em algum.
  const app = await lerApp();

  for (const nome of ['activePosition', 'activeDuration']) {
    const corpo = corpoDe(app, nome);
    assert.ok(corpo, `\`${nome}\` tem de existir`);

    for (const player of ['Spotify', 'YouTube']) {
      assert.match(corpo, new RegExp(player),
        `\`${nome}\` nao trata o ${player}`);
    }
    assert.match(corpo, /audio\./, `\`${nome}\` nao trata o <audio>`);
  }
});

test('o `setPositionState` esta sob `try` com piso e teto', async () => {
  // MEDIDO no Chrome: `position` negativa ou maior que `duration` faz a API
  // LANCAR. Dentro de um handler de evento, isso mataria o resto do handler.
  const app = await lerApp();
  const posFn = app.indexOf('function atualizarPosicaoNaTelaDeBloqueio()');
  const corpo = corpoDe(app, 'atualizarPosicaoNaTelaDeBloqueio');

  assert.match(corpo, /try\s*\{/, 'a chamada tem de estar sob `try`');
  assert.match(corpo, /Math\.min\(Math\.max\(/, 'falta o piso e o teto da posicao');
  assert.match(corpo, /playbackRate/, 'falta o `playbackRate` — a API exige > 0');
});

test('existe chamada no caminho do Spotify (Web Playback SDK)', async () => {
  // O Spotify e o TERCEIRO caminho: nao tem `timeupdate` nem laco proprio —
  // a posicao chega pelo evento do SDK, que e o unico ponto em que ela e
  // conhecida. Sem chamada ali, a barra fica parada nas faixas do Spotify.
  const app = await lerApp();
  const corpo = corpoDe(app, 'syncSpotifyPlayback');
  assert.ok(corpo, 'o app tem de ter syncSpotifyPlayback — e o evento do SDK');

  assert.match(corpo, /atualizarPosicaoNaTelaDeBloqueio\(\)/,
    'o caminho do Spotify tem de atualizar a barra — e o unico ponto em que a posicao dele e conhecida');
});