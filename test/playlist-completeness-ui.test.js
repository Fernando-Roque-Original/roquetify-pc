import test from 'node:test';
import assert from 'node:assert/strict';
import { setupQoL } from '../src/qol-ui.mjs';
import { exportPlaylistData } from '../src/playlist-import.mjs';

function harness(t, response, initial = [], { failWrites = () => false } = {}) {
  const savedGlobals = new Map(['document', 'localStorage', 'location', 'fetch'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  t.after(() => { for (const [key, descriptor] of savedGlobals) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key]; } });
  const elements = new Map();
  function element(id) {
    if (!elements.has(id)) {
      const listeners = new Map();
      elements.set(id, { value: '', textContent: '', files: [], disabled: false, checked: false, children: [], open: false,
        addEventListener: (event, fn) => listeners.set(event, fn), dispatch: event => listeners.get(event)?.(),
        removeAttribute() {}, setAttribute() {}, focus() {}, showModal() { this.open = true; },
        close() { this.open = false; return this.dispatch('close'); },
        append(...children) { this.children.push(...children); }, replaceChildren(...children) { this.children = children; } });
    }
    return elements.get(id);
  }
  const storage = new Map();
  globalThis.document = { getElementById: element, createElement: tag => element(Symbol(tag)) };
  globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
  globalThis.location = { origin: 'http://127.0.0.1:1234', href: 'http://127.0.0.1:1234/' };
  globalThis.fetch = async url => Response.json(url === '/api/playlist-import' ? response() : { connected: true });
  let library = initial, writes = 0;
  setupQoL({ getLibrary: () => library, saveLibrary: next => { if (failWrites()) throw Error('Armazenamento indisponível.'); library = next; writes++; }, newPlaylist: nome => ({ id: 'new', nome }), navigatePlaylist() {}, currentPlaylist: () => library[0], youtubeKey: () => '', notify() {} });
  return { element, library: () => library, writes: () => writes };
}

test('link preview displays verified occurrence counts and saves evidence for acknowledged synchronization', async t => {
  let tracks = [{ id: 'A', name: 'A', creator: 'Artist' }, { id: 'B', name: 'Blocked', unavailable: true }, { id: 'A', name: 'A', creator: 'Artist' }];
  const response = () => ({ name: 'List', tracks, warnings: [], importCompleteness: { status: 'complete', receivedCount: tracks.length, sourceCount: tracks.length, evidence: 'spotify-snapshot' } });
  const h = harness(t, response);
  h.element('playlist-import-input').value = 'https://open.spotify.com/playlist/' + 'a'.repeat(22);
  await h.element('playlist-import-inspect').dispatch('click');
  assert.match(h.element('playlist-import-status').textContent, /completude confirmada.*3 de 3/i);
  await h.element('playlist-import-confirm').dispatch('click');
  assert.deepEqual(h.library()[0].importCompleteness, response().importCompleteness);
  tracks = tracks.slice(0, 2);
  await h.element('playlist-import-inspect').dispatch('click');
  assert.equal(h.element('playlist-import-confirm').disabled, true);
  h.element('playlist-sync-ack').checked = true;
  await h.element('playlist-sync-ack').dispatch('change');
  await h.element('playlist-import-confirm').dispatch('click');
  assert.equal(h.writes(), 2);
  assert.equal(h.library()[0].faixas.length, 2);
  assert.equal(h.library()[0].importCompleteness.receivedCount, 2);
});

test('unknown and partial previews remain importable but their exported origin cannot become a replacement', async t => {
  let status = 'unknown';
  const tracks = [{ id: 'A', name: 'A', creator: 'Artist' }];
  const h = harness(t, () => ({ name: 'Limited', tracks, warnings: [], importCompleteness: { status, receivedCount: 1, sourceCount: status === 'partial' ? 4 : null, evidence: status === 'partial' ? 'provider-pagination' : 'public-embed' } }));
  for (const kind of ['unknown', 'partial']) {
    status = kind;
    const id = kind === 'unknown' ? 'a'.repeat(22) : 'b'.repeat(22);
    h.element('playlist-import-input').value = 'https://open.spotify.com/playlist/' + id;
    h.element('playlist-import-file').files = [];
    await h.element('playlist-import-inspect').dispatch('click');
    assert.match(h.element('playlist-import-status').textContent, kind === 'unknown' ? /completude desconhecida/i : /importação parcial.*1 de 4/i);
    assert.equal(h.element('playlist-import-confirm').disabled, false);
    await h.element('playlist-import-confirm').dispatch('click');
    const saved = h.library().at(-1), writes = h.writes();
    assert.equal(saved.importCompleteness.status, kind);
    const portable = exportPlaylistData(saved);
    h.element('playlist-import-file').files = [{ name: 'export.json', text: async () => portable }];
    await h.element('playlist-import-inspect').dispatch('click');
    assert.match(h.element('playlist-import-status').textContent, /complet/i);
    assert.equal(h.element('playlist-import-confirm').disabled, false, 'file remains importable as a separate copy');
    assert.match(h.element('playlist-import-status').textContent, /declarada.*n[aã]o revalidada/i);
    assert.equal(h.element('playlist-sync-ack-group').hidden, true);
    h.element('playlist-sync-ack').checked = true;
    await h.element('playlist-sync-ack').dispatch('change');
    assert.equal(h.element('playlist-import-confirm').disabled, false, 'acknowledgement cannot turn a file into remote sync');
    const originalBeforeCopy = JSON.stringify(saved);
    const libraryBeforeCopy = JSON.stringify(h.library());
    await h.element('playlist-import-confirm').dispatch('click');
    assert.equal(h.writes(), writes + 1);
    assert.equal(JSON.stringify(saved), originalBeforeCopy);
    assert.equal(JSON.stringify(h.library().slice(0, -1)), libraryBeforeCopy);
    assert.equal(h.library().at(-1).importCompleteness.status, kind);
  }
});

