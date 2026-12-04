import assert from "node:assert/strict";
import test from "node:test";
import { loadLyricsOffset, saveLyricsOffset } from "../src/lyrics-preferences.mjs";

const key = "roquetify:lyrics-offsets:v1";
function storage(value = null) {
  const values = new Map(value === null ? [] : [[key, value]]);
  return { values, getItem: (id) => values.get(id) ?? null, setItem: (id, content) => values.set(id, content) };
}

test("offset ausente ou armazenamento inválido retorna zero", () => {
  assert.equal(loadLyricsOffset(null, "a"), 0);
  assert.equal(loadLyricsOffset(storage(), "a"), 0);
  assert.equal(loadLyricsOffset({ getItem() { throw new Error("blocked"); } }, "a"), 0);
  for (const value of ["{bad", "null", "[]", '"hello"', "42"]) {
    assert.equal(loadLyricsOffset(storage(value), "a"), 0);
  }
});

test("offset é numérico finito e mantém frações, negativos e ajustes longos", () => {
  const s = storage();
  for (const seconds of [-1.25, 0.001, 120, 7200]) {
    assert.equal(saveLyricsOffset(s, "a", seconds), true);
    assert.equal(loadLyricsOffset(s, "a"), seconds);
  }
});

test("salvar uma faixa preserva as outras e não toca outras chaves", () => {
  const s = storage('{"a":1.5,"b":-3}');
  s.values.set("playlists", "preserve");
  assert.equal(saveLyricsOffset(s, "a", 2), true);
  assert.equal(loadLyricsOffset(s, "a"), 2);
  assert.equal(loadLyricsOffset(s, "b"), -3);
  assert.equal(s.values.get("playlists"), "preserve");
});

test("valores inválidos já armazenados são ignorados individualmente", () => {
  const s = storage('{"a":1,"bad":"5","overflow":1e400,"null":null,"object":{}}');
  assert.equal(loadLyricsOffset(s, "a"), 1);
  for (const id of ["bad", "overflow", "null", "object"]) assert.equal(loadLyricsOffset(s, id), 0);
  assert.equal(saveLyricsOffset(s, "new", -0.5), true);
  assert.deepEqual(JSON.parse(s.values.get(key)), { a: 1, new: -0.5 });
});

test("ids com nomes de propriedades de protótipo são chaves normais", () => {
  const s = storage();
  assert.equal(saveLyricsOffset(s, "__proto__", 1), true);
  assert.equal(saveLyricsOffset(s, "constructor", -2), true);
  assert.equal(saveLyricsOffset(s, "toString", 3), true);
  assert.equal(loadLyricsOffset(s, "__proto__"), 1);
  assert.equal(loadLyricsOffset(s, "constructor"), -2);
  assert.equal(loadLyricsOffset(s, "toString"), 3);
  assert.equal(Object.prototype.polluted, undefined);
});

test("offset zero remove somente o ajuste daquela faixa", () => {
  const s = storage('{"a":2,"b":4}');
  assert.equal(saveLyricsOffset(s, "a", 0), true);
  assert.equal(loadLyricsOffset(s, "a"), 0);
  assert.equal(loadLyricsOffset(s, "b"), 4);
  assert.deepEqual(JSON.parse(s.values.get(key)), { b: 4 });
});

test("valores fora da precisão segura não são persistidos nem convertidos", () => {
  const s = storage('{"a":1}');
  for (const seconds of [NaN, Infinity, -Infinity, Number.MAX_VALUE, "2", null, undefined, {}]) {
    assert.equal(saveLyricsOffset(s, "a", seconds), false);
    assert.equal(loadLyricsOffset(s, "a"), 1);
  }
});

test("id inválido não altera o mapa", () => {
  const s = storage('{"a":1}');
  for (const id of [null, undefined, "", "   ", {}, 1]) {
    assert.equal(loadLyricsOffset(s, id), 0);
    assert.equal(saveLyricsOffset(s, id, 2), false);
  }
  assert.equal(s.values.get(key), '{"a":1}');
});

test("falha de leitura ou escrita não derruba o player nem perde a proteção de leitura", () => {
  assert.equal(saveLyricsOffset(null, "a", 2), false);
  let wrote = false;
  assert.equal(saveLyricsOffset({ getItem() { throw new Error("blocked"); }, setItem() { wrote = true; } }, "a", 2), false);
  assert.equal(wrote, false);
  assert.equal(saveLyricsOffset({ getItem() { return "{}"; }, setItem() { throw new Error("quota"); } }, "a", 2), false);
});
