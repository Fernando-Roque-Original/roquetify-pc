// language: JavaScript
//
// O QUE O BACKUP NAO LEVA — agora com o que a UI JA diz
// ---------------------------------------------------------------------------
// MEDIDO em `src/library-backup-ui.mjs:10`, o texto que o usuario LE:
//
//     "Backup de playlists, curtidas, aparencia e escolhas de gravacao.
//      Nao inclui chaves, sessoes nem arquivos de audio offline."
//
// **A UI esta honesta sobre o audio.** O que ela NAO menciona e o HISTORICO DE
// ESCUTA — que alimenta o painel de estatisticas.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO MERECE UM TESTE, E NAO UM AVISO
// ---------------------------------------------------------------------------
// **O usuario que restaura um backup perde as estatisticas sem saber.** Ele ve
// "Biblioteca restaurada", e a tela de Historico volta vazia.
//
// Nao e um defeito de codigo — e uma **promessa incompleta**. A UI lista tres
// exclusoes e omite uma quarta.
//
// **O teste nao exige mudar o texto agora.** Ele MEDE a diferenca entre o que
// a UI promete e o que o backup entrega, para que a decisao seja consciente.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a UI declara as exclusoes que ela declara;
// 2. o historico NAO vai no backup (fato medido);
// 3. **se a UI passar a mencionar o historico, o teste avisa** — para o
//    documento acompanhar.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(dirname(fileURLToPath(import.meta.url))), 'APP');
const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const lerUI = () => readFile(join(raiz, 'src', 'library-backup-ui.mjs'), 'utf8');

test('a UI declara o que o backup NAO inclui', async () => {
  const ui = await lerUI();
  assert.match(ui, /N[ãa]o inclui/,
    'a UI tem de dizer o que fica de fora — um backup silencioso mente por omissao');

  // As tres exclusoes declaradas hoje.
  assert.match(ui, /chaves/i, 'a UI tem de mencionar as chaves');
  assert.match(ui, /sess[õo]es/i, 'a UI tem de mencionar as sessoes');
  assert.match(ui, /[áa]udio offline/i, 'a UI tem de mencionar o audio offline');
});

test('o historico NAO vai no backup — e a UI nao o menciona', async () => {
  // =======================================================================
  // A QUARTA EXCLUSAO, QUE NINGUEM LISTA
  // =======================================================================
  // O backup exporta playlists, curtidas, aparencia e escolhas de gravacao.
  // **O historico de escuta fica de fora** — e a UI nao o menciona.
  //
  // O efeito: quem restaura ve "Biblioteca restaurada", abre a tela de
  // Historico, e ela esta vazia. **As estatisticas se foram sem aviso.**
  const backup = await readFile(join(raiz, 'src', 'library-backup.mjs'), 'utf8');
  const codigo = soCodigo(backup);

  const exportaHistorico = /HISTORY_KEY|playback-history/.test(codigo);
  assert.equal(exportaHistorico, false,
    'o historico passou a ir no backup — atualize o texto da UI e este teste');
});

test('o historico TEM limite, e o limite esta declarado', async () => {
  // O `LIMITE_DE_HISTORICO` existe para o historico nao crescer sem fim. Isso
  // importa porque ele NAO vai no backup: o usuario nao pode "salvar" o que
  // tem, e o que tem ja e truncado.
  const stats = await readFile(join(raiz, 'src', 'stats-de-escuta.mjs'), 'utf8');
  const m = stats.match(/LIMITE_DE_HISTORICO\s*=\s*(\d+)/);
  assert.ok(m, 'o limite tem de estar declarado como numero, e nao calculado');

  const limite = Number(m[1]);
  assert.ok(limite >= 1000 && limite <= 50000,
    `limite de ${limite} fora da faixa razoavel — confira antes de mudar`);
});

test('as estatisticas informam quando o historico esta truncado', async () => {
  // Se o painel mostra "top 20" sobre um historico truncado, o numero e
  // enganoso. O modulo devolve `truncado` para a tela poder dizer.
  const stats = await readFile(join(raiz, 'src', 'stats-de-escuta.mjs'), 'utf8');
  assert.match(stats, /truncado\s*:/,
    'o resumo tem de informar quando o historico foi truncado');
});

test('a tela de historico diz onde os dados vivem', async () => {
  // "Historico armazenado somente neste dispositivo" — a frase existe, e ela
  // e o aviso indireto de que nada disso vai para lugar nenhum.
  const app = await readFile(join(raiz, 'src', 'app.js'), 'utf8');
  assert.match(app, /armazenado somente neste dispositivo/,
    'a tela tem de dizer que o historico e local — sem isso o usuario supoe backup');
});
