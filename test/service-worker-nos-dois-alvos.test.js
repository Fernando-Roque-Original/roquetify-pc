// language: JavaScript
//
// O SERVICE WORKER REGISTRA — e nos DOIS alvos
// ---------------------------------------------------------------------------
// MEDIDO: `app.js:4579` diz
//
//     if ("serviceWorker" in navigator && !window.roquetifyDesktop) {
//       navigator.serviceWorker.register("./sw.js");
//     }
//
// **O `!window.roquetifyDesktop` desliga o service worker no Electron.**
//
// ---------------------------------------------------------------------------
// POR QUE ISSO MERECE UM TESTE, E NAO UMA NOTA
// ---------------------------------------------------------------------------
// A intencao original provavelmente era *"no Electron o servidor e local, entao
// o cache do SW nao serve"*. **Mas o efeito e outro, e ele e maior:**
//
//   - o service worker e o que faz **o app abrir SEM O SERVIDOR**;
//   - no EXE o servidor sobe junto — entao parece nao fazer falta;
//   - **e no PWA ele e a diferenca entre abrir e nao abrir offline**.
//
// Ou seja: **a linha que desliga o SW no Electron e a mesma que deixaria o PWA
// sem offline** — e ninguem saberia, porque a condicao e uma so.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a condicao de registro existe;
// 2. o Electron e um caminho CONHECIDO, e nao um acidente;
// 3. o `sw.js` existe e tem `SHELL`;
// 4. o registro acontece no `load`, e nao antes — senao competiria com o boot.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('o registro do service worker tem uma condicao explicita', async () => {
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const pos = app.indexOf('serviceWorker');

  assert.ok(pos > 0, 'o app tem de registrar o service worker');
  const bloco = app.slice(pos, pos + 400);
  assert.match(bloco, /register\(["']\.\/sw\.js["']\)/,
    'o registro tem de apontar para `./sw.js`');
});

test('o Electron e um caminho CONHECIDO no registro', async () => {
  // Se o Electron deixasse de ser tratado explicitamente, o SW rodaria nos dois
  // — e o `sw.js` faria cache de arquivos que o servidor local ja serve. Isso
  // nao quebra, mas confunde duas camadas de cache.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const pos = app.indexOf('"serviceWorker" in navigator');
  assert.ok(pos > 0, 'a condicao de registro tem de existir');

  const linha = app.slice(pos, app.indexOf('\n', pos));
  assert.match(linha, /roquetifyDesktop/,
    'a condicao tem de mencionar o Electron — senao ele nao e um caminho decidido');
});

test('o registro acontece no `load`, e nao antes', async () => {
  // Registrar durante o boot competiria com o carregamento dos modulos — e o
  // SW instalaria um `SHELL` enquanto a pagina ainda pede arquivos.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const pos = app.indexOf('serviceWorker.register');
  const bloco = app.slice(Math.max(0, pos - 200), pos);

  assert.match(bloco, /addEventListener\(["']load["']/,
    'o registro tem de estar dentro do evento `load`');
});

test('o `sw.js` existe e declara um `SHELL`', async () => {
  const existe = await stat(join(APP, 'sw.js')).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'o `sw.js` tem de existir');

  const sw = await readFile(join(APP, 'sw.js'), 'utf8');
  assert.match(sw, /const SHELL = \[/, 'o `sw.js` tem de declarar o `SHELL`');
  assert.match(sw, /index\.html/, 'o `SHELL` tem de incluir a pagina');
  assert.match(sw, /\.\/src\/app\.js/, 'o `SHELL` tem de incluir o app');
});

test('o `SHELL` cobre os modulos que o app importa', async () => {
  // O `sw.test.js` faz a comparacao completa. Aqui se confere so o essencial:
  // um modulo novo no `app.js` sem entrada no `SHELL` quebra o offline.
  const sw = await readFile(join(APP, 'sw.js'), 'utf8');
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  const importados = [...app.matchAll(/from\s+["']\.\/([\w.-]+\.m?js)/g)].map((m) => m[1]);
  const faltando = [...new Set(importados)].filter((nome) => !sw.includes(nome));

  assert.deepEqual(faltando, [],
    `modulo(s) importados pelo app e fora do \`SHELL\`:\n      ${faltando.join('\n      ')}`);
});
