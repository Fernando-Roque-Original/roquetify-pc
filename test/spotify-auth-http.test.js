import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpotifyAuth } from '../src/spotify-auth.mjs';
import { createRoquetifyServer } from '../server.mjs';

test('HTTP OAuth binds origin/cookie/state and imports through the private session, never returning tokens', async () => {
  let usedToken;
  const server = createRoquetifyServer({ spotifyAuth: createSpotifyAuth({ clientId: 'a'.repeat(32), fetchImpl: async () => Response.json({ access_token: 'PRIVATE-ACCESS', refresh_token: 'PRIVATE-REFRESH', expires_in: 3600 }) }),
    playlistImporter: async options => { usedToken = options.accessToken; return { name: 'Fixture', tracks: [], warnings: [] }; } });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const post = (path, body = {}, extra = {}) => fetch(origin + path, { method: 'POST', headers: { origin, 'content-type': 'application/json', ...extra }, body: JSON.stringify(body) });
  try {
    assert.equal((await post('/api/spotify/auth/start', {}, { origin: 'http://evil.example' })).status, 403);
    const started = await post('/api/spotify/auth/start');
    assert.equal(started.status, 200);
    const pendingCookie = started.headers.get('set-cookie').split(';')[0];
    const data = await started.json(), authUrl = new URL(data.url);
    assert.equal(authUrl.searchParams.get('redirect_uri'), origin + '/api/spotify/callback');
    const callback = await fetch(origin + '/api/spotify/callback?' + new URLSearchParams({ state: authUrl.searchParams.get('state'), code: 'PRIVATE-CODE' }), { redirect: 'manual', headers: { cookie: pendingCookie } });
    assert.equal(callback.status, 302);
    assert.equal(callback.headers.get('location'), '/?spotify=connected#/library');
    assert.equal(callback.headers.get('set-cookie').includes('PRIVATE'), false);
    const sessionCookie = callback.headers.get('set-cookie').split(';')[0];
    const status = await (await fetch(origin + '/api/spotify/auth/status', { headers: { cookie: sessionCookie } })).json();
    assert.equal(status.connected, true); assert.equal(JSON.stringify(status).includes('PRIVATE'), false);
    const imported = await post('/api/playlist-import', { provider: 'spotify', id: 'a'.repeat(22) }, { cookie: sessionCookie });
    assert.equal(imported.status, 200); assert.equal(usedToken, 'PRIVATE-ACCESS');
    assert.equal((await imported.text()).includes('PRIVATE'), false);
    await post('/api/spotify/auth/disconnect', {}, { cookie: sessionCookie });
    assert.equal((await (await fetch(origin + '/api/spotify/auth/status', { headers: { cookie: sessionCookie } })).json()).connected, false);
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
