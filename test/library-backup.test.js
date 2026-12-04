import test from 'node:test';
import assert from 'node:assert/strict';

const api = await import('../src/library-backup.mjs').catch((error) => {
  if (error.code === 'ERR_MODULE_NOT_FOUND' && error.message.includes('library-backup.mjs')) return {};
  throw error;
});
const KEYS = { playlists: 'roquetify:playlists', favorites: 'roquetify:favorites', appearance: 'roquetify:appearance:v1' };
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  const writes = [];
  return { values, writes, getItem: (key) => values.get(key) ?? null,
    setItem(key, value) { writes.push(key); values.set(key, String(value)); },
    removeItem(key) { writes.push(key); values.delete(key); },
    clear() { assert.fail('Backup nunca deve limpar o storage'); }
  };
}
const track = { id: 'youtube:abcdefghijk', name: 'Faixa (Live)', creator: 'Banda', videoId: 'abcdefghijk', isrc: 'BRABC2412345', durationSeconds: 210, source: 'youtube-music' };

test('backup roundtrip preserves manual recording choices but excludes URL/unknown fields', () => {
  const key = 'roquetify:recording-choices-v1';
  const identity = JSON.stringify(['spotify:fixture', 'spotify', 'Faixa', 'Banda', '', 210]);
  const source = storage({ [key]: JSON.stringify([{ identity, choice: { videoId: 'abcdefghijk', name: 'Faixa', creator: 'Banda', durationSeconds: 211, url: 'https://secret.invalid/?token=SECRET' } }]) });
  const text = api.exportLibraryBackup(source);
  assert.equal(JSON.parse(text).recordingChoices?.[0]?.choice.videoId, 'abcdefghijk', 'backup drops manual choices');
  assert.doesNotMatch(text, /SECRET|secret.invalid/);
  const destination = storage();
  api.restoreLibraryBackup(destination, api.prepareLibraryRestore(text));
  assert.equal(JSON.parse(destination.getItem(key))[0].identity, identity);
  const legacy = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [] }));
  api.restoreLibraryBackup(destination, legacy);
  assert.equal(JSON.parse(destination.getItem(key)).length, 1, 'legacy backup must not erase choices');
});

test('exporta somente biblioteca portável com identidade, ordem e sem credenciais/streams', () => {
  const source = storage({
    [KEYS.playlists]: JSON.stringify([{ id: 'pl-1', nome: 'Minha seleção', criadaEm: '2026-10-17T00:00:00.000Z', faixas: [{ ...track, apiKey: 'SECRET', streamUrl: 'https://cdn.test/audio?sig=SECRET' }, { ...track, name: 'Repetida (Live)' }] }]),
    [KEYS.favorites]: JSON.stringify([{ ...track, id: 'removed', unavailable: true, position: 2 }]),
    'roquetify:tokens': 'SECRET',
    'other-app': 'PRIVATE'
  });
  const text = api.exportLibraryBackup(source);
  const data = JSON.parse(text);
  assert.equal(data.format, 'roquetify-library');
  assert.equal(data.version, 1);
  assert.equal(data.playlists[0].name, 'Minha seleção');
  assert.equal(data.playlists[0].createdAt, '2026-10-17T00:00:00.000Z');
  assert.deepEqual(data.playlists[0].tracks.map((item) => item.name), ['Faixa (Live)', 'Repetida (Live)']);
  assert.equal(data.playlists[0].tracks[0].videoId, track.videoId);
  assert.equal(data.playlists[0].tracks[0].isrc, track.isrc);
  assert.equal(data.favorites[0].unavailable, true);
  assert.equal(data.favorites[0].position, 2);
  assert.doesNotMatch(text, /SECRET|PRIVATE|apiKey|streamUrl|playbackType|other-app/);
  assert.deepEqual(source.writes, []);
});

test('prévia conta ocorrências sem gravar e preserva origem normalizada e tema seguro', () => {
  const source = storage({
    [KEYS.playlists]: JSON.stringify([{ id: 'pl-1', nome: 'Coleção', criadaEm: null, faixas: [track, track], origin: { url: 'https://www.deezer.com/playlist/123?tracking=SECRET' } }]),
    [KEYS.favorites]: JSON.stringify([track]),
    [KEYS.appearance]: JSON.stringify({ theme: 'black', accent: '#77aaff', density: 'compact', apiKey: 'SECRET' })
  });
  const plan = api.prepareLibraryRestore(api.exportLibraryBackup(source));
  assert.deepEqual(plan.summary, { playlists: 1, favorites: 1, tracks: 3 });
  assert.deepEqual(plan.data.appearance, { theme: 'black', accent: '#77AAFF', density: 'compact' });
  assert.equal(plan.data.playlists[0].origin.url, 'https://www.deezer.com/playlist/123');
  assert.deepEqual(source.writes, []);
  assert.doesNotMatch(JSON.stringify(plan), /SECRET|apiKey/);
  assert.equal(plan.data.playlists[0].tracks.length, 2);
});

