import test from "node:test";
import assert from "node:assert/strict";
import { mergePlaybackHistory, normalizePlaybackSession } from "../src/session.js";

const track = (id) => ({ id, name: `Faixa ${id}`, creator: "Artista", streamUrl: `https://example.test/${id}.mp3` });

test("histórico move a faixa repetida para o topo e preserva o limite", () => {
  const initial = [track("a"), track("b"), track("c")];
  const result = mergePlaybackHistory(initial, { ...track("b"), playedAt: 42 }, 3);
  assert.deepEqual(result.map((item) => item.id), ["b", "a", "c"]);
  assert.equal(result[0].playedAt, 42);
});

test("sessão inválida volta aos padrões seguros", () => {
  const session = normalizePlaybackSession({
    currentTrack: { id: "sem-stream" }, volume: 99, playbackRate: 7, repeatMode: 9
  });
  assert.equal(session.currentTrack, null);
  assert.equal(session.volume, 1);
  assert.equal(session.playbackRate, 2);
  assert.equal(session.repeatMode, 0);
});

test("sessão restaura faixa atual e preserva repetições legadas em posições distintas", () => {
  const session = normalizePlaybackSession({
    currentTrack: track("a"), queueTracks: [track("b"), track("b")], position: 18.5,
    volume: .55, playbackRate: 1.25, shuffleEnabled: true, repeatMode: 2
  });
  assert.deepEqual(session.queueTracks.map((item) => item.id), ["a", "b", "b"]);
  assert.notEqual(session.queueTracks[1].entryId, session.queueTracks[2].entryId);
  assert.equal(session.position, 18.5);
  assert.equal(session.shuffleEnabled, true);
});
