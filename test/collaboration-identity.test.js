import test from 'node:test';
import assert from 'node:assert/strict';
import { searchYouTubeMusic } from '../src/youtube-music.mjs';
import * as recordings from '../src/recording-candidates.mjs';
import { createRoquetifyServer } from '../server.mjs';

const artistRun = (text, id) => ({ text, navigationEndpoint: { browseEndpoint: {
  browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ARTIST' } }
} } });
function catalogPayload() {
  return { musicResponsiveListItemRenderer: {
    playlistItemData: { videoId: 'Sz9wCiTHauw' },
    flexColumns: [
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'SOLTO' }] } } },
      { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [
        artistRun('Djonga', 'UCh7u19KFpc6VMUyx_kQ_ErA'), { text: ', ' },
        artistRun('Hot', 'UCpAmxPNPLA31EKazN4qZhKQ'), { text: ' & ' },
        artistRun('Coyote Beatz', 'UC-4zmTGczwUm-27MOzy6tpg'), { text: ' • ' },
        { text: 'O MENINO QUE QUERIA SER DEUS', navigationEndpoint: { browseEndpoint: {
          browseId: 'MPREb_oDjo1DxyUWi', browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: 'MUSIC_PAGE_TYPE_ALBUM' } }
        } } }, { text: ' • ' }, { text: '3:40' }
      ] } } }
    ]
  } };
}

test('songs search retains structured performer credits, never album or separators as artists', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json(catalogPayload()));
  const [track] = await searchYouTubeMusic('SOLTO Djonga', 5);
  assert.deepEqual(track.artistNames, ['Djonga', 'Hot', 'Coyote Beatz']);
  assert.equal(track.title, 'SOLTO');
  assert.equal(track.duration, 220);
});

const wanted = { title: 'SOLTO', artist: 'Djonga, Hot, Coyote Beatz', durationSeconds: 220 };
const catalog = { videoId: 'Sz9wCiTHauw', name: 'SOLTO', creator: 'Djonga, Hot & Coyote Beatz',
  artistNames: ['Djonga', 'Hot', 'Coyote Beatz'], durationSeconds: 220 };
const fresh = { videoId: 'Sz9wCiTHauw', name: 'SOLTO', creator: 'Djonga - Topic', durationSeconds: 219 };

test('the same-video structured collaboration corroborates a fresh Topic primary artist without discarding other requested credits', () => {
  assert.equal(typeof recordings.recordingIdentityMatches, 'function');
  assert.equal(recordings.recordingIdentityMatches(fresh, wanted, catalog), true);
});

test('manual choice refreshes missing collaboration evidence for exactly the chosen video, not an alternative recording', async () => {
  let searches = 0;
  const service = recordings.createRecordingCandidates({
    search: async () => { searches++; return [{ videoId: catalog.videoId, title: catalog.name, artist: catalog.creator,
      artistNames: catalog.artistNames, duration: 220 }]; },
    resolveAudio: async () => ({ title: fresh.name, author: fresh.creator, duration: 219, url: 'https://signed.invalid/private' })
  });
  const result = await service.resolve({ ...wanted, videoId: fresh.videoId });
  assert.equal(result.videoId, fresh.videoId);
  assert.equal(result.sourceCreator, fresh.creator);
  assert.equal(result.creator, wanted.artist);
  assert.equal(searches, 1);
  assert.equal(JSON.stringify(result).includes('signed.invalid'), false);
});

test('collaboration corroboration never excuses a wrong video, credit, edition, title, duration or unavailable evidence', () => {
  for (const candidate of [
    { ...fresh, videoId: 'different01' }, { ...fresh, creator: 'Unrelated Singer' },
    { ...fresh, creator: 'Djonga Tribute Band', name: 'SOLTO (Cover)' },
    { ...fresh, name: 'SOLTO (Ao Vivo)' }, { ...fresh, name: 'SOLTO (Instrumental)' },
    { ...fresh, name: 'LEAL' }, { ...fresh, durationSeconds: 30 }, { ...fresh, durationSeconds: 0 },
    { ...fresh, isLive: true }, { ...fresh, playbackScope: 'preview' }
  ]) assert.equal(recordings.recordingIdentityMatches(candidate, wanted, catalog), false, JSON.stringify(candidate));
  for (const evidence of [undefined, { ...catalog, videoId: 'different01' },
    { ...catalog, artistNames: undefined }, { ...catalog, artistNames: ['Djonga'] },
    { ...catalog, creator: 'Djonga & Unrelated Singer' }, { ...catalog, durationSeconds: 30 },
    { ...catalog, name: 'SOLTO (Cover)' }
  ]) assert.equal(recordings.recordingIdentityMatches(fresh, wanted, evidence), false, JSON.stringify(evidence));
});

