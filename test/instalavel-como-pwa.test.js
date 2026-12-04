// language: JavaScript
//
// A INSTALABILIDADE COMO PWA — e a limitacao do proprio instrumento
// ---------------------------------------------------------------------------
// O ERRO
// ---------------------------------------------------------------------------
// Medi o `beforeinstallprompt` num Chrome `headless` e ele **nunca disparou**.
// Concluí que faltava um criterio.
//
// **A resposta do proprio Chrome, via CDP:**
//
//     Page.getInstallabilityErrors -> [{"errorId": "in-incognito"}]
//     Page.getAppManifest          -> errors: []
//
// **O `headless` roda em modo ANONIMO — e PWA nao e instalavel em anonimo.**
//
// > *O instrumento rodava no unico modo onde a coisa medida nao pode funcionar.*
//
// ---------------------------------------------------------------------------
// O QUE E VERIFICAVEL, E O QUE NAO E
// ---------------------------------------------------------------------------
// MEDIDO:
//
//     manifest servido ............ SIM (817 bytes), display standalone
//     icones ...................... 3, e o tamanho REAL bate com o declarado
//                                   192x192 -> 192x192
//                                   512x512 -> 512x512
//                                   any     -> svg
//     service worker .............. registra e CONTROLA a pagina
//     erros de manifest ........... nenhum
//
// **O que NAO da para medir aqui:** o `beforeinstallprompt` disparar, e o app
// abrir em `standalone`. Os dois exigem janela com interface.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. os icones DECLARADOS no manifest existem, **com o tamanho que declaram**;
// 2. o manifest declara `display` aceito pelo Chrome;
// 3. a sonda **declara a propria limitacao** em vez de reportar "nao instalavel";
// 4. o tamanho do PNG e conferido pelo cabecalho, e nao pelo nome do arquivo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerManifest = async () =>
  JSON.parse(await readFile(join(APP, 'manifest.webmanifest'), 'utf8'));

test('os icones do manifest existem, com o tamanho declarado', async () => {
  // =======================================================================
  // O TAMANHO ESTA NO CABECALHO DO PNG, E NAO NO NOME
  // =======================================================================
  // **Um arquivo chamado `roquetify-192.png` pode ter 128x128 por dentro.** O
  // Chrome le o cabecalho, e nao o nome.
  //
  // MEDIDO: os tres batem.
  const m = await lerManifest();
  assert.ok(m.icons?.length > 0, 'o manifest nao declara icone nenhum');

  for (const icone of m.icons) {
    const caminho = join(APP, icone.src.replace(/^\.\//, ''));
    const existe = await stat(caminho).then((s) => s.isFile(), () => false);
    assert.ok(existe, `o icone \`${icone.src}\` e declarado e nao existe`);

    if (icone.type === 'image/png') {
      const dados = await readFile(caminho);
      // Cabecalho PNG: os 8 primeiros bytes sao a assinatura, e a largura e a
      // altura sao big-endian nos bytes 16..24.
      const assinatura = dados.subarray(0, 8).toString('hex');
      assert.equal(assinatura, '89504e470d0a1a0a',
        `\`${icone.src}\` nao e um PNG de verdade`);

      const largura = dados.readUInt32BE(16);
      const altura = dados.readUInt32BE(20);
      assert.equal(`${largura}x${altura}`, icone.sizes,
        `\`${icone.src}\` declara ${icone.sizes} e o PNG tem ${largura}x${altura}`);
    }
  }
});

test('o manifest declara um `display` que o Chrome aceita', async () => {
  // O Chrome exige `standalone`, `fullscreen` ou `minimal-ui`. **`browser` nao
  // e instalavel** — e e o valor padrao se ninguem declarar.
  const m = await lerManifest();

  assert.ok(['standalone', 'fullscreen', 'minimal-ui'].includes(m.display),
    `\`display: ${m.display}\` nao e aceito — o Chrome exige standalone, fullscreen ou minimal-ui`);
});

test('o manifest tem `start_url`, `name` e `short_name`', async () => {
  const m = await lerManifest();
  for (const campo of ['name', 'short_name', 'start_url']) {
    assert.ok(m[campo], `o manifest nao declara \`${campo}\``);
  }
});

test('a sonda declara a limitacao do modo anonimo', async () => {
  // =======================================================================
  // DECLARAR O QUE NAO DA PARA MEDIR
  // =======================================================================
  // **Uma sonda que reporta "nao instalavel" quando o problema e o modo
  // anonimo do proprio instrumento mente sobre o app.**
  //
  // A sonda tem de dizer: *"o `beforeinstallprompt` exige janela com interface
  // — nao medido aqui"*.
  const sonda = join(APP, 'sondas', 'medir-instalabilidade-pwa.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'falta `sondas/medir-instalabilidade-pwa.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /in-incognito/,
    'a sonda nao trata o `in-incognito` — ela reportaria "nao instalavel" por causa do proprio ambiente');
  assert.match(fonte, /NAO VERIFICAVEL|nao medido aqui|exige janela com interface/i,
    'a sonda nao declara o que NAO da para medir — sem isso ela parece dizer que o app nao instala');
});

test('a sonda confere o tamanho do PNG pelo cabecalho', async () => {
  // **Pelo nome do arquivo nao vale:** o Chrome le o cabecalho.
  const sonda = await readFile(
    join(APP, 'sondas', 'medir-instalabilidade-pwa.py'), 'utf8');

  assert.match(sonda, /PNG/,
    'a sonda nao confere o cabecalho do PNG — ela confiaria no nome do arquivo');
  assert.match(sonda, /dados\[16:20\]|readUInt32|int\.from_bytes/,
    'a sonda nao le o tamanho real da imagem');
});
