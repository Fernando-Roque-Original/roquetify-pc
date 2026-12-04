import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rankYouTubeMatches, chooseYouTubeMatch } from '../src/providers.js';
import { createRecordingCandidates, recordingIdentityMatches } from '../src/recording-candidates.mjs';

const catalog = { videoId: 'Sz9wCiTHauw', name: 'SOLTO', creator: 'Djonga, Hot & Coyote Beatz',
  artistNames: ['Djonga', 'Hot', 'Coyote Beatz'], durationSeconds: 220 };

test('reordering complete structured performer names does not discard the same catalog recording', () => {
  const query = { title: 'SOLTO', artist: 'Coyote Beatz, Djonga, Hot' };
  assert.equal(chooseYouTubeMatch([catalog], query), catalog);
  assert.equal(rankYouTubeMatches([catalog], query)[0]?.item, catalog);
});

test('all six source-credit permutations select the same recording without mutating performer boundaries', () => {
  const item = Object.freeze({ ...catalog, artistNames: Object.freeze([...catalog.artistNames]) });
  const orders = ['Djonga, Hot, Coyote Beatz', 'Djonga, Coyote Beatz, Hot', 'Hot, Djonga, Coyote Beatz',
    'Hot, Coyote Beatz, Djonga', 'Coyote Beatz, Djonga, Hot', 'Coyote Beatz, Hot, Djonga'];
  assert.equal(new Set(orders).size, 6);
  for (const artist of orders) assert.equal(chooseYouTubeMatch([item], { title: 'SOLTO', artist }), item, artist);
  assert.deepEqual(item.artistNames, ['Djonga', 'Hot', 'Coyote Beatz']);
});

test('the channel bonus cannot change the selected recording solely because the requested collaboration was reordered', () => {
  const reordered = { ...catalog, videoId: 'another0001', creator: 'Coyote Beatz & Hot & Djonga',
    artistNames: ['Coyote Beatz', 'Hot', 'Djonga'] };
  for (const artist of ['Djonga, Hot, Coyote Beatz', 'Coyote Beatz, Hot, Djonga']) {
    assert.equal(chooseYouTubeMatch([catalog, reordered], { title: 'SOLTO', artist }), catalog, artist);
  }
});

test('structured names cannot authorize missing letters, unknown credits or a bag of unrelated artist words', () => {
  for (const artist of ['Hot, DjongaX, Coyote Beatz', 'Hot, Djonga, Coyote Beat', 'Hot, Djonga, Unknown Singer',
    'Hot, Djonga, Coyote Beatz, Unknown Singer', 'Coyote, Djonga Beatz, Hot']) {
    assert.equal(chooseYouTubeMatch([catalog], { title: 'SOLTO', artist }), null, artist);
  }
  const duo = { name: 'Track', creator: 'Lil Nas X & Jack Harlow', artistNames: ['Lil Nas X', 'Jack Harlow'] };
  assert.equal(chooseYouTubeMatch([duo], { title: 'Track', artist: 'Lil Jack, Nas X Harlow' }), null);
});

test('a comma-delimited artist named E or And cannot disappear as a translated conjunction', () => {
  for (const artist of ['Coyote Beatz, E, Djonga, Hot', 'Coyote Beatz, And, Djonga, Hot',
    'Djonga, E, Hot, Coyote Beatz', 'Djonga, And, Hot, Coyote Beatz']) {
    assert.equal(chooseYouTubeMatch([catalog], { title: 'SOLTO', artist }), null, artist);
  }
  const item = { name: 'Track', creator: 'DJ & Hot', artistNames: ['DJ', 'Hot'] };
  assert.equal(chooseYouTubeMatch([item], { title: 'Track', artist: 'Hot, DJ E' }), null);
  assert.equal(chooseYouTubeMatch([item], { title: 'Track', artist: 'DJ E, Hot' }), null);
});

test('conjunction words inside a structured performer name remain literal identities', () => {
  for (const name of ['E', 'And', 'DJ E', 'Nick Cave and the Bad Seeds']) {
    const item = { name: 'Track', creator: name + ' & Hot', artistNames: [name, 'Hot'] };
    assert.equal(chooseYouTubeMatch([item], { title: 'Track', artist: 'Hot, ' + name }), item, name);
  }
});

test('unavailable, inconsistent or malformed structured credit arrays never activate reordered matching', () => {
  const query = { title: 'SOLTO', artist: 'Coyote Beatz, Djonga, Hot' };
  for (const artistNames of [undefined, null, 'Djonga, Hot, Coyote Beatz', [], ['Djonga'],
    ['Djonga', 'Hot', 'Wrong Artist'], ['Djonga', 'Djonga'], ['Djonga', 'Hot', 'Coyote Beatz', null],
    ['Djonga', 'Hot', 'Coyote Beatz', ''], ['Djonga', 'Hot', {}]]) {
    assert.equal(chooseYouTubeMatch([{ ...catalog, artistNames }], query), null, JSON.stringify(artistNames));
  }
});

test('band punctuation stays inside a whole structured performer name rather than becoming interchangeable people', () => {
  const item = { name: 'Track', creator: 'Earth, Wind & Fire & Chicago', artistNames: ['Earth, Wind & Fire', 'Chicago'] };
  assert.equal(chooseYouTubeMatch([item], { title: 'Track', artist: 'Chicago, Earth, Wind & Fire' }), item);
  assert.equal(chooseYouTubeMatch([item], { title: 'Track', artist: 'Chicago, Wind, Earth & Fire' }), null);
});

