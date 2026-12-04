import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { normalizeThemePreferences, loadThemePreferences, applyThemePreferences, saveThemePreferences, resetThemePreferences, THEME_STORAGE_KEY } from "../src/theme.mjs";

const defaults = { theme: "dark", accent: "green", density: "comfortable" };
function storage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return { values, getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
}
function documentMock() {
  const properties = new Map();
  return { properties, documentElement: { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value) } } };
}

test("preferências inválidas voltam a valores conhecidos", () => {
  for (const value of [null, undefined, [], "midnight", 42, { theme: "light", accent: "url(https://example.test)", density: "tiny" }]) {
    assert.deepEqual(normalizeThemePreferences(value), defaults);
  }
});

test("normaliza os quatro temas e presets sem mutar entrada", () => {
  for (const theme of ["dark", "black", "midnight", "soft"]) {
    const input = { theme, accent: "blue", density: "compact", ignored: "extra" };
    assert.deepEqual(normalizeThemePreferences(input), { theme, accent: "blue", density: "compact" });
    assert.equal(input.ignored, "extra");
  }
});

test("cores personalizadas precisam ser hex de seis dígitos e legíveis com texto preto", () => {
  assert.equal(normalizeThemePreferences({ accent: "#abcdef" }).accent, "#ABCDEF");
  for (const accent of ["#000000", "#123", "red", "#ffffff;display:none", "#GGGGGG", "#0000FF"]) {
    assert.equal(normalizeThemePreferences({ accent }).accent, "green");
  }
  assert.equal(normalizeThemePreferences({ accent: "amber" }).accent, "amber");
});

test("storage ausente, indisponível ou corrompido não interrompe abertura", () => {
  assert.deepEqual(loadThemePreferences(null), defaults);
  assert.deepEqual(loadThemePreferences({ getItem() { throw new Error("blocked"); } }), defaults);
  for (const value of ["{bad", "null", "[]", '"midnight"']) {
    assert.deepEqual(loadThemePreferences(storage({ [THEME_STORAGE_KEY]: value })), defaults);
  }
});

test("salva e carrega somente preferências normalizadas na chave dedicada", () => {
  const s = storage({ unrelated: "keep" });
  assert.equal(saveThemePreferences(s, { theme: "midnight", accent: "amber", density: "compact", token: "never-store" }), true);
  assert.deepEqual(loadThemePreferences(s), { theme: "midnight", accent: "amber", density: "compact" });
  assert.equal(s.values.get("unrelated"), "keep");
  assert.equal(s.values.get(THEME_STORAGE_KEY).includes("token"), false);
});

test("falha ao persistir é reportada sem lançar erro", () => {
  assert.equal(saveThemePreferences(null, defaults), false);
  assert.equal(saveThemePreferences({ setItem() { throw new Error("quota"); } }, defaults), false);
});

test("aplica datasets e variáveis de cor validadas", () => {
  const doc = documentMock();
  const prefs = applyThemePreferences({ theme: "black", accent: "blue", density: "compact" }, doc);
  assert.deepEqual(prefs, { theme: "black", accent: "blue", density: "compact" });
  assert.deepEqual(doc.documentElement.dataset, { theme: "black", density: "compact" });
  assert.equal(doc.properties.get("--brand"), "#66B3FF");
  assert.match(doc.properties.get("--brand-active"), /^#[0-9A-F]{6}$/);
  assert.equal(doc.properties.get("--brand-foreground"), "#000000");
});

test("entrada maliciosa não vira seletor nem estilo arbitrário", () => {
  const doc = documentMock();
  applyThemePreferences({ theme: 'black"]{display:none}', accent: "url(javascript:alert(1))", density: 'compact" onload="alert(1)' }, doc);
  assert.deepEqual(doc.documentElement.dataset, { theme: "dark", density: "comfortable" });
  assert.deepEqual([...doc.properties.keys()].sort(), ["--brand", "--brand-active", "--brand-foreground"]);
  assert.equal(doc.properties.get("--brand"), "#1ED760");
});

test("reset remove só a chave de aparência e restaura DOM", () => {
  const s = storage({ [THEME_STORAGE_KEY]: "{}", playlists: "preserve" });
  const doc = documentMock();
  assert.equal(resetThemePreferences(s, doc), true);
  assert.equal(s.values.has(THEME_STORAGE_KEY), false);
  assert.equal(s.values.get("playlists"), "preserve");
  assert.deepEqual(doc.documentElement.dataset, { theme: "dark", density: "comfortable" });
});

test("reset ainda restaura DOM quando storage falha", () => {
  const doc = documentMock();
  assert.equal(resetThemePreferences({ removeItem() { throw new Error("blocked"); } }, doc), false);
  assert.deepEqual(doc.documentElement.dataset, { theme: "dark", density: "comfortable" });
});

const bootstrap = await readFile(new URL("../src/theme-bootstrap.js", import.meta.url), "utf8");

test("bootstrap clássico aplica mesmas regras do módulo antes do stylesheet", () => {
  const doc = documentMock();
  const contexto = { document: doc, localStorage: storage({ [THEME_STORAGE_KEY]: JSON.stringify({ theme: "midnight", accent: "#abcdef", density: "compact" }) }) };
  vm.runInNewContext(bootstrap, contexto);
  assert.deepEqual(doc.documentElement.dataset, { theme: "midnight", density: "compact" });
  assert.equal(doc.properties.get("--brand"), "#ABCDEF");
  assert.equal(Object.isFrozen(contexto.RoquetifyAppearance), true);
  // O classic inicial e o import posterior podem avaliar o IIFE duas vezes.
  vm.runInNewContext(bootstrap, contexto);
  assert.equal(doc.properties.get("--brand"), "#ABCDEF");
});

test("bootstrap tolera acesso bloqueado ao storage", () => {
  const doc = documentMock();
  const contexto = { document: doc };
  Object.defineProperty(contexto, "localStorage", { get() { throw new Error("SecurityError"); } });
  assert.doesNotThrow(() => vm.runInNewContext(bootstrap, contexto));
  assert.deepEqual(doc.documentElement.dataset, { theme: "dark", density: "comfortable" });
});

test("bootstrap descarta preferências hostis armazenadas antes de tocar no DOM", () => {
  const doc = documentMock();
  const contexto = { document: doc, localStorage: storage({ [THEME_STORAGE_KEY]: JSON.stringify({ theme: '<style>body{display:none}</style>', accent: 'url(https://example.test)', density: 'compact;display:none' }) }) };
  vm.runInNewContext(bootstrap, contexto);
  assert.deepEqual(doc.documentElement.dataset, { theme: "dark", density: "comfortable" });
  assert.equal(doc.properties.get("--brand"), "#1ED760");
  assert.equal(doc.properties.get("--brand-active"), "#3BE477");
});
