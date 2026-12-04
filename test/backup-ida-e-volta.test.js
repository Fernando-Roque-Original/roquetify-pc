// language: JavaScript
//
// A IDA E VOLTA DO BACKUP — exportar, restaurar, e conferir campo por campo
// ---------------------------------------------------------------------------
// O `Plano de entrega` poe na secao P1:
//
//     "Migrar metadados e midia em staging com manifesto/contagens/identidade/
//      bytes; conferir offline antes de confirmar. Manter origem antiga e
//      rollback."
//
// **Antes de migrar qualquer coisa, o backup tem de ir e VOLTAR.** Um backup
// que exporta e nao restaura e um arquivo, nao um backup.
//
// ---------------------------------------------------------------------------
// O ERRO DA MINHA PRIMEIRA SONDA
// ---------------------------------------------------------------------------
// Ela usou a chave `roquetify:tema` e a forma `{ tema: "claro" }`.
//
// **A chave real e `roquetify:appearance:v1`** (`theme-bootstrap.js:4`), e a
// forma e `{ theme, accent, density }`.
//
// **O "campo que sumiu" era eu procurando no lugar errado.** Mas a sonda valeu:
// ela forcou a verificacao da ida e volta inteira, campo por campo.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. os QUATRO campos vao e voltam;
// 2. os nomes em portugues/ingles sao traduzidos nos dois sentidos;
// 3. o resumo do plano bate com o conteudo — senao a restauracao RECUSA;
// 4. a restauracao e atomica: uma falha no meio faz ROLLBACK.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { exportLibraryBackup, prepareLibraryRestore, restoreLibraryBackup } from '../src/library-backup.mjs';

/** Um armazenamento em memoria, com o que o app grava. */
function memoria(inicial = {}) {
  const d = new Map(Object.entries(inicial));
  return {
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem: (k, v) => d.set(k, v),
    removeItem: (k) => d.delete(k),
    _d: d,
  };
}

/** A chave REAL da aparencia, medida em `theme-bootstrap.js:4`. */
const CHAVE_APARENCIA = 'roquetify:appearance:v1';

/** Semeia um armazenamento com os quatro tipos de dado. */
function comTudo() {
  return memoria({
    'roquetify:playlists': JSON.stringify([{
      id: 'pl-1', nome: 'Rock', criadaEm: '2026-10-20T00:00:00.000Z',
      faixas: [{ id: 't1', name: 'Musica', creator: 'Artista', source: 'audius' }],
    }]),
    'roquetify:favorites': JSON.stringify([
      { id: 'f1', name: 'Curtida', creator: 'X', source: 'deezer' },
    ]),
    [CHAVE_APARENCIA]: JSON.stringify({ theme: 'black', accent: 'verde', density: 'compact' }),
    'roquetify:recording-choices-v1': JSON.stringify([{
      identity: JSON.stringify(['audius:a', 'audius', 'M', 'A', '', 200]),
      choice: { videoId: 'J7p4bzqLvCw', name: 'M', creator: 'A', durationSeconds: 200 },
    }]),
  });
}

test('os quatro campos vao e VOLTAM — a ida e volta completa', () => {
  const texto = exportLibraryBackup(comTudo());
  const destino = memoria();
  const resultado = restoreLibraryBackup(destino, prepareLibraryRestore(texto));

  assert.equal(resultado.ok, true, 'a restauracao tem de completar');

  // Cada campo, na chave que o APP usa — e nao na que o backup usa.
  for (const chave of ['roquetify:playlists', 'roquetify:favorites',
    CHAVE_APARENCIA, 'roquetify:recording-choices-v1']) {
    assert.ok(destino.getItem(chave), `\`${chave}\` nao voltou`);
  }
});

test('os nomes sao traduzidos nos DOIS sentidos', () => {
  // =======================================================================
  // O BACKUP FALA INGLES, O APP FALA PORTUGUES
  // =======================================================================
  // `exportLibraryBackup` grava `name`/`createdAt`/`tracks`.
  // `restoreLibraryBackup` traduz de volta para `nome`/`criadaEm`/`faixas`.
  //
  // **Se um dos lados esquecer, o campo some em silencio** — e o backup
  // "funciona", com a playlist sem nome.
  const texto = exportLibraryBackup(comTudo());
  const json = JSON.parse(texto);

  assert.equal(json.playlists[0].name, 'Rock', 'o backup tem de gravar `name`');
  assert.equal(json.playlists[0].createdAt, '2026-10-20T00:00:00.000Z',
    'o backup tem de gravar `createdAt`');

  const destino = memoria();
  restoreLibraryBackup(destino, prepareLibraryRestore(texto));
  const pl = JSON.parse(destino.getItem('roquetify:playlists'))[0];

  assert.equal(pl.nome, 'Rock', 'a restauracao tem de traduzir `name` -> `nome`');
  assert.equal(pl.criadaEm, '2026-10-20T00:00:00.000Z',
    'a restauracao tem de traduzir `createdAt` -> `criadaEm`');
  assert.ok(Array.isArray(pl.faixas), 'a restauracao tem de traduzir `tracks` -> `faixas`');
  assert.ok(!('name' in pl), 'o campo em ingles nao pode ficar no armazenamento do app');
});

