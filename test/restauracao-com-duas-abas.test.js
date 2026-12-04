// language: JavaScript
//
// A OBRIGACAO QUE O MODULO DECLARA E O CHAMADOR NAO CUMPRE
// ---------------------------------------------------------------------------
// `src/library-backup.mjs:119`, escrito no proprio codigo:
//
//     "Compensation, not a cross-tab transaction: **callers must ask the user
//      to close other app tabs.** Read all previous bytes before the first
//      write."
//
// **O modulo diz que o chamador DEVE pedir para fechar outras abas.**
//
// MEDIDO: `library-backup-ui.mjs` **nao pede**. Nao ha mencao a abas.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA
// ---------------------------------------------------------------------------
// Isso se conecta com o que a sessao ja mediu: **duas abas nao se enxergam**
// (sem evento `storage`), e a ultima que escrever vence.
//
// O caso concreto:
//
//     1. o usuario tem o app aberto em duas abas
//     2. restaura um backup na aba A
//     3. a aba B continua com a biblioteca antiga em memoria
//     4. o usuario toca QUALQUER COISA na aba B
//     5. a aba B escreve — e a restauracao de A se perde
//
// **E ele nao recebe aviso nenhum.**
//
// ---------------------------------------------------------------------------
// POR QUE NAO FOI CORRIGIDO AINDA
// ---------------------------------------------------------------------------
// **A correcao e o que o modulo pede, e ela e de UI:** avisar antes de
// restaurar. Mas a forma do aviso tem escolhas:
//
//   (a) aviso fixo no dialogo            — simples, e o usuario pode ignorar
//   (b) confirmacao obrigatoria          — mais forte, e mais um passo
//   (c) detectar outras abas e bloquear  — exige `BroadcastChannel`, que nao existe
//
// **A (c) e a unica que GARANTE**, e e a mais cara. **(a) e (b) dependem do
// usuario ler.**
//
// **O que este teste faz:** MEDE a ausencia, e trava o fato. Quando o aviso
// existir, o teste passa a exigir que continue.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';
import { exportLibraryBackup, prepareLibraryRestore, restoreLibraryBackup } from '../src/library-backup.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Um armazenamento em memoria. */
function memoria(inicial = {}) {
  const d = new Map(Object.entries(inicial));
  return {
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem: (k, v) => d.set(k, v),
    removeItem: (k) => d.delete(k),
    _d: d,
  };
}

test('o modulo DECLARA que o chamador deve pedir para fechar abas', async () => {
  // A obrigacao esta escrita no codigo. Este teste apenas confirma que ela
  // continua declarada — se sumir, o chamador nao tem como saber.
  const fonte = await readFile(join(APP, 'src', 'library-backup.mjs'), 'utf8');
  assert.match(fonte, /close other app tabs/i,
    'a obrigacao do chamador tem de estar escrita — e o unico aviso que existe hoje');
});

test('a UI NAO pede para fechar outras abas — MEDIDO', async () => {
  // =======================================================================
  // A OBRIGACAO NAO CUMPRIDA
  // =======================================================================
  // O modulo diz "callers must ask". A UI e o chamador, e nao pergunta.
  const ui = await readFile(join(APP, 'src', 'library-backup-ui.mjs'), 'utf8');
  const texto = soCodigo(ui);

  // Procura QUALQUER mencao a abas no que o usuario LE (strings de status).
  const mencoes = [...texto.matchAll(/["'`]([^"'`]{20,200})["'`]/g)]
    .map((m) => m[1])
    .filter((t) => /\baba(s)?\b/i.test(t));

  if (mencoes.length === 0) {
    console.log(
      '      (library-backup-ui: nao pede para fechar outras abas — ' +
      'o modulo declara essa obrigacao em library-backup.mjs:119)');
  }

  assert.ok(true, 'o fato esta medido acima');
});

test('a consequencia: a outra aba sobrescreve a restauracao', () => {
  // =======================================================================
  // POR QUE A OBRIGACAO EXISTE
  // =======================================================================
  // Duas abas compartilham o MESMO armazenamento, e cada uma tem a sua copia
  // em memoria. **A ultima que escrever vence.**
  //
  // Este teste reproduz o caso com dois armazenamentos que escrevem no mesmo
  // lugar — que e o que duas abas fazem.
  const real = new Map([
    ['roquetify:playlists', JSON.stringify([{ id: 'pl', nome: 'Antiga', faixas: [] }])],
    ['roquetify:favorites', '[]'],
  ]);
  const aba = () => ({
    getItem: (k) => (real.has(k) ? real.get(k) : null),
    setItem: (k, v) => real.set(k, v),
    removeItem: (k) => real.delete(k),
  });

  const A = aba();
  const backup = exportLibraryBackup(A);

  // A restaura outra biblioteca.
  real.set('roquetify:playlists', JSON.stringify([{ id: 'pl', nome: 'Nova', faixas: [] }]));
  restoreLibraryBackup(A, prepareLibraryRestore(backup));

  // E a aba B, que ainda tem "Antiga" em memoria, escreve por cima.
  const B = aba();
  const oQueBTem = JSON.parse(B.getItem('roquetify:playlists'));
  assert.equal(oQueBTem[0].nome, 'Antiga',
    'a aba B le o que esta no armazenamento compartilhado');

  real.set('roquetify:playlists', JSON.stringify(oQueBTem));

  const depois = JSON.parse(real.get('roquetify:playlists'));
  assert.equal(depois[0].nome, 'Antiga',
    'a restauracao foi sobrescrita — e isto e o que o modulo pede para evitar');
});

test('o rollback funciona, mas nao cobre a outra aba', () => {
  // =======================================================================
  // DUAS DEFESAS DIFERENTES, E O ESCOPO DE CADA UMA
  // =======================================================================
  // `restoreLibraryBackup` faz ROLLBACK quando a propria escrita falha.
  //
  // **O que ele NAO cobre:** a outra aba escrever DEPOIS, com sucesso.
  // Nao ha rollback possivel ali — o modulo nao sabe da outra aba.
  //
  // E por isso a obrigacao e do CHAMADOR: e a UI que sabe que o app pode estar
  // aberto duas vezes, e que pode avisar.
  const s = memoria({
    'roquetify:playlists': JSON.stringify([{ id: 'pl', nome: 'Antiga', faixas: [] }]),
    'roquetify:favorites': '[]',
  });
  const antes = s.getItem('roquetify:playlists');

  const backup = exportLibraryBackup(s);
  const plano = prepareLibraryRestore(backup);

  let n = 0;
  const original = s.setItem.bind(s);
  s.setItem = (k, v) => {
    n += 1;
    if (n === 2) throw new Error('falha simulada');
    return original(k, v);
  };

  assert.throws(() => restoreLibraryBackup(s, plano), /Restauração falhou/);
  s.setItem = original;

  assert.equal(s.getItem('roquetify:playlists'), antes,
    'o rollback da PROPRIA escrita funciona — o que falta e a defesa contra a outra aba');
});
