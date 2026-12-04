// language: JavaScript
//
// O EMPACOTAMENTO CONSEGUE SERVIR OS ARQUIVOS?
// ---------------------------------------------------------------------------
// `asar: true` e o `server.mjs` serve a interface por `createReadStream`.
//
// O Electron **faz patch** em `fs` para ler de dentro do asar — mas esse patch
// vale para o processo principal, e **o comportamento depende de o caminho ser
// resolvido dentro do `app.asar`**.
//
// A pergunta que este teste responde, e ela e barata:
//
//     todos os arquivos que o SERVIDOR le estao na lista `files` do build?
//
// Se um deles ficar de fora, o app empacotado abre com a interface quebrada —
// e o sintoma seria "nao carrega", sem erro visivel no build.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. os arquivos que o servidor serve estao cobertos por `build.files`;
// 2. o `main` do package aponta para um arquivo que existe;
// 3. o preload existe e esta coberto;
// 4. nenhuma versao `latest` sobrou nas dependencias.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A lista `files` do electron-builder, com os padroes expandidos. */
function coberto(caminho, padroes) {
  const limpo = caminho.replace(/\\/g, '/');
  for (const p of padroes) {
    if (p.endsWith('/**/*')) {
      const pasta = p.slice(0, -5);
      if (limpo === pasta || limpo.startsWith(`${pasta}/`)) return true;
    }
    if (p === limpo) return true;
  }
  return false;
}

test('o `main` aponta para um arquivo que existe', async () => {
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  assert.ok(pkg.main, 'o package precisa declarar `main`');
  const s = await stat(join(APP, pkg.main)).catch(() => null);
  assert.ok(s?.isFile(), `\`main\` aponta para ${pkg.main}, que nao existe`);
});

test('todo arquivo que a interface carrega esta coberto pelo build', async () => {
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const padroes = pkg.build?.files ?? [];
  assert.ok(padroes.length > 0, 'o build precisa declarar `files`');

  // O que o servidor serve, e o que a pagina pede.
  const necessarios = [
    'index.html',
    'styles.css',
    'sw.js',
    'manifest.webmanifest',
    'server.mjs',
    'package.json',
    'src/app.js',
    'src/playlists.mjs',
    'src/fontes-candidatas.mjs',
    'src/stats-de-escuta.mjs',
    'src/tags-de-audio.mjs',
    'src/fila-reordenavel.mjs',
    'icons/roquetify.svg',
    'electron/main.mjs',
    'electron/preload.cjs',
  ];

  const fora = [];
  for (const arquivo of necessarios) {
    const existe = await stat(join(APP, arquivo)).then(() => true, () => false);
    if (!existe) { fora.push(`${arquivo} (nao existe no disco)`); continue; }
    if (!coberto(arquivo, padroes)) fora.push(`${arquivo} (fora da lista \`files\`)`);
  }

  assert.deepEqual(fora, [],
    `arquivo(s) que o app empacotado nao teria:\n      ${fora.join('\n      ')}`);
});

test('os icones do manifest existem e estao cobertos', async () => {
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const manifest = JSON.parse(await readFile(join(APP, 'manifest.webmanifest'), 'utf8'));
  const padroes = pkg.build?.files ?? [];

  for (const icone of manifest.icons ?? []) {
    const caminho = String(icone.src).replace(/^\.\//, '');
    const existe = await stat(join(APP, caminho)).then(() => true, () => false);
    assert.ok(existe, `o manifest declara ${caminho}, que nao existe`);
    assert.ok(coberto(caminho, padroes), `o icone ${caminho} esta fora do build`);
  }
});

test('nenhuma dependencia de build ficou em `latest`', async () => {
  // `latest` significa que o build de amanha pode nao ser o de hoje — e o
  // cofre ja registrou isso como pendencia.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const campos = ['dependencies', 'devDependencies', 'optionalDependencies'];
  const soltos = [];
  for (const campo of campos) {
    for (const [nome, versao] of Object.entries(pkg[campo] ?? {})) {
      if (versao === 'latest' || versao === '*' || versao === '') {
        soltos.push(`${nome}: "${versao}"`);
      }
    }
  }
  assert.deepEqual(soltos, [], `dependencia(s) sem versao fixa: ${soltos.join(', ')}`);
});

test('o `asar` esta decidido, e nao por acidente', async () => {
  // `asar: true` e o padrao do electron-builder. O que importa e que a decisao
  // seja EXPLICITA — porque ela muda como o servidor le os arquivos.
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  assert.equal(typeof pkg.build?.asar, 'boolean',
    '`build.asar` tem de estar declarado explicitamente (true ou false)');
});

test('os artefatos de uma mesma pasta `dist` sao do MESMO build', async () => {
  // =========================================================================
  // MEDIDO em 20/10: o `.exe` era de 19:30 e o `.zip` era de 14/10 11:56
  // =========================================================================
  // Eu rodei `--win portable --dir`, e o `--dir` **nao gera zip**. O `.zip`
  // que estava na pasta era de **quatro dias antes** — com o MESMO
  // `5.1.0` no nome.
  //
  // **Quem baixasse o ZIP levaria a build velha achando que era a nova.**
  //
  // A versao no nome do arquivo nao carrega data. A unica defesa e conferir
  // se os artefatos da mesma pasta foram gerados juntos.
  const pastas = (await readdir(APP)).filter((n) => n.startsWith('dist-windows-'));
  const divergentes = [];

  for (const pasta of pastas) {
    const arquivos = await readdir(join(APP, pasta)).catch(() => []);
    const artefatos = [];
    for (const nome of arquivos) {
      if (!/\.(exe|zip|msi|dmg|AppImage|deb|rpm)$/.test(nome)) continue;
      const s = await stat(join(APP, pasta, nome));
      artefatos.push({ nome, mtime: s.mtimeMs });
    }
    if (artefatos.length < 2) continue;

    const maisNovo = Math.max(...artefatos.map((a) => a.mtime));
    const maisVelho = Math.min(...artefatos.map((a) => a.mtime));
    const horas = (maisNovo - maisVelho) / 3_600_000;

    // Uma hora e folga suficiente para um build de varios alvos.
    if (horas > 1) {
      const velho = artefatos.find((a) => a.mtime === maisVelho) ? artefatos.find((a) => a.mtime === maisVelho).nome : '';
      const novos = artefatos.filter((a) => a.mtime !== maisVelho).map((a) => a.nome);
      divergentes.push(
        `${pasta}: ${velho} é ${horas.toFixed(1)}h mais novo que ${novos.join(', ')}`);
    }
  }

  assert.deepEqual(divergentes, [],
    `artefato(s) de builds diferentes na mesma pasta:\n      ${divergentes.join('\n      ')}`);
});