test('reordered credits cannot waive title or edition identity', () => {
  const artist = 'Coyote Beatz, Djonga, Hot';
  for (const name of ['Another Track', 'SOLTO (Cover)', 'SOLTO (Ao Vivo)', 'SOLTO (Instrumental)', 'SOLTO (Remix)']) {
    assert.equal(chooseYouTubeMatch([{ ...catalog, name }], { title: 'SOLTO', artist }), null, name);
  }
  assert.equal(chooseYouTubeMatch([catalog], { title: 'SOLTO (Live)', artist }), null);
});

test('structured evidence must be consistent in the credited field, not assembled from a title and partial uploader', () => {
  const item = { name: 'Track Beta', creator: 'Alpha', artistNames: ['Alpha', 'Beta'] };
  assert.equal(chooseYouTubeMatch([item], { title: 'Track', artist: 'Beta, Alpha' }), null);
});

test('reordered matching refuses extra uploader qualifiers or performers missing from the structured credit list', () => {
  const query = { title: 'SOLTO', artist: 'Coyote Beatz, Djonga, Hot' };
  for (const creator of ['Djonga Tribute Band, Hot & Coyote Beatz', 'This Is Djonga, Hot & Coyote Beatz',
    'Djonga, Hot, Coyote Beatz & Unknown Singer']) {
    assert.equal(chooseYouTubeMatch([{ ...catalog, creator }], query), null, creator);
  }
});

test('fresh same-video corroboration and manual selection use the reordered names without reducing the requested credit', async () => {
  const query = { title: 'SOLTO', artist: 'Coyote Beatz, Djonga, Hot', durationSeconds: 220 };
  const fresh = { videoId: catalog.videoId, name: 'SOLTO', creator: 'Djonga - Topic', durationSeconds: 219 };
  assert.equal(recordingIdentityMatches(fresh, query, catalog), true);
  assert.equal(recordingIdentityMatches({ ...fresh, creator: 'Djonga Tribute Band' }, query, catalog), false);
  assert.equal(recordingIdentityMatches({ ...fresh, durationSeconds: 30 }, query, catalog), false);
  const service = createRecordingCandidates({
    search: async () => [{ videoId: catalog.videoId, title: catalog.name, artist: catalog.creator,
      artistNames: catalog.artistNames, duration: 220 }],
    resolveAudio: async () => ({ title: fresh.name, author: fresh.creator, duration: 219, url: 'https://signed.invalid/private' })
  });
  assert.equal((await service.list(query))[0].videoId, catalog.videoId);
  const selected = await service.resolve({ ...query, videoId: catalog.videoId });
  assert.equal(selected.creator, query.artist);
  assert.equal(selected.sourceCreator, 'Djonga - Topic');
  assert.equal(selected.videoId, catalog.videoId);
  assert.equal(JSON.stringify(selected).includes('signed.invalid'), false);
});

test('feat text without complete structured credits remains unresolved instead of inventing collaborators', () => {
  const item = { name: 'A Música Mais Triste do Ano (feat. Mazili & Moral)', creator: 'Luiz Lins', artistNames: ['Luiz Lins'] };
  assert.equal(chooseYouTubeMatch([item], { title: 'A Música Mais Triste do Ano', artist: 'Luiz Lins, Mazili, Moral' }), null);
});

test('captured public credit corpus preserves top-1 metadata identity and refuses synthetic cover, remix and wrong-artist candidates', async t => {
  const corpus = JSON.parse(await readFile(new URL('./fixtures/creditos-publicos-20261018.json', import.meta.url), 'utf8'));
  assert.ok(corpus.samples.length > 0, 'an empty corpus is not evidence');
  assert.equal(new Set(corpus.samples.map(item => item.videoId)).size, corpus.samples.length);
  const rows = [];
  for (const item of corpus.samples) {
    assert.ok(/^[A-Za-z0-9_-]{11}$/.test(item.videoId));
    assert.ok(item.artistNames.length >= 2);
    const noise = [
      { ...item, videoId: 'cover000001', name: item.name + ' (Cover)' },
      { ...item, videoId: 'remix000001', name: item.name + ' (Remix)' },
      { ...item, videoId: 'wrong000001', creator: 'Unrelated Singer', artistNames: ['Unrelated Singer'] }
    ];
    for (const names of [item.artistNames, [...item.artistNames].reverse()]) {
      const artist = names.join(', ');
      const selected = chooseYouTubeMatch([...noise, item], { title: item.name, artist });
      rows.push({ reference: item.videoId, compatible: true, selected: selected?.videoId ?? null, correct: selected?.videoId === item.videoId });
    }
    for (const candidate of noise) {
      const selected = chooseYouTubeMatch([candidate], { title: item.name, artist: [...item.artistNames].reverse().join(', ') });
      rows.push({ reference: item.videoId, compatible: false, selected: selected?.videoId ?? null, correct: !selected });
    }
  }
  const summary = { mode: 'captured-public-metadata-with-synthetic-negatives', acousticIdentityVerified: false,
    references: corpus.samples.length, queries: rows.length,
    positiveTop1Correct: rows.filter(row => row.compatible && row.correct).length,
    positiveQueries: rows.filter(row => row.compatible).length,
    negativesRefused: rows.filter(row => !row.compatible && row.correct).length,
    negativeQueries: rows.filter(row => !row.compatible).length,
    falseAccepts: rows.filter(row => !row.compatible && row.selected).length };
  t.diagnostic(JSON.stringify(summary));
  assert.ok(rows.every(row => row.correct), JSON.stringify(rows.filter(row => !row.correct)));
});
