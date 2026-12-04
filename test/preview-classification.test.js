import test from 'node:test';
import assert from 'node:assert/strict';
import { mapDeezerTrack } from '../src/providers.js';
import { isPartialPlayback, isPreviewPlayback, playbackScopeFor } from '../src/playback-contract.mjs';

const scopes = new Map([['deezer', { scope: 'preview', seconds: 30, seekable: false }]]);

test('catálogo que resolve áudio não é uma prévia de 30 s antes da resolução', () => {
  const track = mapDeezerTrack({ id: 1, title: 'Faixa', artist: { name: 'Artista' }, duration: 175,
    preview: 'https://example.invalid/preview.mp3' });
  const contract = playbackScopeFor(track, scopes);
  assert.equal(isPreviewPlayback(track, scopes), false);
  assert.equal(contract.scope, 'unresolved', 'não prometer faixa completa antes de resolver');
  assert.equal(contract.seconds, 0);
});

test('resolver pendente ignora o selo antigo persistido sem alterar a biblioteca', () => {
  for (const source of ['deezer', 'itunes', 'spotify']) {
    const item = { source, playbackSource: source, streamUrl: 'resolve:1', playbackType: 'youtube-resolve',
      playbackScope: 'preview', previewSeconds: 30, truncatedAt: 123, seekable: false };
    const before = structuredClone(item);
    const contract = playbackScopeFor(item, scopes);
    assert.equal(contract.scope, 'unresolved');
    assert.equal(contract.seconds, 0);
    assert.equal(contract.seekable, false);
    assert.equal(isPartialPlayback(item, scopes), false);
    assert.deepEqual(item, before);
  }
});

test('áudio completo resolvido não herda o escopo do catálogo com prévia', () => {
  const item = { source: 'deezer', catalogSource: 'deezer', playbackSource: 'youtube-music',
    playbackScope: 'full', playbackType: 'audio', streamUrl: 'ytmusic:abcdefghijk', durationSeconds: 175 };
  assert.equal(isPreviewPlayback(item, scopes), false);
  assert.equal(playbackScopeFor(item, scopes).scope, 'full');
});

test('prévia real conserva seu aviso e duração, inclusive quando é de 90 segundos', () => {
  for (const seconds of [30, 90]) {
    const item = { source: 'deezer', playbackScope: 'preview', playbackType: 'audio', previewSeconds: seconds,
      streamUrl: 'https://example.invalid/preview.mp3' };
    assert.equal(isPreviewPlayback(item, scopes), true);
    assert.equal(playbackScopeFor(item, scopes).seconds, seconds);
  }
});

test('áudio direto limitado e full curto não são reclassificados por duração', () => {
  assert.equal(isPartialPlayback({ playbackType: 'audio', playbackScope: 'partial' }, scopes), true);
  assert.equal(isPreviewPlayback({ playbackType: 'audio', playbackScope: 'full', durationSeconds: 30 }, scopes), false);
  assert.equal(isPreviewPlayback({ source: 'deezer', playbackType: 'audio' }, scopes), true);
});
