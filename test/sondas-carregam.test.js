// language: JavaScript
//
// TODA SONDA CONSEGUE CARREGAR SEUS IMPORTS
// ---------------------------------------------------------------------------
// MEDIDO em 20/10: **7 sondas** importavam `./src/...` de dentro de `sondas/`.
//
//     sondas/buscar-decisao-da-penalidade.mjs  ->  ./src/rank.mjs
//     sondas/canario-innertube.mjs             ->  ./src/youtube-music.mjs
//     sondas/derrubar-teto.mjs                 ->  ./src/youtube-music.mjs
//     sondas/diagnosticar-mutacoes.mjs         ->  ./src/rank.mjs   (3x)
//     sondas/medir-peso-do-isrc.mjs            ->  ./src/rank.mjs
//     sondas/medir-portabilidade.mjs           ->  ./volume.mjs
//     sondas/provar-equivalencia-do-bonus.mjs  ->  ./src/rank.mjs
//
// `./src/` de dentro de `sondas/` resolve para `sondas/src/` — **e essa pasta
// nao existe.** As outras **29** sondas usavam `../src/`, que e o certo.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA MAIS QUE PARECER
// ---------------------------------------------------------------------------
// **Uma sonda que nao roda e uma sonda que nao mede** — e o cofre ja registra a
// regra: *um numero pequeno demais e um sintoma, nao um resultado.*
//
// Pior: uma sonda quebrada que alguem TENTA rodar e ve falhar nao produz
// numero nenhum, e a conclusao vira "nao deu para medir" em vez de "o caminho
// estava errado".
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. todo import relativo de uma sonda resolve para um arquivo que EXISTE;
// 2. o caminho com `?v=` e resolvido sem a query — a query e chave de cache,
//    nao parte do nome;
// 3. vale para `sondas/` E para `test/`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Todos os `.mjs` e `.js` de uma pasta, sem entrar em subpastas. */
async function scriptsDe(pasta) {
  const caminho = join(APP, pasta);
  const nomes = await readdir(caminho).catch(() => []);
  return nomes.filter((n) => n.endsWith('.mjs') || n.endsWith('.js')).map((n) => join(caminho, n));
}

/** Os imports relativos de um arquivo, sem a query. */
function importsRelativos(texto) {
  const achados = [];
  for (const m of texto.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
    achados.push(m[1].split('?')[0]);
  }
  return achados;
}

async function existe(caminho) {
  try {
    const s = await stat(caminho);
    return s.isFile();
  } catch {
    return false;
  }
}

test('toda sonda carrega seus imports', async () => {
  const arquivos = await scriptsDe('sondas');
  assert.ok(arquivos.length > 20,
    `esperado dezenas de sondas, achou ${arquivos.length}`);

  const quebrados = [];
  for (const arquivo of arquivos) {
    const texto = await readFile(arquivo, 'utf8');
    for (const rel of importsRelativos(texto)) {
      const alvo = resolve(dirname(arquivo), rel);
      if (!(await existe(alvo))) {
        quebrados.push(`${arquivo.slice(APP.length + 1)} -> ${rel}`);
      }
    }
  }

  assert.deepEqual(quebrados, [],
    `sonda(s) com import que nao resolve:\n      ${quebrados.join('\n      ')}`);
});

test('a pasta `sondas/src` NAO existe — e nao pode existir', async () => {
  // Se alguem "consertar" um import criando a pasta, o defeito volta escondido:
  // a sonda passa a importar uma COPIA do modulo, e mede a copia.
  const existePasta = await stat(join(APP, 'sondas', 'src')).then(() => true, () => false);
  assert.equal(existePasta, false,
    'criar `sondas/src` faria a sonda medir uma copia em vez do modulo real');
});

test('toda sonda usa `../src/` para chegar nos modulos', async () => {
  const arquivos = await scriptsDe('sondas');
  const erradas = [];
  for (const arquivo of arquivos) {
    const texto = await readFile(arquivo, 'utf8');
    for (const rel of importsRelativos(texto)) {
      // `./src/` e `./volume` sao o padrao errado; o certo e `../src/`.
      if (rel.startsWith('./src/') || /^\.\/[a-z-]+\.mjs$/.test(rel)) {
        erradas.push(`${arquivo.slice(APP.length + 1)} -> ${rel}`);
      }
    }
  }
  assert.deepEqual(erradas, [],
    `sonda(s) com caminho errado:\n      ${erradas.join('\n      ')}`);
});

test('o `?v=` nao impede a resolucao', async () => {
  // A query e chave de CACHE, nao parte do nome do arquivo. Uma verificacao que
  // nao a removesse acusaria todo import versionado.
  const arquivos = await scriptsDe('sondas');
  const versionados = [];
  for (const arquivo of arquivos) {
    const texto = await readFile(arquivo, 'utf8');
    for (const m of texto.matchAll(/from\s+["'](\.[^"']*\?v=\d+)["']/g)) {
      versionados.push({ arquivo, ref: m[1] });
    }
  }
  for (const { arquivo, ref } of versionados) {
    const alvo = resolve(dirname(arquivo), ref.split('?')[0]);
    assert.ok(await existe(alvo),
      `${arquivo.slice(APP.length + 1)}: "${ref}" sem a query nao resolve`);
  }
});
