import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseYouTubeMatch, rankYouTubeMatches } from '../src/providers.js';
import { compararVersoes, tipoDeVariante } from '../src/marcadores-de-versao.mjs';

test('a resolucao nao aceita uma unica faixa sem identidade ou de outra versao', () => {
  const request = { title: 'Blinding Lights', artist: 'The Weeknd' };
  for (const item of [
    { name: 'Baby Shark', creator: 'Pinkfong' },
    { name: 'Blinding Lights (Karaoke)', creator: 'Sing King' },
    { name: '', creator: '' }
  ]) {
    assert.equal(chooseYouTubeMatch([item], request), null, item.name);
    assert.deepEqual(rankYouTubeMatches([item], request), [], item.name);
  }
});

test('o gate preserva identidades, titulos curtos e aliases de versao pedidos', () => {
  const cases = [
    { title: 'A', artist: 'K', name: 'K - A', creator: 'K' },
    { title: 'One', artist: 'U2', name: 'U2 - One (Official Audio)', creator: 'U2' },
    { title: 'Song (Live)', artist: 'Artist', name: 'Song (Ao Vivo)', creator: 'Artist - Topic' },
    { title: 'Song (Original Version)', artist: 'Artist', name: 'Song', creator: 'Artist' },
    { title: 'Song (Acoustic)', artist: 'Artist', name: 'Song (Acustico)', creator: 'Artist' }
  ];
  for (const { title, artist, ...metadata } of cases) {
    const item = { ...metadata, videoId: 'abcdefghijk', durationSeconds: 190.25, isrc: 'USAAA2200001', startTime: 3 };
    assert.equal(chooseYouTubeMatch([item], { title, artist }), item, title);
    assert.equal(rankYouTubeMatches([item], { title, artist })[0].item, item);
  }
});

test('original e album version nao viram gravacoes alteradas, alternate continua alterada', () => {
  for (const label of ['Original Version', 'Album Version', 'Single Version', 'Deluxe Version']) {
    assert.equal(tipoDeVariante(`Song (${label})`), 'original', label);
    assert.equal(compararVersoes('Song', `Song (${label})`).compativel, true, label);
  }
  assert.equal(tipoDeVariante('Song (Alternate Version)'), 'altered');
});

test('a versao exige o conjunto pedido inteiro, sem trocar por estudio ou adicionar live', () => {
  for (const [requested, candidate] of [
    ['Song (Live)', 'Song'],
    ['Song (Acoustic)', 'Song (Acoustic Live)'],
    ['Song (Acoustic Live)', 'Song (Acoustic)']
  ]) assert.equal(compararVersoes(requested, candidate).compativel, false, `${requested} -> ${candidate}`);
  assert.equal(compararVersoes('Song (Acoustic Live)', 'Song (Live Acoustic)').compativel, true);
});

test('o resolvedor exige evidencia textual do artista completo em um unico campo', () => {
  const request = { title: 'Song', artist: 'Artist A' };
  for (const candidate of [
    { name: 'Song', creator: 'Artist B' },
    { name: 'Song', creator: '' },
    { name: 'Song Artist B', creator: 'A' },
    { name: 'Artist AB - Song', creator: 'Artist ABand' }
  ]) {
    assert.equal(chooseYouTubeMatch([candidate], request), null, JSON.stringify(candidate));
    assert.deepEqual(rankYouTubeMatches([candidate], request), []);
  }
  const thirdParty = { name: 'Artist A - Song', creator: 'Third Party' };
  assert.equal(chooseYouTubeMatch([thirdParty], request), thirdParty);
  assert.equal(chooseYouTubeMatch([{ name: 'Song', creator: 'Artist A' }], { title: 'Song' }), null);
});

test('separadores e, and e & nao inventam nem apagam integrantes do credito', () => {
  const item = { name: 'Song', creator: 'Artist A & Artist B - Topic' };
  for (const artist of ['Artist A e Artist B', 'Artist A and Artist B', 'Artist A & Artist B']) {
    assert.equal(chooseYouTubeMatch([item], { title: 'Song', artist }), item);
  }
  assert.equal(chooseYouTubeMatch([item], { title: 'Song', artist: 'Artist A e Artist C' }), null);
});
