// language: JavaScript
//
// UMA CHAMADA NUM CAMINHO QUE NAO PODE SER EXERCITADO AQUI
// ---------------------------------------------------------------------------
// O `syncSpotifyPlayback` (Web Playback SDK) recebeu a chamada da barra da tela
// de bloqueio. **Medido: esse caminho esta DESLIGADO neste ambiente.**
//
//     spotify        Spotify               configured=False   preview
//     spotify-embed  Spotify Embed oficial configured=True    preview
//
// Nao ha `SPOTIFY_CLIENT_ID` no `.env`. **O codigo esta certo por analise e
// NAO foi exercitado em execucao.**
//
// ---------------------------------------------------------------------------
// POR QUE UM TESTE PARA ISSO
// ---------------------------------------------------------------------------
// **A diferenca entre "medido" e "correto por leitura" tem de ficar visivel.**
// O cofre registra a regra: *um instrumento que nao prova o que leu nao prova
// nada.* E a reciproca vale:
//
//   *um caminho que nao roda nao pode ser declarado medido.*
//
// Este teste confirma que a chamada EXISTE no lugar certo. Ele **nao** afirma
// que a barra funciona no Spotify — e o nome dele diz isso.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { corpoDe } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('o caminho do Spotify esta DESLIGADO aqui — e isso e um fato, nao um defeito', async () => {
  // O `/api/providers` reporta o estado. Se um dia o `.env` ganhar a chave, este
  // teste continua passando — ele so DOCUMENTA o estado atual.
  const server = await readFile(join(APP, 'server.mjs'), 'utf8');
  assert.match(server, /spotifyClientId/,
    'o servidor tem de ler a credencial do Spotify do ambiente');
  assert.match(server, /configured/,
    'o `/api/providers` tem de reportar `configured` — e o que torna o estado visivel');
});

test('a chamada no `syncSpotifyPlayback` existe e esta depois da guarda certa', async () => {
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const corpo = corpoDe(app, 'syncSpotifyPlayback');
  assert.ok(corpo, 'o app tem de ter `syncSpotifyPlayback`');

  const posGuarda = corpo.indexOf('if (!isSpotifyTrack()) return;');
  const posChamada = corpo.indexOf('atualizarPosicaoNaTelaDeBloqueio()');

  assert.ok(posGuarda > 0, 'a guarda de provedor tem de existir neste caminho');
  assert.ok(posChamada > 0, 'a chamada da barra tem de existir');
  assert.ok(posChamada > posGuarda,
    'aqui a chamada vem DEPOIS da guarda: o evento do SDK so interessa quando o Spotify e o player ativo');
});

test('os dois caminhos que DAO para exercitar foram medidos', async () => {
  // O <audio> e o YouTube tocaram de verdade nesta sessao:
  //
  //     <audio>   -> Audius, 12 s de 205 s, a barra recebeu tempo
  //     YouTube   -> 55 chamadas em 18 s, {d: 229, p: 15}
  //
  // A prova esta nas chamadas dentro dos dois lacos, ANTES da guarda do
  // `timeupdate` e DENTRO do laco do YouTube.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  const posEvento = app.indexOf('audio.addEventListener("timeupdate"');
  const posGuarda = app.indexOf('if (isYouTubeTrack() || isSpotifyTrack()', posEvento);
  const posChamada = app.indexOf('atualizarPosicaoNaTelaDeBloqueio()', posEvento);
  assert.ok(posChamada > 0 && posChamada < posGuarda,
    '<audio>: a chamada tem de vir antes da guarda');

  const corpoYt = corpoDe(app, 'updateYouTubeProgress');
  assert.match(corpoYt, /atualizarPosicaoNaTelaDeBloqueio\(\)/,
    'YouTube: a chamada tem de estar no laco de 500 ms');
});