test('prévia recusa formatos futuros e containers/identidades de playlist corrompidos', () => {
  const valid = { format: 'roquetify-library', version: 1, playlists: [], favorites: [] };
  const playlist = { id: 'pl-1', name: 'Lista', createdAt: null, tracks: [] };
  for (const payload of [
    null, [], { ...valid, version: 2 }, { ...valid, format: 'other' },
    { ...valid, playlists: {} }, { ...valid, favorites: null },
    { ...valid, playlists: [null] }, { ...valid, playlists: [{ ...playlist, tracks: {} }] },
    { ...valid, playlists: [{ ...playlist, id: 'local-curtidas' }] },
    { ...valid, playlists: [playlist, playlist] },
    { ...valid, playlists: [{ ...playlist, name: '' }] },
    { ...valid, playlists: [{ ...playlist, createdAt: 'not-a-date' }] },
    { ...valid, appearance: [] }
  ]) assert.throws(() => api.prepareLibraryRestore(JSON.stringify(payload)), /backup|formato|versão|playlist|curtidas|aparência|data/i, JSON.stringify(payload));
});

test('exportação recusa storage corrompido sem esconder perdas como listas vazias', () => {
  for (const initial of [
    { [KEYS.playlists]: 'not-json' }, { [KEYS.playlists]: '{}' },
    { [KEYS.favorites]: 'null' }, { [KEYS.appearance]: 'null' },
    { [KEYS.playlists]: JSON.stringify([{ id: 'local-curtidas', nome: 'Curtidas', faixas: [] }]) },
    { [KEYS.playlists]: JSON.stringify([{ id: 'same', nome: 'A', faixas: [] }, { id: 'same', nome: 'B', faixas: [] }]) },
    { [KEYS.favorites]: JSON.stringify([null]) }
  ]) {
    const source = storage(initial);
    assert.throws(() => api.exportLibraryBackup(source), undefined, JSON.stringify(initial));
    assert.deepEqual(source.writes, []);
  }
  assert.deepEqual(JSON.parse(api.exportLibraryBackup(storage())).playlists, []);
});

test('restaura só biblioteca permitida e converte nomes/datas mantendo preferências quando ausentes', () => {
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1,
    playlists: [{ id: 'pl-1', name: 'Minha', createdAt: '2026-10-17T00:00:00Z', tracks: [track, { ...track, id: 'removed', unavailable: true }] }], favorites: [track] }));
  const destination = storage({ [KEYS.playlists]: 'old', [KEYS.appearance]: 'KEEP-THEME', 'provider:apiKey': 'SECRET', 'offline:bytes': 'KEEP-BYTES' });
  assert.deepEqual(api.restoreLibraryBackup(destination, plan), { ok: true });
  const restored = JSON.parse(destination.getItem(KEYS.playlists));
  assert.equal(restored[0].nome, 'Minha');
  assert.equal(restored[0].criadaEm, '2026-10-17T00:00:00Z');
  assert.equal(restored[0].faixas[0].streamUrl, 'ytmusic:abcdefghijk');
  assert.equal(restored[0].faixas[1].streamUrl, '');
  assert.equal(restored[0].faixas[1].playbackType, 'metadata');
  assert.equal(destination.getItem(KEYS.appearance), 'KEEP-THEME');
  assert.equal(destination.getItem('provider:apiKey'), 'SECRET');
  assert.equal(destination.getItem('offline:bytes'), 'KEEP-BYTES');
  assert.deepEqual(destination.writes.sort(), [KEYS.favorites, KEYS.playlists].sort());
});

test('falha de quota compensa gravações e preserva valores antigos exatos e ausência de key', () => {
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [track] }));
  const destination = storage({ [KEYS.playlists]: 'ORIGINAL-EXACT', 'unknown': 'KEEP' });
  const write = destination.setItem;
  let failOnce = true;
  destination.setItem = (key, value) => {
    if (key === KEYS.favorites && failOnce) { failOnce = false; throw new Error('QuotaExceededError'); }
    write(key, value);
  };
  assert.throws(() => api.restoreLibraryBackup(destination, plan), (error) => error.rollbackComplete === true);
  assert.equal(destination.getItem(KEYS.playlists), 'ORIGINAL-EXACT');
  assert.equal(destination.getItem(KEYS.favorites), null);
  assert.equal(destination.getItem('unknown'), 'KEEP');
});

test('erro de leitura antes de gravar reporta rollback completo e zero alterações', () => {
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [] }));
  const destination = storage({ [KEYS.playlists]: 'ORIGINAL' });
  destination.getItem = () => { throw new Error('SecurityError'); };
  assert.throws(() => api.restoreLibraryBackup(destination, plan), (error) => error.rollbackComplete === true);
  assert.deepEqual(destination.writes, []);
  assert.equal(destination.values.get(KEYS.playlists), 'ORIGINAL');
});

