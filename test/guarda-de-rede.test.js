// language: JavaScript
//
// A GUARDA ERRADA NO AVISO DE REDE
// ---------------------------------------------------------------------------
// MEDIDO no Chrome, com uma faixa do YouTube tocando:
//
//     fonte:    "YouTube · busca direta"
//     audioSrc: "http://127.0.0.1:4215/api/ytmusic-stream?videoId=dGYWBxZPLpA"
//     audioPaused: False    audioT: 8
//
// **O audio do YouTube passa pelo `<audio>` do app** — o servidor faz proxy
// com `/api/ytmusic-stream`. Ou seja: `isYouTubeTrack()` e **verdadeiro** e o
// `<audio>` **continua sendo o elemento que toca**.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO E UM DEFEITO, E NAO UM DETALHE
// ---------------------------------------------------------------------------
// Eu escrevi a guarda por analogia com o `timeupdate`:
//
//     if (isYouTubeTrack() || isSpotifyTrack()) return;   // no evento `offline`
//
// **A analogia esta errada.** No `timeupdate` a guarda existe porque a POSICAO
// do YouTube vem do player proprio, nao do `<audio>`. **Na perda de REDE isso
// nao vale: o `<audio>` e o elemento que sofre, seja qual for a origem.**
//
// O efeito: **o aviso de "sem conexao" nao apareceria no caminho mais usado.**
//
// > *Uma guarda copiada de outro lugar carrega a suposicao do lugar de onde
// > veio — e a suposicao pode nao valer aqui.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o aviso de `offline` NAO pode ter guarda de provedor;
// 2. a retomada no `online` PODE ter — ela chama `audio.play()`, e no Spotify
//    quem toca e o SDK, nao o `<audio>`;
// 3. o `stalled`/`waiting` nao pode ter guarda de YouTube.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo, corpoDe } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

/** O corpo de um `addEventListener` de topo, por alvo e evento. */
function corpoDoListener(fonte, alvo, evento) {
  const codigo = soCodigo(fonte);
  const pos = codigo.indexOf(`${alvo}.addEventListener("${evento}"`);
  if (pos < 0) return null;
  // Do `{` ate o `});` correspondente — os handlers deste projeto nao aninham
  // outro `addEventListener` do mesmo alvo.
  const abre = codigo.indexOf("{", pos);
  let nivel = 0;
  for (let i = abre; i < codigo.length; i += 1) {
    if (codigo[i] === "{") nivel += 1;
    else if (codigo[i] === "}") {
      nivel -= 1;
      if (nivel === 0) return codigo.slice(abre, i + 1);
    }
  }
  return null;
}

test('o aviso de `offline` NAO tem guarda de provedor', async () => {
  // O `<audio>` e o elemento que sofre a perda de rede, mesmo quando a faixa
  // vem do YouTube (o servidor faz proxy por `/api/ytmusic-stream`).
  const app = await lerApp();
  const corpo = corpoDoListener(app, 'window', 'offline');
  assert.ok(corpo, 'o app tem de escutar `offline` no window');

  assert.ok(!/isYouTubeTrack\(\)/.test(corpo),
    'a guarda de YouTube bloquearia o aviso justamente no caminho MAIS usado');
  assert.ok(!/isSpotifyTrack\(\)/.test(corpo),
    'a guarda de Spotify tambem nao vale para perda de rede');
});

test('o `online` PODE ter guarda — ali ela protege o `<audio>`', async () => {
  // Aqui a guarda tem sentido: a retomada chama `audio.play()`, e no Spotify
  // quem toca e o SDK, nao o `<audio>`.
  const app = await lerApp();
  const corpo = corpoDoListener(app, 'window', 'online');
  assert.ok(corpo, 'o app tem de escutar `online` no window');
  assert.match(corpo, /travadaPorRede/,
    'a retomada tem de depender de a faixa ter travado POR REDE');
});

test('`stalled` e `waiting` existem e nao tem guarda de YouTube', async () => {
  const app = await lerApp();
  for (const evento of ['stalled', 'waiting']) {
    const corpo = corpoDoListener(app, 'audio', evento);
    assert.ok(corpo, `o app tem de escutar \`${evento}\` no elemento de audio`);
    assert.ok(!/isYouTubeTrack\(\)/.test(corpo),
      `\`${evento}\`: a guarda de YouTube bloquearia o caminho mais usado`);
  }
});

test('o audio do YouTube e servido pelo `<audio>` — a razao da correcao', async () => {
  // Se isto deixar de ser verdade, a guarda passa a fazer sentido de novo.
  // O teste documenta a MEDICAO que justificou a correcao.
  const server = await readFile(join(APP, 'server.mjs'), 'utf8');
  assert.match(server, /\/api\/ytmusic-stream/,
    'o servidor tem de expor o proxy de audio do YouTube — foi o que fez o <audio> ser o elemento que toca');
});
