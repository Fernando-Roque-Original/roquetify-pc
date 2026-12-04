import test from 'node:test';
import assert from 'node:assert/strict';
import { SpotifyAPI } from '../src/spotify-api.js';

test('PKCE usa aleatoriedade criptográfica sem depender de Math.random', () => {
  const original = Math.random;
  Math.random = () => { throw new Error('Math.random não deve gerar um segredo PKCE'); };
  try {
    const verifier = SpotifyAPI.generateCodeVerifier(80);
    assert.equal(verifier.length, 80);
    assert.match(verifier, /^[A-Za-z0-9._~-]+$/);
    assert.notEqual(verifier, SpotifyAPI.generateCodeVerifier(80));
  } finally { Math.random = original; }
});
