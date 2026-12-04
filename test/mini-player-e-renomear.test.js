// language: JavaScript
//
// OS DOIS DEFEITOS DE PRODUTO QUE O OPERADOR RELATOU
// ---------------------------------------------------------------------------
// Ele disse: *"melhorar a funçao miniplayer atualmente quebrada, e questões
// como criar playlist ao editar nome o nome só muda se atualizar o app"*.
//
// **Os dois foram reproduzidos e medidos.** E os dois são a mesma família:
// **um estado que muda num lugar e não é anunciado nos outros.**
//
// ---------------------------------------------------------------------------
// B1. O MINI PLAYER — o estado não sobrevivia ao fechar o app
// ---------------------------------------------------------------------------
// MEDIDO, antes:
//
//     let miniPlayerEnabled = false;    <- nascia FALSO, sempre
//     normalBounds = new WeakMap()      <- morre com o processo
//
// A cadeia: liga o mini → `480x190` + `alwaysOnTop` → **fecha o app** → reabre
// → a janela volta ao padrão **e o CSS não aplica o mini**. *A tela fica no meio
// do caminho.*
//
// **É o mesmo defeito do EXE que abria duas janelas:** estado de sessão que
// ninguém guarda.
//
// MEDIDO, depois:
//
//     ANTES:   salvo=None  classe=False
//     LIGADO:  salvo='1'   classe=True
//     DEPOIS DE RECARREGAR: salvo='1'  classe=True
//     >>> o estado SOBREVIVEU? SIM
//
// ---------------------------------------------------------------------------
// B2. O NOME DA PLAYLIST — mudava num lugar só
// ---------------------------------------------------------------------------
// MEDIDO, antes: `writePlaylists(renomearPlaylist(...))` + `renderPlaylist(id)`
// redesenha **a tela aberta**. A Biblioteca e a barra lateral ficavam com o
// nome antigo.
//
// **E tinha um segundo defeito, que ele ainda não viu:** usava
// `window.prompt` — que **não existe em PWA instalado no celular** e o
// Electron bloqueia. E quando bloqueado ele devolve `null`, **que é
// indistinguível de "o usuário cancelou"**.
//
// MEDIDO, depois:
//
//     título da playlist ....... 'Nome NOVO'
//     barra lateral ............ tem o novo, e o velho sumiu
//     Biblioteca ............... tem o novo, e o velho sumiu
//     diálogo .................. abriu, focou no campo, e fechou
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o mini player é LIDO do armazenamento e ESCRITO nele;
// 2. o sinal de "estava em mini" é explícito no arquivo do Electron;
// 3. o renomear redesenha OS QUATRO leitores do nome;
// 4. **não há `window.prompt` no app** — ele não serve para celular nem Electron.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Tira os comentarios de linha e de bloco.
 *
 * **Isto nao e preciosismo: e o defeito que me pegou TRES VEZES.**
 * Eu escrevo num comentario o codigo que estou consertando — *"antes era
 * `let miniPlayerEnabled = false`"* — e um teste que le o arquivo inteiro
 * acha que o defeito voltou.
 *
 * > *O texto sobre o defeito nao e o defeito.*
 *
 * Ja aconteceu com `@media` (num documento), com o nome da propriedade de GPU
 * proibida (no `styles.css`) e agora aqui. **A defesa e estrutural: procurar
 * no CODIGO, e nao no texto.**
 */
