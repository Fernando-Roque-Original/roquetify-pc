import test from 'node:test';
import assert from 'node:assert/strict';
import { sanearPlaylists } from '../src/playlists.mjs';
test('origem da playlist sobrevive à persistência para exportação e atualização futuras', () => {
  const origin = { provider: 'youtube', id: 'PLfixture', url: 'https://www.youtube.com/playlist?list=PLfixture' };
  const playlists = sanearPlaylists([{ id: 'pl-fixture', nome: 'Lista', faixas: [], origin }]);
  assert.deepEqual(playlists[0].origin, origin);
  assert.equal(sanearPlaylists([{ id: 'pl-bad', faixas: [], origin: { url: 'https://evil.invalid' } }])[0].origin, undefined);
});