test('a primary-only fallback requires a whole performer channel, not a tribute or name-dropping uploader', () => {
  for (const creator of ['Djonga Tribute Band', 'This Is Djonga', 'Djonga Covers', 'Djonga Hits', 'DjongaXYZ']) {
    assert.equal(recordings.recordingIdentityMatches({ ...fresh, creator }, wanted, catalog), false, creator);
  }
});

test('structured band names stay whole and recognized exact channel suffixes preserve accents and spacing', () => {
  for (const creator of ['Djonga', 'Djonga - Topic', 'DjongaVEVO', 'Djonga Official', 'Djonga Oficial']) {
    assert.equal(recordings.recordingIdentityMatches({ ...fresh, creator }, wanted, catalog), true, creator);
  }
  const request = { title: 'Fixture', artist: 'Earth, Wind & Fire', durationSeconds: 180 };
  const evidence = { ...catalog, name: 'Fixture', creator: 'Earth, Wind & Fire',
    artistNames: ['Earth, Wind & Fire'], durationSeconds: 180 };
  assert.equal(recordings.recordingIdentityMatches({ ...fresh, name: 'Fixture', creator: 'Earth', durationSeconds: 180 }, request, evidence), false);
});

test('a missing or cancelled collaboration lookup cannot resolve a different manual video', async () => {
  for (const cancel of [false, true]) {
    const controller = new AbortController();
    const service = recordings.createRecordingCandidates({
      search: async () => { if (cancel) controller.abort(); return [{ videoId: 'different01', title: catalog.name,
        artist: catalog.creator, artistNames: catalog.artistNames, duration: 220 }]; },
      resolveAudio: async () => ({ title: fresh.name, author: fresh.creator, duration: 219, url: 'https://signed.invalid/private' })
    });
    await assert.rejects(service.resolve({ ...wanted, videoId: fresh.videoId }, controller.signal),
      cancel ? { name: 'AbortError' } : /Nenhuma alternativa/);
  }
});

test('automatic HTTP resolution can use complete songs credits and fresh primary-only metadata for the same video', async t => {
  const original = globalThis.fetch;
  let genericSearches = 0;
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = new URL(input);
    if (url.hostname === '127.0.0.1') return original(input, init);
    if (url.hostname === 'music.youtube.com' && url.pathname.endsWith('/search')) return Response.json(catalogPayload());
    if (url.hostname === 'www.youtube.com' && url.pathname === '/watch') return new Response(
      'ytInitialPlayerResponse = ' + JSON.stringify({ playabilityStatus: { status: 'OK' },
        videoDetails: { title: 'SOLTO', author: 'Djonga - Topic', lengthSeconds: '219', isLiveContent: false } }) + ';');
    if (url.hostname === 'www.youtube.com' && url.pathname === '/oembed') return Response.json({ title: 'SOLTO', author_name: 'Djonga - Topic' });
    if (url.hostname === 'www.youtube.com' && url.pathname === '/results') { genericSearches++; return new Response(''); }
    if (url.hostname === 'api.deezer.com') return Response.json({ data: [] });
    throw Error('Unexpected fixture request');
  });
  const server = createRoquetifyServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const params = new URLSearchParams({ ...wanted, catalogSource: 'collaboration-http-fixture' });
    const response = await original('http://127.0.0.1:' + server.address().port + '/api/music-resolve?' + params, {
      headers: { 'x-roquetify-youtube-key': '', 'x-roquetify-youtube-direct': 'on' }
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.item.videoId, fresh.videoId);
    assert.equal(body.item.sourceCreator, fresh.creator, 'fresh source metadata must not be overwritten with the requested credits');
    assert.equal(body.item.durationSeconds, 219);
    assert.equal(body.item.creator, wanted.artist);
    assert.equal(body.item.matchMethod, 'youtube-music-songs');
    assert.equal(genericSearches, 0);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