function semComentarios(fonte) {
  return fonte
    .replace(/\/\*[\s\S]*?\*\//g, ' ')   // bloco
    .replace(/^\s*\/\/.*$/gm, ' ');        // linha
}

const lerApp = async () => semComentarios(await readFile(join(APP, 'src', 'app.js'), 'utf8'));
const lerMain = async () => semComentarios(await readFile(join(APP, 'electron', 'main.mjs'), 'utf8'));

// ===========================================================================
// B1 — O MINI PLAYER
// ===========================================================================

test('o mini player e LIDO do armazenamento na abertura', async () => {
  // =======================================================================
  // `let miniPlayerEnabled = false` ERA O DEFEITO
  // =======================================================================
  // **Era um literal, e por isso nascia falso em toda abertura** — mesmo que o
  // usuario tivesse deixado o mini player ligado.
  const app = await lerApp();

  assert.doesNotMatch(app, /let miniPlayerEnabled = false;/,
    'o mini player voltou a nascer `false` fixo — o estado nao sobrevive ao fechar');

  assert.match(app, /let miniPlayerEnabled = lerMiniPlayerSalvo\(\)/,
    'o mini player nao e lido do armazenamento na abertura');
});

test('o mini player e ESCRITO ao ligar e ao desligar', async () => {
  const app = await lerApp();

  assert.match(app, /salvarMiniPlayer\(miniPlayerEnabled\)/,
    'o estado do mini player nao e gravado ao mudar');

  // E o `toggleMiniPlayer` grava ANTES de aplicar — se o IPC falhar, os dois
  // lados nao ficam em estados diferentes.
  const m = app.match(/async function toggleMiniPlayer[\s\S]{0,700}/);
  assert.ok(m, 'nao achei o `toggleMiniPlayer`');
  // O `await` do CODIGO. **A versao anterior procurava o primeiro `await` do
  // trecho — e o primeiro estava dentro do meu proprio comentario.**
  const corpo = semComentarios(m[0]);
  const posSalvar = corpo.indexOf('salvarMiniPlayer');
  const posAwait = corpo.indexOf('await');
  assert.ok(posSalvar >= 0, 'o `toggleMiniPlayer` nao chama `salvarMiniPlayer`');
  assert.ok(posAwait < 0 || posSalvar < posAwait,
    'o mini player grava DEPOIS do `await` — se o IPC falhar, o renderer e a janela divergem');
});

test('a leitura aguenta o armazenamento indisponivel', async () => {
  // =======================================================================
  // O MINI PLAYER E CONFORTO, E NAO REQUISITO
  // =======================================================================
  // `localStorage` pode lancar em modo restrito. **Falhar aqui nao pode
  // derrubar o boot** — o app inteiro ficaria sem abrir por causa de uma
  // preferencia de tamanho de janela.
  const app = await lerApp();

  const m = app.match(/function lerMiniPlayerSalvo\(\)\s*\{[\s\S]{0,400}?\n\}/);
  assert.ok(m, 'nao achei o `lerMiniPlayerSalvo`');
  assert.match(m[0], /catch/,
    'a leitura do mini player nao trata o armazenamento indisponivel — ela derruba o boot');
});

test('o Electron guarda as medidas em DISCO, e nao so na memoria', async () => {
  // =======================================================================
  // O `WeakMap` MORRIA COM O PROCESSO
  // =======================================================================
  const main = await lerMain();

  assert.match(main, /arquivoDeJanela/,
    'o Electron nao tem arquivo para as medidas da janela — elas morrem com o processo');
  assert.match(main, /function lerJanelaSalva/,
    'nao ha leitura das medidas salvas');
  assert.match(main, /await salvarJanela\(/,
    'nao ha gravacao das medidas');

  // E o arquivo vive ao lado dos dados do usuario, como os downloads.
  assert.match(main, /app\.getPath\("userData"\)/,
    'o arquivo de janela nao usa o `userData`');
});

test('o sinal de "estava em mini" e EXPLICITO', async () => {
  // =======================================================================
  // UM CAMPO QUE SEMPRE EXISTE NAO DISTINGUE NADA
  // =======================================================================
  // A primeira versao usava `miniX`/`miniY` como sinal — **e eles passam a
  // existir depois do PRIMEIRO salvamento, mesmo sem nunca ter ligado o mini
  // player.** A janela nasceria em mini para sempre.
  const main = await lerMain();

  assert.match(main, /estavaEmMini/,
    'o sinal de "estava em mini" nao existe — a janela pode nascer em mini sem motivo');
  assert.match(main, /estavaEmMini: true/,
    'ligar o mini nao grava o sinal');
  assert.match(main, /estavaEmMini: false/,
    'desligar o mini nao limpa o sinal');
});

test('a janela NASCE no tamanho salvo', async () => {
  // **Aplicar o tamanho depois faria a janela pular na frente do usuario.**
  const main = await lerMain();

  assert.match(main, /const ondeEstava = await lerJanelaSalva\(\)/,
    'a criacao da janela nao le as medidas salvas');
  assert.match(main, /const nasceEmMini/,
    'a criacao da janela nao considera o mini player');
});

// ===========================================================================
// B2 — O NOME DA PLAYLIST
// ===========================================================================

test('renomear redesenha os QUATRO leitores do nome', async () => {
  // =======================================================================
  // QUATRO LUGARES MOSTRAM O MESMO NOME
  // =======================================================================
  //   1. o titulo da tela da playlist   -> `renderPlaylist`
  //   2. os cards da Biblioteca         -> `renderLibrary`
  //   3. a barra lateral                -> `renderSidebarPlaylists`
  //   4. o titulo do documento          -> `runRoute`
  //
  // **Redesenhar um so era o defeito.** *O nome novo entrava no dado, e so a
  // tela que estava aberta ficava sabendo.*
  const app = await lerApp();

  const m = app.match(/function aplicarNomeDaPlaylist\([\s\S]{0,900}?\n\}/);
  assert.ok(m, 'nao achei o `aplicarNomeDaPlaylist`');

  for (const alvo of ['renderPlaylist', 'renderLibrary', 'renderSidebarPlaylists', 'runRoute']) {
    assert.match(m[0], new RegExp(alvo),
      `o renomear nao redesenha \`${alvo}\` — um dos quatro leitores fica com o nome antigo`);
  }
});

test('nao ha `window.prompt` no app', async () => {
  // =======================================================================
  // UMA JANELA DO SISTEMA OPERACIONAL NAO E UMA INTERFACE
  // =======================================================================
  // **`window.prompt` nao existe em PWA instalado no celular**, e o Electron o
  // bloqueia. **E quando bloqueado ele devolve `null`** — indistinguivel de
  // "o usuario cancelou", que e um resultado legitimo.
  //
  // > *Para um app que vai ser celular E desktop, uma janela que o sistema
  // > desenha por fora nao e uma interface — e um bilhete.*
  const app = await lerApp();

  const usos = [...app.matchAll(/window\.prompt\s*\(/g)];
  assert.deepEqual(usos.map((m) => m[0]), [],
    'o app usa `window.prompt` — ele nao existe no celular e o Electron o bloqueia');
});

test('o dialogo de renomear existe no HTML, com formulario proprio', async () => {
  const html = await readFile(join(APP, 'index.html'), 'utf8');

  for (const id of ['playlist-rename-dialog', 'playlist-rename-form',
    'playlist-rename-input', 'playlist-rename-status']) {
    assert.ok(html.includes(`id="${id}"`),
      `falta o \`#${id}\` no HTML — o dialogo de renomear nao existe`);
  }

  // O `<form method="dialog">` e o mesmo padrao dos outros dialogos do app:
  // `Esc` e cancelar fecham sozinhos, e `event.submitter.value` diz qual botao.
  assert.match(html, /<form id="playlist-rename-form" method="dialog">/,
    'o formulario de renomear nao usa `method="dialog"`');
});

test('o nome vazio e recusado com aviso, e o dialogo fica aberto', async () => {
  // **Fechar o dialogo num nome vazio faz o usuario perder o que digitou.**
  const app = await lerApp();

  const m = app.match(/playlistRenameForm\?\.addEventListener\("submit"[\s\S]{0,900}?\n\}\);/);
  assert.ok(m, 'nao achei o tratamento do `submit`');
  assert.match(m[0], /preventDefault\(\)/,
    'o nome vazio fecha o dialogo — o usuario perde o que digitou');
  assert.match(m[0], /não pode ficar vazio/,
    'nao ha aviso para o nome vazio');
});
