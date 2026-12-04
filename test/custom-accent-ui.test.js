import assert from 'node:assert/strict';
import test from 'node:test';
import { setupQoL } from '../src/qol-ui.mjs';
import { THEME_STORAGE_KEY } from '../src/theme.mjs';

function harness(initial) {
  const elements = new Map(), values = new Map(initial ? [[THEME_STORAGE_KEY, JSON.stringify(initial)]] : []);
  const properties = new Map();
  const document = {
    documentElement: { dataset: {}, style: { setProperty: (key, value) => properties.set(key, value) } },
    getElementById(id) {
      if (!elements.has(id)) {
        const listeners = new Map(), attributes = new Map();
        elements.set(id, { value: '', hidden: false, textContent: '', addEventListener: (event, callback) => listeners.set(event, callback),
          setAttribute: (key, value) => attributes.set(key, value), removeAttribute: (key) => attributes.delete(key), getAttribute: (key) => attributes.get(key),
          dispatch: (event) => listeners.get(event)?.() });
      }
      return elements.get(id);
    }
  };
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: (key) => values.delete(key) };
  const previous = { document: globalThis.document, localStorage: globalThis.localStorage };
  globalThis.document = document; globalThis.localStorage = storage;
  setupQoL({ notify() {} });
  return { element: (id) => document.getElementById(id), values, properties,
    cleanup() { for (const [key, value] of Object.entries(previous)) value === undefined ? delete globalThis[key] : globalThis[key] = value; } };
}

test('UI restores a custom accent and preserves it when changing theme or density', () => {
  const h = harness({ theme: 'dark', accent: '#abcdef', density: 'comfortable' });
  try {
    assert.equal(h.element('appearance-accent').value, 'custom');
    assert.equal(h.element('appearance-custom-accent').value.toUpperCase(), '#ABCDEF');
    h.element('appearance-theme').value = 'midnight';
    h.element('appearance-theme').dispatch('change');
    h.element('appearance-density').value = 'compact';
    h.element('appearance-density').dispatch('change');
    assert.deepEqual(JSON.parse(h.values.get(THEME_STORAGE_KEY)), { theme: 'midnight', accent: '#ABCDEF', density: 'compact' });
  } finally { h.cleanup(); }
});

test('invalid dark custom color preserves the current preference and explains contrast', () => {
  const h = harness({ theme: 'dark', accent: '#ABCDEF', density: 'comfortable' });
  try {
    const previous = h.values.get(THEME_STORAGE_KEY);
    h.element('appearance-custom-accent').value = '#000000';
    h.element('appearance-custom-accent').dispatch('change');
    assert.equal(h.values.get(THEME_STORAGE_KEY), previous);
    assert.equal(h.element('appearance-custom-accent').getAttribute('aria-invalid'), 'true');
    assert.match(h.element('appearance-custom-status').textContent, /4,5:1/);
  } finally { h.cleanup(); }
});

test('valid custom color persists and reset removes only appearance preferences', () => {
  const h = harness();
  try {
    h.values.set('roquetify:playlists', 'preserved');
    h.element('appearance-custom-accent').value = '#ffccaa';
    h.element('appearance-custom-accent').dispatch('change');
    assert.equal(JSON.parse(h.values.get(THEME_STORAGE_KEY)).accent, '#FFCCAA');
    assert.equal(h.element('appearance-accent').value, 'custom');
    h.element('appearance-reset').dispatch('click');
    assert.equal(h.values.has(THEME_STORAGE_KEY), false);
    assert.equal(h.values.get('roquetify:playlists'), 'preserved');
    assert.equal(h.element('appearance-accent').value, 'green');
  } finally { h.cleanup(); }
});
