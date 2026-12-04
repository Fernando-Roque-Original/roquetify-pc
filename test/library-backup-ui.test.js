import test from 'node:test';
import assert from 'node:assert/strict';
import { setupLibraryBackup } from '../src/library-backup-ui.mjs';

function harness(callbacks = {}) {
  const values = new Map([['roquetify:playlists', '[]'], ['roquetify:favorites', '[]'], ['roquetify:youtube-api-key', 'private-fixture']]);
  let writes = 0, reloads = 0;
  const elements = new Map();
  const document = { getElementById(id) {
    if (!elements.has(id)) {
      const callbacks = new Map();
      elements.set(id, { textContent: '', files: [], disabled: false, checked: false, value: '',
        addEventListener: (event, fn) => callbacks.set(event, fn), dispatch: (event) => callbacks.get(event)?.() });
    }
    return elements.get(id);
  } };
  const storage = { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => { writes++; values.set(key, value); }, removeItem: (key) => { writes++; values.delete(key); } };
  setupLibraryBackup({ document, storage, notify() {}, reload: () => { reloads++; }, ...callbacks });
  return { element: document.getElementById, values, writes: () => writes, reloads: () => reloads };
}
const backup = JSON.stringify({ format: 'roquetify-library', version: 1, playlists: [], favorites: [{ id: 'youtube:abcdefghijk', videoId: 'abcdefghijk', name: 'Fixture (Live)', creator: 'Artist', source: 'youtube' }] });

test('library restore preview writes nothing and requires explicit confirmation before replacing data', async () => {
  const h = harness();
  h.element('library-backup-file').files = [{ text: async () => backup }];
  await h.element('library-backup-file').dispatch('change');
  await h.element('library-backup-inspect').dispatch('click');
  assert.equal(h.writes(), 0);
  assert.equal(h.element('library-backup-restore').disabled, true);
  assert.match(h.element('library-backup-status').textContent, /1 curtida/);
  assert.match(h.element('library-backup-status').textContent, /Feche as outras abas/);
  await h.element('library-backup-restore').dispatch('click');
  assert.equal(h.writes(), 0);
  h.element('library-backup-ack').checked = true;
  await h.element('library-backup-ack').dispatch('change');
  await h.element('library-backup-restore').dispatch('click');
  assert.equal(JSON.parse(h.values.get('roquetify:favorites'))[0].videoId, 'abcdefghijk');
  assert.equal(h.values.get('roquetify:youtube-api-key'), 'private-fixture');
  assert.equal(h.reloads(), 1);
});

test('notification or reload failure after commit never reports a rolled-back library', async () => {
  for (const callbacks of [{ notify() { throw new Error('notification failed'); } }, { reload() { throw new Error('reload failed'); } }]) {
    const h = harness(callbacks);
    h.element('library-backup-file').files = [{ text: async () => backup }];
    await h.element('library-backup-inspect').dispatch('click');
    h.element('library-backup-ack').checked = true;
    await h.element('library-backup-ack').dispatch('change');
    await h.element('library-backup-restore').dispatch('click');
    assert.equal(JSON.parse(h.values.get('roquetify:favorites')).length, 1);
    assert.match(h.element('library-backup-status').textContent, /restaurada.*Recarregue manualmente/);
    assert.doesNotMatch(h.element('library-backup-status').textContent, /falhou|recuperados/);
  }
});

test('closing preferences invalidates a late backup read without re-enabling restore', async () => {
  const h = harness();
  let release;
  h.element('library-backup-file').files = [{ text: () => new Promise((resolve) => { release = resolve; }) }];
  await h.element('library-backup-file').dispatch('change');
  const pending = h.element('library-backup-inspect').dispatch('click');
  await h.element('source-dialog').dispatch('close');
  release(backup);
  await pending;
  h.element('library-backup-ack').checked = true;
  await h.element('library-backup-ack').dispatch('change');
  assert.equal(h.element('library-backup-restore').disabled, true);
  assert.equal(h.writes(), 0);
});

test('changing the selected file invalidates an approved preview and malformed data never writes', async () => {
  const h = harness();
  h.element('library-backup-file').files = [{ text: async () => backup }];
  await h.element('library-backup-file').dispatch('change');
  await h.element('library-backup-inspect').dispatch('click');
  h.element('library-backup-ack').checked = true;
  await h.element('library-backup-ack').dispatch('change');
  assert.equal(h.element('library-backup-restore').disabled, false);
  h.element('library-backup-file').files = [{ text: async () => '{broken' }];
  await h.element('library-backup-file').dispatch('change');
  assert.equal(h.element('library-backup-restore').disabled, true);
  await h.element('library-backup-inspect').dispatch('click');
  assert.equal(h.element('library-backup-restore').disabled, true);
  assert.equal(h.writes(), 0);
});
