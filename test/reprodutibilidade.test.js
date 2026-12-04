// language: JavaScript
//
// O QUE E REGENERAVEL NAO PRECISA SER GUARDADO — e o que precisa, esta
// ---------------------------------------------------------------------------
// MEDIDO no APP:
//
//     node_modules        450 MB    7.481 arquivos
//     dist-windows-v4     608 MB
//     dist-windows-v4.1   608 MB
//     dist-windows-v5     608 MB
//     dist-windows-v5.1   545 MB
//                       ---------
//                       ~2.819 GB
//
// E o `.gitignore` protege apenas `.env`, `.bak` e log.
//
// ---------------------------------------------------------------------------
// MAS ISTO NAO E UM ALERTA DE GIT — NAO HA GIT
// ---------------------------------------------------------------------------
// MEDIDO: nao existe `.git` no APP nem no Roquetify. O `.gitignore` e uma
// DEFESA PREPARADA, nao uma regra em uso.
//
// **O que importa hoje e outra coisa: o `node_modules` de 450 MB e
// REGENERAVEL** — desde que o `package-lock.json` exista e esteja integro.
//
//     lockfileVersion : 3
//     pacotes         : 285
//     devDependencies : electron 44.9.1, electron-builder ^26.15.3
//
// **O lockfile e o que transforma 450 MB em uma linha de comando.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o `package-lock.json` existe, e versao 3;
// 2. as dependencias declaradas estao travadas nele;
// 3. `.gitignore` cobre o que NAO deve ser versionado;
// 4. os `dist-*` estao cobertos (608 MB cada, puramente regeneraveis).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('o `package-lock.json` existe e e versao 3', async () => {
  const caminho = join(APP, 'package-lock.json');
  const existe = await stat(caminho).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'sem lockfile, `node_modules` de 450 MB nao e reproduzivel');

  const lock = JSON.parse(await readFile(caminho, 'utf8'));
  assert.equal(lock.lockfileVersion, 3,
    `lockfileVersion ${lock.lockfileVersion} — o npm deste projeto grava 3`);
});

test('toda dependencia declarada esta travada no lockfile', async () => {
  // O plano de entrega pede "manter lockfile/reprodutibilidade". Uma
  // dependencia declarada e ausente do lockfile nao e reproduzivel.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const lock = JSON.parse(await readFile(join(APP, 'package-lock.json'), 'utf8'));

  const declaradas = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  };

  const semTrava = [];
  for (const nome of Object.keys(declaradas)) {
    const entrada = lock.packages?.[`node_modules/${nome}`];
    if (!entrada?.version) semTrava.push(nome);
  }

  assert.deepEqual(semTrava, [],
    `dependencia(s) sem versao travada: ${semTrava.join(', ')}`);
});

test('as versoes do lockfile batem com as do `package.json`', async () => {
  // O `package.json` declara `electron: "44.9.1"` (exato). O lockfile tem de
  // ter a mesma versao — uma divergencia aqui e um build que nao reproduz.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const lock = JSON.parse(await readFile(join(APP, 'package-lock.json'), 'utf8'));

  for (const [nome, faixa] of Object.entries(pkg.devDependencies ?? {})) {
    // So compara quando a faixa e EXATA — `^` permite variacao legitima.
    if (/^\d/.test(faixa)) {
      const travada = lock.packages?.[`node_modules/${nome}`]?.version;
      assert.equal(travada, faixa,
        `${nome}: package.json diz ${faixa} e o lockfile tem ${travada}`);
    }
  }
});

test('os `dist-*` estao no `.gitignore`', async () => {
  // 608 MB por pasta, e puramente regeneraveis pelo electron-builder.
  const ignorado = await readFile(join(APP, '.gitignore'), 'utf8');
  const linhas = ignorado.split('\n').map((l) => l.trim());

  assert.ok(linhas.some((l) => l === 'dist-*/' || l === 'dist-*' || l === 'dist-windows-*/'),
    'os `dist-*` (608 MB cada) tem de estar ignorados — sao regeneraveis');
});

test('o `node_modules` esta no `.gitignore`', async () => {
  const ignorado = await readFile(join(APP, '.gitignore'), 'utf8');
  const linhas = ignorado.split('\n').map((l) => l.trim());
  assert.ok(linhas.includes('node_modules/') || linhas.includes('node_modules'),
    '`node_modules` (450 MB) tem de estar ignorado');
});

test('o `.gitignore` NAO ignora o que precisa ser versionado', async () => {
  // A reciproca do teste anterior. Um `.gitignore` que ignora `src/` ou
  // `test/` protege o repositorio destruindo-o.
  const ignorado = await readFile(join(APP, '.gitignore'), 'utf8');
  const linhas = ignorado.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));

  for (const essencial of ['src/', 'test/', 'electron/', 'sondas/', 'especificacao/']) {
    const bloqueado = linhas.some((l) => l === essencial || l === essencial.replace(/\/$/, ''));
    assert.ok(!bloqueado,
      `\`${essencial}\` esta no \`.gitignore\` — isso apagaria codigo do repositorio`);
  }
});
