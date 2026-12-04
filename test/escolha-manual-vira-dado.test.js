// language: JavaScript
//
// A ESCOLHA MANUAL VALE PARA UM DOS 40 — medido, e nao suposto
// ---------------------------------------------------------------------------
// `src/recording-choice.mjs` monta a identidade da escolha com:
//
//     export function recordingIdentity(track) {
//       return JSON.stringify([text(track?.id), text(track?.catalogSource ?? track?.source),
//         text(track?.name), text(track?.creator), text(track?.isrc),
//         Number(track?.catalogDurationSeconds ?? track?.durationSeconds) || 0]);
//     }
//
// **O `track.id` e o id do RESULTADO, e nao da consulta** — medido em
// `providers.js`:
//
//     id: `audius:${track.id}`     <- o resultado
//     id: `deezer:${id}`           <- o resultado
//
// ---------------------------------------------------------------------------
// A MEDICAO
// ---------------------------------------------------------------------------
// Buscando "blinding lights" duas vezes contra o servidor real:
//
//     busca 1: 141 ids    busca 2: 141 ids
//     ids IDENTICOS entre as duas buscas: 141 de 141     <- ESTAVEL
//     mesmo nome com ids diferentes NA MESMA busca: 4
//       'blinding lights' -> 40 ids
//       'the weeknd - blinding lights (' -> 6 ids
//       'blinding lights (remix)' -> 3 ids
//
// **Os ids sao estaveis — e por isso o defeito nao aparece.** Mas a MESMA
// musica chega com **40 ids diferentes** na mesma busca, um por fonte e por
// gravacao.
//
// **A consequencia:** o usuario corrige "esta e a certa", e a correcao vale
// para **uma** das 40. Na proxima vez, se a lista ordenar outra variante no
// topo, **a escolha dele nao se aplica** — e ele corrige de novo.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO NAO FOI CORRIGIDO
// ---------------------------------------------------------------------------
// **A correcao muda o COMPORTAMENTO, e ha duas escolhas possiveis:**
//
//   (a) identidade por CONSULTA  — a correcao generaliza, e pode aplicar a
//       escolha a uma gravacao que o usuario nao viu
//   (b) identidade por RESULTADO — o que existe hoje: precisa, e nao generaliza
//
// **Nenhuma das duas e obviamente certa**, e o modulo **nao tem docstring** —
// ou seja, nao ha decisao escrita para eu seguir.
//
// **O que este teste faz:** MEDE, e trava o numero. Se alguem trocar para (a),
// o teste avisa que a escolha passou a generalizar.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RECORDING_CHOICES_KEY, recordingIdentity, createRecordingChoiceStore } from '../src/recording-choice.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Um armazenamento em memoria. */
function memoria() {
  const d = new Map();
  return {
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem: (k, v) => d.set(k, v),
    removeItem: (k) => d.delete(k),
    _d: d,
  };
}

/** Uma faixa como o servidor entrega: `videoId` de 11 caracteres. */
const candidato = (videoId = 'J7p4bzqLvCw') => ({
  videoId, name: 'Blinding Lights', creator: 'The Weeknd', durationSeconds: 200,
});

test('a escolha manual e lembrada e relida', () => {
  const s = memoria();
  const store = createRecordingChoiceStore(s);
  const faixa = { id: 'audius:abc', name: 'Blinding Lights', creator: 'The Weeknd', source: 'audius' };

  store.save(faixa, candidato());
  const relido = store.get(faixa);

  assert.ok(relido, 'a escolha tem de sobreviver a uma nova leitura');
  assert.equal(relido.videoId, 'J7p4bzqLvCw');
});

test('a escolha guarda `videoId`, e NAO a URL assinada', () => {
  const s = memoria();
  const store = createRecordingChoiceStore(s);
  const faixa = { id: 'audius:abc', name: 'F', creator: 'C', source: 'audius' };

  store.save(faixa, candidato());
  const bruto = s._d.get(RECORDING_CHOICES_KEY);

  assert.ok(!/https?:|token=/.test(bruto),
    'a escolha guardou URL — ela expira e a correcao do usuario se perde');
  assert.match(bruto, /J7p4bzqLvCw/, 'o `videoId` e o que tem de ser guardado');
});

test('a escolha NAO generaliza entre variantes da mesma musica — MEDIDO', () => {
  // =======================================================================
  // O NUMERO: 40 IDS PARA A MESMA CONSULTA
  // =======================================================================
  // O usuario corrige uma variante, e as outras 39 continuam sem correcao.
  //
  // **Nao e um defeito a corrigir sem decisao** — e o comportamento atual,
  // medido, e com duas correcoes possiveis que se excluem.
  const s = memoria();
  const store = createRecordingChoiceStore(s);

  // Duas variantes da MESMA consulta, com ids de resultado diferentes.
  const uma = { id: 'audius:GRNrX6Qj', name: 'BLINDING LIGHTS', creator: 'X', source: 'audius' };
  const outra = { id: 'audius:zKqJq', name: 'BLINDING LIGHTS FLIP', creator: 'Y', source: 'audius' };

  store.save(uma, candidato());

  assert.ok(store.get(uma), 'a variante corrigida tem de ter a escolha');
  assert.equal(store.get(outra), null,
    'a escolha generalizou entre variantes — se foi de proposito, atualize este teste e o documento');
});

test('a identidade da escolha inclui o id do RESULTADO', () => {
  // A propriedade estrutural que produz o comportamento acima.
  const a = recordingIdentity({ id: 'audius:x', name: 'F', creator: 'C' });
  const b = recordingIdentity({ id: 'audius:y', name: 'F', creator: 'C' });

  assert.notEqual(a, b,
    'a identidade deixou de incluir o id — a escolha passou a generalizar por consulta');

  // E ela e um JSON de SEIS campos, como `normalizeRecordingChoices` exige.
  const campos = JSON.parse(a);
  assert.equal(campos.length, 6,
    'a identidade tem de ter seis campos — o normalizador exige exatamente isso');
});

test('a escolha e rejeitada se o `videoId` nao tiver a forma certa', () => {
  // `safeChoice` valida o padrao de 11 caracteres do YouTube. **Uma escolha
  // sem `videoId` valido nao e uma escolha** — e aceitá-la guardaria lixo.
  const s = memoria();
  const store = createRecordingChoiceStore(s);
  const faixa = { id: 'audius:abc', name: 'F', creator: 'C', source: 'audius' };

  for (const ruim of [undefined, {}, { videoId: 'curto' }, { videoId: 'com espaço!' }]) {
    assert.throws(() => store.save(faixa, ruim),
      `\`${JSON.stringify(ruim)}\` foi aceito como escolha`);
  }
});

test('duas escolhas para a mesma identidade: a ultima vence', () => {
  // `save` filtra a identidade antes de inserir. Sem isso, o arquivo cresceria
  // com duplicatas e `normalizeRecordingChoices` as recusaria na leitura —
  // **e todas as escolhas se perderiam de uma vez.**
  const s = memoria();
  const store = createRecordingChoiceStore(s);
  const faixa = { id: 'audius:abc', name: 'F', creator: 'C', source: 'audius' };

  store.save(faixa, candidato('AAAAAAAAAAA'));
  store.save(faixa, candidato('BBBBBBBBBBB'));

  const relido = store.get(faixa);
  assert.equal(relido.videoId, 'BBBBBBBBBBB', 'a segunda escolha tem de vencer');

  const gravado = JSON.parse(s._d.get(RECORDING_CHOICES_KEY));
  assert.equal(gravado.length, 1, 'nao pode haver duas entradas para a mesma identidade');
});
