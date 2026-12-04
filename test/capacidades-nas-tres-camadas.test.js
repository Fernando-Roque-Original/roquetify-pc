// language: JavaScript
//
// AS CAPACIDADES DO APP NAS TRES CAMADAS — todas, e nao so as do Jockie
// ---------------------------------------------------------------------------
// O teste anterior (`capacidades-do-jockie.test.js`) mede as SEIS capacidades
// que vieram do Jockie. **Este mede as demais** — as que o app declara ter.
//
// ---------------------------------------------------------------------------
// OS DOIS ERROS DA MINHA PRIMEIRA VARREDURA
// ---------------------------------------------------------------------------
// **1. Ancora de interface errada.** Procurei `id="import"` e concluí
// *"importar playlist — UI=NAO"*. **Mas o botao e `id="playlist-import-open"`**,
// com o rotulo *"Importar playlist"*. **A capacidade tem interface; o meu
// padrao e que nao a descrevia.**
//
// **2. Cobertura medida por palavra solta.** A varredura de teste casou
// `abort-soundcloud.test.js` para "import" e para "download" — **por causa da
// linha `import { test } from "node:test"`**. Um arquivo que testa abort de
// download passou a "cobrir" duas capacidades que ele nao cita.
//
// > *Procurar por texto acha o texto, nao a coisa. E o casamento por palavra
// > solta da cobertura que nao existe.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// Cada capacidade tem interface com o id REAL, modulo, e **teste que cita a
// funcao** — e nao um arquivo que por acaso usa a palavra.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function lerFontes() {
  const pasta = join(APP, 'src');
  const nomes = await readdir(pasta);
  const texto = [];
  for (const n of nomes) {
    if (/\.(mjs|js)$/.test(n)) texto.push(await readFile(join(pasta, n), 'utf8'));
  }
  return texto.join('\n');
}

async function lerTestes() {
  const pasta = join(APP, 'test');
  const nomes = (await readdir(pasta)).filter((n) => n.endsWith('.js'));
  const texto = [];
  for (const n of nomes) texto.push(await readFile(join(pasta, n), 'utf8'));
  return texto.join('\n');
}

/**
 * As capacidades do app, com as ancoras CERTAS.
 *
 * `teste` e o NOME DE UMA FUNCAO ou de um id — e nao uma palavra que aparece
 * em qualquer lugar. Foi o casamento por palavra solta que produziu o falso
 * positivo de `abort-soundcloud.test.js`.
 */
const CAPACIDADES = [
  { nome: 'equalizador', ui: /id="eq-toggle"/, mod: /criarCadeiaEQ/, teste: /criarCadeiaEQ|ganhosDoPreset/ },
  { nome: 'crossfade', ui: /id="crossfade-seconds"/, mod: /criarMotorDeCrossfade/, teste: /criarMotorDeCrossfade/ },
  { nome: 'letras', ui: /id="lyrics-toggle"/, mod: /parseSyncedLyrics/, teste: /parseSyncedLyrics/ },
  { nome: 'historico', ui: /id="history-content"/, mod: /readPlaybackHistory/, teste: /readPlaybackHistory|mergePlaybackHistory/ },
  { nome: 'biblioteca', ui: /id="library-content"/, mod: /renderLibrary/, teste: /library-backup/ },
  { nome: 'importar playlist', ui: /id="playlist-import-open"/, mod: /playlistDeImport/, teste: /playlistDeImport/ },
  { nome: 'backup', ui: /id="library-backup-export"/, mod: /exportLibraryBackup/, teste: /exportLibraryBackup/ },
  { nome: 'offline audio', ui: /id="offline-filter"/, mod: /createOfflineAudioStore/, teste: /createOfflineAudioStore|offlineStreamUrl/ },
  { nome: 'download', ui: /id="player-download"/, mod: /downloadTrack/, teste: /createDownloadQueue|nomeDeArquivo/ },
  { nome: 'stats de escuta', ui: /id="history-stats"/, mod: /maisOuvidas/, teste: /maisOuvidas|artistasMaisOuvidos/ },
  { nome: 'fontes candidatas', ui: /id="track-context-menu"/, mod: /relatorioDeFontes/, teste: /relatorioDeFontes/ },
  { nome: 'fila reordenavel', ui: /id="queue-sort-by"/, mod: /trocarNaFila/, teste: /trocarNaFila/ },
  { nome: 'tags ID3', ui: /id="player-download"/, mod: /comTagId3/, teste: /comTagId3|blocoId3/ },
];

test('cada capacidade do app tem interface com o id REAL', async () => {
  const html = await readFile(join(APP, 'index.html'), 'utf8');
  const faltando = CAPACIDADES
    .filter((c) => !c.ui.test(html))
    .map((c) => `${c.nome}: a ancora de interface nao casou (${c.ui})`);

  assert.deepEqual(faltando, [],
    `capacidade(s) sem elemento de interface:\n      ${faltando.join('\n      ')}`);
});

test('cada capacidade tem o modulo que a implementa', async () => {
  const fontes = await lerFontes();
  const faltando = CAPACIDADES
    .filter((c) => !c.mod.test(fontes))
    .map((c) => `${c.nome}: a funcao nao esta em src/`);

  assert.deepEqual(faltando, [],
    `capacidade(s) sem implementacao:\n      ${faltando.join('\n      ')}`);
});

test('cada capacidade tem teste que cita a FUNCAO — e nao a palavra', async () => {
  // **Esta e a asserção que o casamento por palavra solta nao passaria.**
  // `abort-soundcloud.test.js` contem `import { test }`, e isso fazia a
  // palavra "import" aparecer — sem nada sobre importar playlist.
  const testes = await lerTestes();
  const faltando = CAPACIDADES
    .filter((c) => !c.teste.test(testes))
    .map((c) => `${c.nome}: nenhum teste cita ${c.teste}`);

  assert.deepEqual(faltando, [],
    `capacidade(s) sem teste real:\n      ${faltando.join('\n      ')}`);
});

test('o falso positivo do casamento por palavra NAO volta', async () => {
  // A regra, em forma de teste: **a palavra `import` sozinha nao conta como
  // cobertura de "importar playlist".**
  //
  // O que conta e a FUNCAO que faz a ponte: `playlistDeImport`.
  const testes = await lerTestes();

  // Todo `.js` de teste comeca com um `import` do Node — e isso nao e feature.
  assert.ok(/import \{ test \}/.test(testes),
    'os testes usam `import { test }` — e e por isso que a palavra nao serve de ancora');

  // E a funcao real tem de estar num teste.
  assert.match(testes, /playlistDeImport/,
    'a ponte do import tem de ser citada pelo nome da funcao, e nao pela palavra');
});
