import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';
import { parsePlaylistImport } from '../src/playlist-import.mjs';

const id = '2Bu09mvyrvbfTGmcc6qKbm';
function html(tracks) { return '<script id="__NEXT_DATA__" type="application/json">' + JSON.stringify({ props: { pageProps: { state: { data: { entity: { type: 'playlist', title: 'Public list', trackList: tracks } } } } } }) + '</script>'; }
test('explicit public view uses only the official embed, no token or audio previews, and never claims completeness', async () => {
  let requested;
  const result = await fetchPlaylistImport({ provider: 'spotify', id, publicPreview: true }, async (url, init) => {
    requested = { url: new URL(url), init };
    return new Response(html([{ uri: 'spotify:track:22AbXxQbMdVqEz7xJjhccG', title: 'Song', subtitle: 'Artist', duration: 123000, audioPreview: { url: 'https://private.invalid/preview' } }]));
  });
  assert.equal(requested.url.href, `https://open.spotify.com/embed/playlist/${id}`);
  assert.equal(requested.init.headers.authorization, undefined);
  assert.equal(result.tracks[0].durationSeconds, 123);
  assert.equal(result.warnings[0].code, 'PUBLIC_VIEW_NOT_COMPLETE');
  assert.match(result.name, /visão pública/);
  assert.doesNotMatch(JSON.stringify(result), /private.invalid|audioPreview/);
});
test('public import does not execute scripts or turn malformed HTML into a successful empty list', async () => {
  await assert.rejects(fetchPlaylistImport({ provider: 'spotify', id, publicPreview: true }, async () => new Response('<html>No playlist</html>')), { code: 'INVALID_RESPONSE' });
});
test('imported Spotify metadata requires a full independent audio source, never its preview', () => {
  const parsed = parsePlaylistImport(JSON.stringify({ name: 'Playlist', tracks: [{ id: 'spotify:22AbXxQbMdVqEz7xJjhccG', source: 'spotify', name: 'Song', creator: 'Artist' }] }));
  assert.equal(parsed.tracks[0].fullOnly, true);
});

test('Spotify inferred from its track URI also keeps the full-audio requirement', () => {
  const parsed = parsePlaylistImport(JSON.stringify({ tracks: [{ uri: 'spotify:track:22AbXxQbMdVqEz7xJjhccG', name: 'Song', creator: 'Artist' }] }));
  assert.equal(parsed.tracks[0].source, 'spotify');
  assert.equal(parsed.tracks[0].fullOnly, true);
});
