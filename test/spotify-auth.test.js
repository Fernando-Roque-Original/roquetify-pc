import test from 'node:test';
import assert from 'node:assert/strict';
import { createSpotifyAuth } from '../src/spotify-auth.mjs';
const clientId = 'a'.repeat(32), origin = 'http://127.0.0.1:4173';
function harness() {
  let now = 0, calls = [];
  const auth = createSpotifyAuth({ clientId, now: () => now, fetchImpl: async (url, options) => {
    assert.equal(String(url), 'https://accounts.spotify.com/api/token');
    calls.push(options);
    return Response.json({ access_token: 'PRIVATE-ACCESS-' + calls.length, refresh_token: 'PRIVATE-REFRESH-' + calls.length, expires_in: 120 });
  } });
  return { auth, calls, advance: ms => { now += ms; } };
}
function callback(start, extra = {}) { const state = new URL(start.url).searchParams.get('state'); return { origin, state, code: 'PRIVATE-CODE', cookie: start.cookie.split(';')[0], ...extra }; }

test('PKCE keeps credentials server-side and requires bound single-use callback state', async () => {
  const { auth, calls } = harness();
  const start = auth.begin({ origin });
  const url = new URL(start.url);
  assert.equal(url.origin, 'https://accounts.spotify.com');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('redirect_uri'), origin + '/api/spotify/callback');
  assert.match(start.cookie, /HttpOnly/);
  await assert.rejects(auth.finish(callback(start, { cookie: '' })), /autoriza/i);
  assert.equal(calls.length, 0);
  const fresh = auth.begin({ origin });
  const completed = await auth.finish(callback(fresh));
  assert.equal((new URLSearchParams(calls[0].body)).get('code_verifier').length, 86);
  assert.equal(JSON.stringify(completed).includes('PRIVATE'), false);
  await assert.rejects(auth.finish(callback(fresh)), /autoriza/i);
});

test('access automatically refreshes single-flight; logout destroys only its session', async () => {
  const { auth, calls, advance } = harness();
  const start = auth.begin({ origin });
  const { cookie } = await auth.finish(callback(start));
  assert.equal(await auth.token(cookie), 'PRIVATE-ACCESS-1');
  advance(121000);
  assert.deepEqual(await Promise.all([auth.token(cookie), auth.token(cookie)]), ['PRIVATE-ACCESS-2', 'PRIVATE-ACCESS-2']);
  assert.equal(calls.length, 2);
  assert.equal(new URLSearchParams(calls[1].body).get('grant_type'), 'refresh_token');
  auth.disconnect(cookie);
  assert.equal(await auth.token(cookie), null);
});

test('authorization rejects non-loopback origins, malformed app IDs and expired callbacks', async () => {
  const { auth, advance } = harness();
  assert.throws(() => auth.begin({ origin: 'http://evil.example' }), /127\.0\.0\.1/);
  assert.throws(() => auth.begin({ origin, clientId: 'not-an-id' }), /Client ID/);
  const start = auth.begin({ origin });
  advance(601000);
  await assert.rejects(auth.finish(callback(start)), /autoriza/i);
});

test('failed exchanges never expose upstream errors, tokens or credentials', async () => {
  const auth = createSpotifyAuth({ clientId, fetchImpl: async () => { throw Error('PRIVATE-CODE-and-token'); } });
  const start = auth.begin({ origin });
  await assert.rejects(auth.finish(callback(start)), error => !/PRIVATE/.test(error.message));
});
