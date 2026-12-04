// language: JavaScript
//
// O DOWNLOAD NAO TRAVA PARA SEMPRE — e isto e a verificacao de um `finally`
// ---------------------------------------------------------------------------
// `downloadTrack` tem a guarda que impede disparar duas vezes:
//
//     L412:  if (pendingDownloads.has(item.id)) return;
//     L413:  pendingDownloads.add(item.id);
//
// E a limpeza:
//
//     L470:  pendingDownloads.delete(item.id);      dentro de `finally`
//
// **A DUPLA E O QUE IMPORTA:**
//
//   - sem o `add`, o mesmo clique dispara N downloads;
//   - sem o `delete` no `finally`, uma falha de rede deixa a faixa
//     **eternamente "na fila"** — e o usuario nao consegue tentar de novo.
//
// O segundo defeito e o pior dos dois: ele **nao aparece em uso normal** e
// **so aparece quando algo ja deu errado** — que e exatamente quando o usuario
// precisa tentar outra vez.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO E UM TESTE E NAO UMA REVISAO
// ---------------------------------------------------------------------------
// Um `finally` que perde o `delete` continua passando em qualquer teste que so
// exercita o caminho feliz. **A propriedade a verificar e estrutural:** a
// limpeza tem de estar no `finally`, e nao depois do `try`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo, corpoDe } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o download tem guarda contra disparo duplo', async () => {
  const corpo = corpoDe(await lerApp(), 'downloadTrack');
  assert.ok(corpo, '`downloadTrack` tem de existir');

  const posGuarda = corpo.indexOf('pendingDownloads.has(item.id)');
  const posAdd = corpo.indexOf('pendingDownloads.add(item.id)');

  assert.ok(posGuarda > 0, 'falta a guarda `pendingDownloads.has`');
  assert.ok(posAdd > posGuarda,
    'o `add` tem de vir DEPOIS da guarda — antes, a guarda nunca barraria nada');
});

test('a limpeza esta no `finally`, e nao depois do `try`', async () => {
  // =======================================================================
  // A PROPRIEDADE E ESTRUTURAL, E NAO DE CAMINHO FELIZ
  // =======================================================================
  // Um `delete` depois do `try` passa em qualquer teste que so exercita o
  // sucesso. **A falha de rede deixa a faixa eternamente "na fila"** — e o
  // usuario nao consegue tentar de novo justamente quando precisa.
  const corpo = corpoDe(await lerApp(), 'downloadTrack');

  const posFinally = corpo.indexOf('finally {');
  const posDelete = corpo.indexOf('pendingDownloads.delete(item.id)');

  assert.ok(posFinally > 0, '`downloadTrack` tem de ter um `finally`');
  assert.ok(posDelete > 0, 'falta o `pendingDownloads.delete`');
  assert.ok(posDelete > posFinally,
    'o `delete` esta FORA do `finally` — uma falha deixaria a faixa travada na fila para sempre');
});

test('a interface e atualizada quando o download entra E quando sai', async () => {
  // Se a atualizacao so rodasse na entrada, a contagem de "na fila" ficaria
  // presa enquanto o download acabava.
  //
  // A saida NAO passa por `updateDownloadUI()`: ela chama `refreshDownloads()`,
  // que redesenha a biblioteca E a contagem. **O teste mede o EFEITO, e nao o
  // nome da funcao** — exigir o nome exato seria travar a implementacao.
  const corpo = corpoDe(await lerApp(), 'downloadTrack');

  assert.match(corpo, /updateDownloadUI\(\)/,
    'falta a atualizacao na ENTRADA — o botao nao mostraria "baixando"');

  const posFinally = corpo.indexOf('finally {');
  const saida = corpo.slice(posFinally, posFinally + 200);
  assert.match(saida, /refreshDownloads\(\)|updateDownloadUI\(\)/,
    'falta a atualizacao na SAIDA — a contagem de "na fila" ficaria presa');
});

test('a fila de download tem um dono so', async () => {
  // `createDownloadQueue` serializa. Se `downloadTrack` chamasse o download
  // direto, dois cliques rapidos em faixas diferentes abririam duas conexoes
  // grandes ao mesmo tempo — e no celular isso derruba a primeira.
  const codigo = soCodigo(await lerApp());
  assert.match(codigo, /const downloadQueue = createDownloadQueue\(\)/,
    'a fila tem de ser criada uma vez, no topo');
  assert.match(codigo, /downloadQueue\.add\(/,
    'os downloads tem de passar pela fila, e nao disparar direto');
});
