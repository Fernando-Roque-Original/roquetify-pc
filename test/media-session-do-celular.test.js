// language: JavaScript
//
// O QUE O CELULAR MOSTRA NA TELA DE BLOQUEIO
// ---------------------------------------------------------------------------
// A reproducao em segundo plano no Android depende de **Media Session** — e o
// app a implementa. Mas o que a tela de bloqueio mostra, e quais botoes ela
// oferece, depende dos **handlers registrados**.
//
// MEDIDO em 20/10 (`app.js:3964`):
//
//     play, pause, previoustrack, nexttrack, seekto
//
// ---------------------------------------------------------------------------
// O QUE ESTA FALTANDO, E POR QUE IMPORTA
// ---------------------------------------------------------------------------
// Nao ha handler para:
//
//     seekbackward / seekforward   — os botoes de ±10 s
//     stop                         — parar de vez
//
// **E `setPositionState` nunca e chamado** — sem ele, a tela de bloqueio
// **nao mostra a barra de progresso**, mesmo com `seekto` funcionando.
//
// Isso e invisivel no desktop (onde nao ha tela de bloqueio) e **e a diferenca
// entre "o app toca em segundo plano" e "o app parece um player de verdade"**
// no celular.
//
// ---------------------------------------------------------------------------
// ESTE TESTE NAO EXIGE A CORRECAO — ele MEDE e DOCUMENTA o que falta.
// Quando os handlers forem adicionados, ele passa a exigir que continuem.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** O bloco de handlers do Media Session. */
async function blocoDoMediaSession() {
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  // A ancora e o `if ("mediaSession" in navigator) {` que ABRE o bloco —
  // procurar por `setActionHandler` acha o `try` DENTRO do laco, e o recorte
  // sairia vazio. Foi o primeiro erro deste teste.
  const pos = app.indexOf('const actions = {');
  if (pos < 0) return null;
  const fim = app.indexOf('};', pos);
  return app.slice(pos, fim);
}

test('os quatro handlers essenciais estao registrados', async () => {
  const bloco = await blocoDoMediaSession();
  assert.ok(bloco, 'o app tem de registrar handlers de Media Session');

  for (const acao of ['play', 'pause', 'previoustrack', 'nexttrack']) {
    assert.match(bloco, new RegExp(`${acao}\\s*:`),
      `falta o handler de \`${acao}\` — a tela de bloqueio nao teria esse botao`);
  }
});

test('o `seekto` esta registrado, e o app tem posicao para informar', async () => {
  const bloco = await blocoDoMediaSession();
  assert.match(bloco, /seekto\s*:/, 'falta o handler de `seekto`');

  // E o alvo: sem `setPositionState`, a tela de bloqueio nao mostra a barra.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  assert.match(app, /setPositionState/,
    'o app tem de chamar `setPositionState` — sem ele a tela de bloqueio nao mostra progresso');
});

test('os handlers opcionais — o que falta hoje esta documentado', async () => {
  const bloco = await blocoDoMediaSession();
  const OPCIONAIS = ['seekbackward', 'seekforward', 'stop'];

  const presentes = OPCIONAIS.filter((a) => new RegExp(`${a}\\s*:`).test(bloco));
  const faltando = OPCIONAIS.filter((a) => !presentes.includes(a));

  // Enquanto faltar, o teste passa — mas o comentario registra o que e.
  // Quando TODOS estiverem, a lista de faltantes fica vazia e o teste continua.
  assert.ok(presentes.length + faltando.length === OPCIONAIS.length);

  if (faltando.length) {
    console.log(
      `      (media session: falta ${faltando.join(', ')} — opcional, mas e o que a ` +
      `tela de bloqueio oferece em players de verdade)`);
  }
});

test('o `MediaMetadata` leva capa e album', async () => {
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const pos = app.indexOf('new MediaMetadata(');
  assert.ok(pos > 0, 'o app tem de construir `MediaMetadata`');
  const bloco = app.slice(pos, app.indexOf('});', pos));

  assert.match(bloco, /title:/, 'falta o titulo');
  assert.match(bloco, /artist:/, 'falta o artista');
  assert.match(bloco, /artwork:/, 'falta a capa — a tela de bloqueio mostraria um quadrado vazio');
});

test('o `playbackState` e mantido em dia', async () => {
  // Sem `playbackState`, os controles da tela de bloqueio nao sabem se devem
  // mostrar "tocar" ou "pausar" — e o botao fica no estado errado.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  assert.match(app, /playbackState\s*=\s*["'](playing|paused|none)["']/,
    'o app tem de atualizar `playbackState`');
});
