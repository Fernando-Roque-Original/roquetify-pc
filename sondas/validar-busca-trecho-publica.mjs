// Opt-in: consulta pública do exemplo do usuário; apenas metadados, sem reprodução/download.
import assert from 'node:assert/strict';
import { createRoquetifyServer } from '../server.mjs';
const server = createRoquetifyServer();
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const params = new URLSearchParams({ q: 'Tira a mão de mim, quero te soltar', category: 'tracks', limit: '8' });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/music-search?${params}`, {
    headers: { 'x-roquetify-youtube-key': '' }, signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  const first = data.items?.[0];
  console.log(JSON.stringify({ live: true, audioNotPlayed: true, status: response.status,
    discoveryScope: data.discoveryScope, top: data.items?.slice(0, 3).map(({ id, name, creator, durationSeconds, discoveryMethod }) =>
      ({ id, name, creator, durationSeconds, discoveryMethod })) }));
  assert.equal(response.status, 200);
  assert.match(first?.name ?? '', /^solto$/i);
  assert.match(first?.creator ?? '', /djonga/i);
  assert.ok(['lyrics-suggestion', 'lyrics-confirmed'].includes(first.discoveryMethod));
} finally {
  server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
