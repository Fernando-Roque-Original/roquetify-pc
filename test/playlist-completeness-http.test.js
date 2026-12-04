import test from 'node:test';
import assert from 'node:assert/strict';
import { createRoquetifyServer } from '../server.mjs';

test('playlist HTTP contract preserves sanitized completeness and defaults legacy adapters to unknown', async () => {
  let completeness = { status: 'complete', receivedCount: 1, sourceCount: 1, evidence: 'provider-pagination', accessToken: 'must-not-be-returned' };
  const server = createRoquetifyServer({ playlistImporter: async () => ({ name: 'List', tracks: [{ id: 'A', name: 'A' }], warnings: [], importCompleteness: completeness }) });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  try {
    const request = () => fetch(`http://127.0.0.1:${server.address().port}/api/playlist-import`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ provider: 'deezer', id: '123' })
    });
    const response = await request();
    assert.equal(response.status, 200);
    const data = await response.json();
    assert.deepEqual(data.importCompleteness, { status: 'complete', receivedCount: 1, sourceCount: 1, evidence: 'provider-pagination' });
    assert.doesNotMatch(JSON.stringify(data), /must-not-be-returned/);
    completeness = undefined;
    assert.equal((await (await request()).json()).importCompleteness.status, 'unknown');
  } finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
});
