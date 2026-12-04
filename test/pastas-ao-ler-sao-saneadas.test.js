/**
 * language: JavaScript (ESM) — o saneador da persistencia das pastas
 * file: test/pastas-ao-ler-sao-saneadas.test.js
 *
 * ***A regra do app, escrita no `playlists.mjs`:***
 *
 * > «Um campo que existe no armazenamento e nao e listado na reconstrucao e um
 * > campo que nao existe.»
 *
 * *E o contrario tambem vale:* *uma reconstrucao **descuidada** aceita lixo, e
 * o lixo entra no modelo.*
 *
 * *Estes testes existem porque o `sanearPastas` e' a unica porta entre o
 * `localStorage` e o modelo.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { sanearPastas, PASTAS_KEY, PASTAS_VAZIAS } from '../src/folders.mjs';

test('a chave e a que o modelo usa', () => {
  assert.equal(PASTAS_KEY, 'roquetify:pastas');
  assert.deepEqual(PASTAS_VAZIAS, { pastas: [], ordem: [] });
});

test('***lixo no lugar de um estado nao rebenta — devolve vazio***', () => {
  for (const lixo of [null, undefined, 42, 'texto', [], true]) {
    const s = sanearPastas(lixo);
    assert.ok(Array.isArray(s.pastas), `pastas com ${String(lixo)}`);
    assert.ok(Array.isArray(s.ordem), `ordem com ${String(lixo)}`);
  }
});

test('***pastas sem id, com id repetido, ou que nao sao objecto — saem***', () => {
  const s = sanearPastas({
    pastas: [
      { id: 'pa-1', nome: 'Boa', playlists_internas: ['pl-a'] },
      { nome: 'sem id', playlists_internas: [] },
      { id: 'pa-1', nome: 'repetida', playlists_internas: [] },
      null,
      'texto',
      { id: '   ', nome: 'id em branco' },
    ],
    ordem: [],
  });
  assert.deepEqual(s.pastas.map((p) => p.nome), ['Boa']);
});

test('***nome que nao e texto vira "Nova pasta"***', () => {
  const s = sanearPastas({
    pastas: [
      { id: 'pa-1', nome: 42 },
      { id: 'pa-2', nome: '   ' },
    ],
  });
  assert.deepEqual(s.pastas.map((p) => p.nome), ['Nova pasta', 'Nova pasta']);
});

test('***playlists_internas: SEM ids repetidos — *a regra do operador****', () => {
  const s = sanearPastas({
    pastas: [{ id: 'pa-1', nome: 'X', playlists_internas: ['pl-a', 'pl-a', 'pl-b', 42, '', null] }],
  });
  assert.deepEqual(s.pastas[0].playlists_internas, ['pl-a', 'pl-b']);
});

test('***playlists_internas que nao e array vira array vazio***', () => {
  const s = sanearPastas({
    pastas: [
      { id: 'pa-1', nome: 'X', playlists_internas: 'pl-a' },
      { id: 'pa-2', nome: 'Y' },
    ],
  });
  assert.deepEqual(s.pastas.map((p) => p.playlists_internas), [[], []]);
});

test('***a ordem: tipo desconhecido vira playlist, id vazio sai***', () => {
  const s = sanearPastas({
    pastas: [],
    ordem: [
      { tipo: 'playlist', id: 'pl-a' },
      { tipo: 'pasta', id: 'pa-1' },
      { tipo: 'inventado', id: 'pl-b' },
      { id: '' },
      { id: '  ' },
      null,
      { tipo: 'playlist' },
    ],
  });
  assert.deepEqual(s.ordem, [
    { tipo: 'playlist', id: 'pl-a' },
    { tipo: 'pasta', id: 'pa-1' },
    { tipo: 'playlist', id: 'pl-b' },
  ]);
});

test('***o saneador NAO inventa pastas nem ordem — *so ve^ o que la esta****', () => {
  const s = sanearPastas({ pastas: [{ id: 'pa-1', nome: 'A', playlists_internas: [] }] });
  assert.deepEqual(s.ordem, []);
  assert.equal(s.pastas.length, 1);
});

test('***um estado ja limpo passa tal e qual***', () => {
  const limpo = {
    pastas: [{ id: 'pa-1', nome: 'Djonga', playlists_internas: ['pl-a', 'pl-b'] }],
    ordem: [
      { tipo: 'pasta', id: 'pa-1' },
      { tipo: 'playlist', id: 'pl-c' },
    ],
  };
  assert.deepEqual(sanearPastas(limpo), limpo);
});