test('limited remote preview preserves the existing playlist without prescribing Spotify connection', async t => {
  const origin = { url: 'https://open.spotify.com/playlist/' + 'a'.repeat(22) };
  const original = { id: 'keep', nome: 'Keep', origin, faixas: [{ id: 'A', name: 'A' }, { id: 'B', name: 'B' }] };
  const h = harness(t, () => ({ name: 'Public', tracks: [{ id: 'A', name: 'A' }],
    warnings: [{ code: 'PUBLIC_VIEW_NOT_COMPLETE', message: 'Public metadata only' }],
    importCompleteness: { status: 'unknown', receivedCount: 1, sourceCount: null, evidence: 'public-embed' }
  }), [original]);
  h.element('playlist-import-input').value = origin.url;
  await h.element('playlist-import-inspect').dispatch('click');
  const message = h.element('playlist-import-status').textContent;
  assert.match(message, /completude.*não.*comprovada/i);
  assert.match(message, /playlist atual foi preservada/i);
  assert.doesNotMatch(message, /conect|autoriza|token|chave|lista completa/i);
  assert.equal(h.element('playlist-import-confirm').disabled, true);
  assert.equal(h.writes(), 0);
  assert.deepEqual(h.library(), [original]);
});

test('failed storage requires a fresh preview and can recover after storage is available', async t => {
  const origin = { url: 'https://open.spotify.com/playlist/' + 'a'.repeat(22) };
  const original = { id: 'kept', nome: 'Keep', origin, faixas: [{ id: 'A', name: 'A' }] };
  let blocked = true;
  const h = harness(t, () => ({ tracks: [{ id: 'B', name: 'B' }],
    importCompleteness: { status: 'complete', receivedCount: 1, sourceCount: 1, evidence: 'spotify-snapshot' }
  }), [original], { failWrites: () => blocked });
  const inspectAndConfirm = async () => {
    h.element('playlist-import-input').value = origin.url;
    await h.element('playlist-import-inspect').dispatch('click');
    h.element('playlist-sync-ack').checked = true;
    await h.element('playlist-sync-ack').dispatch('change');
    await h.element('playlist-import-confirm').dispatch('click');
  };
  await inspectAndConfirm();
  assert.equal(h.element('playlist-import-confirm').disabled, true);
  assert.match(h.element('playlist-import-status').textContent, /pr[eé]via novamente/i);
  assert.deepEqual(h.library(), [original]);
  assert.equal(h.writes(), 0);
  blocked = false;
  await inspectAndConfirm();
  assert.equal(h.writes(), 1);
  assert.deepEqual(h.library()[0].faixas.map(track => track.id), ['B']);
});

test('a provider incompleteness warning cannot be displayed as confirmed completeness', async t => {
  const h = harness(t, () => ({ tracks: [{ id: 'A', name: 'A' }],
    importCompleteness: { status: 'complete', receivedCount: 1, sourceCount: 1, evidence: 'spotify-snapshot' },
    warnings: [{ code: 'PUBLIC_VIEW_NOT_COMPLETE', message: 'Limited public view' }]
  }));
  h.element('playlist-import-input').value = 'https://open.spotify.com/playlist/' + 'a'.repeat(22);
  await h.element('playlist-import-inspect').dispatch('click');
  assert.doesNotMatch(h.element('playlist-import-status').textContent, /completude confirmada/i);
  assert.match(h.element('playlist-import-status').textContent, /completude.*n[aã]o.*comprovada/i);
  assert.equal(h.element('playlist-sync-ack-group').hidden, true);
});