test('a aparencia volta NA FORMA que o app espera', () => {
  // A forma e `{ theme, accent, density }` — e nao `{ tema }`.
  // Medido em `theme-bootstrap.js` (`normalizeThemePreferences`).
  const texto = exportLibraryBackup(comTudo());
  const destino = memoria();
  restoreLibraryBackup(destino, prepareLibraryRestore(texto));

  const aparencia = JSON.parse(destino.getItem(CHAVE_APARENCIA));
  assert.ok(['dark', 'black', 'midnight', 'soft'].includes(aparencia.theme),
    `\`theme: "${aparencia.theme}"\` nao e um dos quatro valores que o app aceita`);
  assert.ok(aparencia.accent, 'o `accent` tem de voltar');
  assert.ok(['compact', 'comfortable'].includes(aparencia.density),
    `\`density: "${aparencia.density}"\` fora do que o app aceita`);
});

test('o resumo tem de bater — senao a restauracao RECUSA', () => {
  // A guarda da L110: `summary` do plano tem de corresponder ao conteudo.
  // **Sem ela, um plano adulterado gravaria o que quisesse.**
  const texto = exportLibraryBackup(comTudo());
  const plano = prepareLibraryRestore(texto);

  // =======================================================================
  // O CONTRATO: SUCESSO DEVOLVE OBJETO, FALHA LANCA
  // =======================================================================
  // MEDIDO: `restoreLibraryBackup` devolve `{ ok: true }` quando completa, e
  // **LANCA** quando falha — com `rollbackComplete` no erro.
  //
  // A minha primeira versao supunha `{ ok: false }` nos dois casos. **O
  // contrato e outro, e a suposicao reprovava o codigo certo.**
  const adulterado = { ...plano, summary: { ...plano.summary, playlists: 99 } };
  // A causa fica no `catch`, e o erro que SOBE e o da restauracao — com o
  // estado do rollback. **O que o usuario precisa saber e se os dados dele
  // estao a salvo, e nao qual validacao falhou.**
  let erro = null;
  try {
    restoreLibraryBackup(memoria(), adulterado);
  } catch (e) {
    erro = e;
  }

  assert.ok(erro, 'um resumo que nao bate tem de ser RECUSADO');
  assert.equal(erro.rollbackComplete, true,
    'a recusa tem de deixar o armazenamento intacto');
});

test('a restauracao e ATOMICA — a falha no meio faz rollback', () => {
  // A L119 diz: *"Compensation, not a cross-tab transaction"*.
  //
  // **O que se verifica:** se uma escrita falhar depois de outras terem
  // passado, o armazenamento volta ao que era. Senao o usuario ficaria com
  // metade da biblioteca restaurada e metade antiga.
  const destino = comTudo();
  const antes = destino.getItem('roquetify:playlists');

  const texto = exportLibraryBackup(comTudo());
  const plano = prepareLibraryRestore(texto);

  // Faz a segunda escrita falhar.
  let n = 0;
  const original = destino.setItem.bind(destino);
  destino.setItem = (k, v) => {
    n += 1;
    if (n === 2) throw new Error('disco cheio');
    return original(k, v);
  };

  // A falha LANCA, e o erro diz se o rollback foi completo.
  let erro = null;
  try {
    restoreLibraryBackup(destino, plano);
  } catch (e) {
    erro = e;
  }

  assert.ok(erro, 'a falha tem de ser reportada');
  assert.equal(erro.rollbackComplete, true,
    'o erro tem de declarar que o rollback foi completo — o usuario precisa saber');

  // E o que ja tinha sido escrito tem de ter voltado.
  destino.setItem = original;
  assert.equal(destino.getItem('roquetify:playlists'), antes,
    'a primeira escrita nao foi desfeita — a biblioteca ficou pela metade');
});

test('o backup de um armazenamento VAZIO nao quebra', () => {
  // O caso do usuario novo. Um backup de nada tem de ser um backup valido —
  // e nao um erro.
  const texto = exportLibraryBackup(memoria());
  const destino = memoria();
  const resultado = restoreLibraryBackup(destino, prepareLibraryRestore(texto));

  assert.equal(resultado.ok, true, 'restaurar um backup vazio tem de funcionar');
  assert.equal(JSON.parse(destino.getItem('roquetify:playlists')).length, 0);
});