test('restauração revalida conteúdo e resumo de um plano adulterado antes de escrever', () => {
  const base = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [track] }));
  for (const plan of [
    { ...base, summary: { ...base.summary, tracks: 0 } },
    { ...base, data: { ...base.data, favorites: [null] } },
    { ...base, version: 2 }, null
  ]) {
    const destination = storage({ [KEYS.favorites]: 'ORIGINAL' });
    assert.throws(() => api.restoreLibraryBackup(destination, plan), (error) => error.rollbackComplete === true);
    assert.deepEqual(destination.writes, []);
    assert.equal(destination.getItem(KEYS.favorites), 'ORIGINAL');
  }
});

test('backup recusa identidade corrompida em vez de perder ISRC/videoId silenciosamente', () => {
  for (const invalid of [{ ...track, isrc: 'wrong' }, { ...track, videoId: 'invalid' }, { ...track, unavailable: 'yes' }, { ...track, position: -1 }]) {
    assert.throws(() => api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [invalid] })), /faixa|ISRC|video|posição|indisponível/i);
  }
});

test('backup não conserva URLs de áudio nem URLs assinadas em campos de metadados', () => {
  const malicious = { ...track, externalUrl: 'https://cdn.test/audio.mp3?sig=SECRET', artworkUrl: 'https://cover.test/private.png?token=SECRET', licenseUrl: 'https://cdn.test/videoplayback' };
  const payload = JSON.parse(api.exportLibraryBackup(storage({ [KEYS.favorites]: JSON.stringify([malicious]) })));
  assert.equal(payload.favorites[0].externalUrl, '');
  assert.equal(payload.favorites[0].artworkUrl, '');
  assert.equal(payload.favorites[0].licenseUrl, '');
  const publicTrack = { ...track, externalUrl: 'https://www.youtube.com/watch?v=abcdefghijk', artworkUrl: 'https://cover.test/public.png', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/' };
  const safe = JSON.parse(api.exportLibraryBackup(storage({ [KEYS.favorites]: JSON.stringify([publicTrack]) }))).favorites[0];
  assert.equal(safe.externalUrl, publicTrack.externalUrl);
  assert.equal(safe.artworkUrl, publicTrack.artworkUrl);
  assert.equal(safe.licenseUrl, publicTrack.licenseUrl);
});

test('origem de playlist inválida é recusada em vez de desaparecer do backup', () => {
  assert.throws(() => api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1,
    playlists: [{ id: 'pl-1', name: 'Origem', createdAt: null, tracks: [], origin: { url: 'https://attacker.test/playlist' } }], favorites: [] })), /origem/i);
});

test('plano de prévia é imutável inclusive metadados e arrays internos', () => {
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [track] }));
  assert.throws(() => { plan.data.favorites[0].name = 'Outra faixa'; }, TypeError);
  assert.throws(() => { plan.data.favorites.push(track); }, TypeError);
  assert.throws(() => { plan.summary.tracks = 999; }, TypeError);
});

test('falha também no rollback é explicitada sem interromper as demais compensações', () => {
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [track] }));
  const destination = storage({ [KEYS.playlists]: 'ORIGINAL' });
  const write = destination.setItem;
  destination.setItem = (key, value) => {
    if (key === KEYS.favorites || value === 'ORIGINAL') throw new Error('quota');
    write(key, value);
  };
  assert.throws(() => api.restoreLibraryBackup(destination, plan), (error) => error.rollbackComplete === false && /não foi completa/i.test(error.message));
  assert.equal(destination.getItem(KEYS.favorites), null);
  assert.equal(destination.getItem(KEYS.playlists), '[]');
});

test('aparência opcional normaliza campos hostis e não restaura keys extras', () => {
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [],
    appearance: { theme: 'hostile', accent: 'url(javascript:evil)', density: 'compact', css: 'SECRET' },
    tokens: { key: 'SECRET' }, storage: { privateKey: 'SECRET' } }));
  const destination = storage({ privateKey: 'PRESERVED' });
  assert.deepEqual(api.restoreLibraryBackup(destination, plan), { ok: true });
  assert.deepEqual(JSON.parse(destination.getItem(KEYS.appearance)), { theme: 'dark', accent: 'green', density: 'compact' });
  assert.equal(destination.getItem('privateKey'), 'PRESERVED');
  assert.doesNotMatch(JSON.stringify([...destination.values]), /SECRET/);
});

test('biblioteca grande preserva todas as ocorrências sem teto artificial', () => {
  const count = 2000;
  const plan = api.prepareLibraryRestore(JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [],
    favorites: Array.from({ length: count }, (_, index) => ({ ...track, id: `track:${index}` })) }));
  assert.equal(plan.summary.tracks, count);
  assert.equal(plan.data.favorites.at(-1).id, `track:${count - 1}`);
});
