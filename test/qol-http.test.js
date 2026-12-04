import test from 'node:test';
import assert from 'node:assert/strict';
import { startRoquetifyServer, createRoquetifyServer } from '../server.mjs';

test('arquivos de diagnóstico e backend não são publicados pelo servidor estático', async (t) => {
  const { server, origin } = await startRoquetifyServer({ port: 0 });
  t.after(() => new Promise((resolve) => server.close(resolve)));
  for (const path of ['/server.mjs', '/sondas/README.md', '/src/app.js.bak-20261016-rodada16', '/package.json']) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
});

test('importação passa credenciais apenas ao adaptador sem devolvê-las', async (t) => {
  let captured;
  const server = createRoquetifyServer({ playlistImporter: async (input) => { captured = input; return { name: 'Minha lista', tracks: [], warnings: [] }; } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const response = await fetch(origin + '/api/playlist-import', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer fixture-secret' }, body: JSON.stringify({ provider: 'spotify', id: 'abcdefghijklmnopqrstuv' }) });
  assert.equal(response.status, 200);
  assert.equal(captured.accessToken, 'fixture-secret');
  assert.equal((await response.text()).includes('fixture-secret'), false);
  assert.equal((await fetch(origin + '/api/playlist-import')).status, 405);
});

test('importação rejeita origem externa e JSON inválido sem chamar provedor', async (t) => {
  let called = false;
  const server = createRoquetifyServer({ playlistImporter: async () => { called = true; } });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const endpoint = `http://127.0.0.1:${server.address().port}/api/playlist-import`;
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { origin: 'https://external.invalid', 'content-type': 'application/json' }, body: '{}' })).status, 403);
  assert.equal((await fetch(endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' })).status, 400);
  assert.equal(called, false);
});
