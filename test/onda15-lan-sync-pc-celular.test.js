import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createLanSyncManager,
  gerarQrSvg,
  mesclarBibliotecas,
  renderizarPaginaHtmlPareamento,
  validarUrlLanPrivada,
} from '../src/lan-sync.mjs';

const APP_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('Onda 15 LAN Sync: validarUrlLanPrivada aceita IP:porta sem http:// e URL completa de QR', () => {
  const semEsquema = validarUrlLanPrivada('192.168.1.25:54321');
  assert.equal(semEsquema.origin, 'http://192.168.1.25:54321');
  assert.equal(semEsquema.hostname, '192.168.1.25');
  assert.equal(semEsquema.port, 54321);

  const qrCompleto = validarUrlLanPrivada('http://192.168.1.25:54321/sync?pin=654321&t=abcdef123456');
  assert.equal(qrCompleto.origin, 'http://192.168.1.25:54321');
  assert.equal(qrCompleto.pinFromUrl, '654321');
  assert.equal(qrCompleto.tokenFromUrl, 'abcdef123456');

  const qrSemEsquema = validarUrlLanPrivada('10.0.0.15:48000/sync?pin=112233&t=deadbeef');
  assert.equal(qrSemEsquema.origin, 'http://10.0.0.15:48000');
  assert.equal(qrSemEsquema.pinFromUrl, '112233');
  assert.equal(qrSemEsquema.tokenFromUrl, 'deadbeef');

  assert.throws(() => validarUrlLanPrivada('https://192.168.1.25:54321'), /HTTP/i);
  assert.throws(() => validarUrlLanPrivada('http://8.8.8.8:54321'), /rede privada/i);
  assert.throws(() => validarUrlLanPrivada('http://user:pass@192.168.1.25:54321'), /HTTP/i);
});

test('Onda 15 LAN Sync: handshake bidirecional real entre Host e Cliente + página HTML de câmera QR', async () => {
  const host = createLanSyncManager({
    bindHost: '127.0.0.1',
    detectIp: () => '127.0.0.1',
  });
  const client = createLanSyncManager({
    bindHost: '127.0.0.1',
    detectIp: () => '127.0.0.1',
  });

  try {
    const started = await host.start({
      snapshot: {
        playlists: [{ id: 'pl-pc', name: 'PC Rock', tracks: [{ id: 't1', name: 'Faixa PC', accessToken: 'segredo-pc' }] }],
        favorites: [{ id: 'f1', name: 'Curtida PC' }],
        folders: [{ id: 'dir1', nome: 'Geral', playlistIds: ['pl-pc'] }],
        history: [{ id: 'h1', name: 'Recente PC', playedAt: 1000 }],
      },
    });
    assert.equal(started.ok, true);
    assert.equal(started.active, true);
    assert.match(started.pin, /^\d{6}$/);
    assert.ok(started.qrSvg.startsWith('<svg'));
    assert.ok(started.syncUrl.includes(`/sync?pin=${started.pin}&t=${started.token}`));

    // 1. Navegador abrindo QR (Accept: text/html) recebe card HTML de pareamento, não JSON bruto
    const htmlResp = await fetch(started.syncUrl, {
      headers: { accept: 'text/html,application/xhtml+xml' },
    });
    assert.equal(htmlResp.status, 200);
    assert.match(htmlResp.headers.get('content-type') || '', /text\/html/i);
    const htmlBody = await htmlResp.text();
    assert.ok(htmlBody.includes('Roquetify — Pareamento Wi-Fi'));
    assert.ok(htmlBody.includes(started.pin));
    assert.ok(htmlBody.includes('copy-btn'));

    // 2. Cliente API (Accept: application/json) recebe snapshot JSON puro sem tokens
    const jsonResp = await fetch(started.syncUrl, {
      headers: { accept: 'application/json' },
    });
    assert.equal(jsonResp.status, 200);
    const jsonData = await jsonResp.json();
    assert.equal(jsonData.ok, true);
    assert.equal(jsonData.snapshot.playlists.length, 1);
    assert.equal(jsonData.snapshot.playlists[0].tracks[0].accessToken, undefined);

    // 3. Cliente faz pull passando IP:porta sem http:// + PIN; ambos Host e Cliente ficam com a união mesclada
    const bareAddr = `${started.ip}:${started.port}`;
    const pulled = await client.pull({
      url: bareAddr,
      pin: started.pin,
      snapshot: {
        playlists: [
          { id: 'pl-pc', name: 'PC Rock', tracks: [{ id: 't2', name: 'Faixa Celular', refreshToken: 'segredo-cel' }] },
          { id: 'pl-cel', name: 'Celular Treino', tracks: [{ id: 't3', name: 'Faixa 3' }] },
        ],
        favorites: [{ id: 'f2', name: 'Curtida Celular' }],
        folders: [{ id: 'dir1', nome: 'Geral', playlistIds: ['pl-cel'] }],
        history: [{ id: 'h2', name: 'Recente Celular', playedAt: 2000 }],
      },
    });

    assert.equal(pulled.ok, true);
    assert.equal(pulled.merged.playlists.length, 2);
    assert.equal(pulled.merged.playlists.find((p) => p.id === 'pl-pc').tracks.length, 2);
    assert.equal(pulled.merged.favorites.length, 2);
    assert.equal(pulled.merged.folders[0].playlistIds.length, 2);
    assert.equal(pulled.merged.history[0].id, 'h2');

    // Host status reflete syncCount=1 e merged atualizado (para o polling do app.js atualizar o Host!)
    const hostSt = host.status();
    assert.equal(hostSt.active, true);
    assert.equal(hostSt.syncCount, 1);
    assert.equal(hostSt.merged.playlists.length, 2);
    assert.equal(hostSt.merged.favorites.length, 2);
    const mergedTrack2 = hostSt.merged.playlists.find((p) => p.id === 'pl-pc').tracks.find((t) => t.id === 't2');
    assert.equal(mergedTrack2.refreshToken, undefined);

    // 4. Também aceita colar o link completo do QR sem preencher campo pin separado
    const pulledViaQr = await client.pull({
      url: started.syncUrl,
      pin: '',
      snapshot: { favorites: [{ id: 'f3', name: 'Terceira' }] },
    });
    assert.equal(pulledViaQr.ok, true);
    assert.equal(pulledViaQr.merged.favorites.length, 3);
    assert.equal(host.status().syncCount, 2);
  } finally {
    await host.stop();
    await client.stop();
  }
});

test('Onda 15 LAN Sync: UI index.html, app.js e sw.js sincronizados e seguros', async () => {
  const html = await readFile(resolve(APP_ROOT, 'index.html'), 'utf8');
  const app = await readFile(resolve(APP_ROOT, 'src/app.js'), 'utf8');
  const sw = await readFile(resolve(APP_ROOT, 'sw.js'), 'utf8');

  assert.ok(html.includes('id="lan-sync-copy-btn"'));
  const htmlAppVer = html.match(/\.\/src\/app\.js\?v=(\d+)/)?.[1];
  const swAppVer = sw.match(/\.\/src\/app\.js\?v=(\d+)/)?.[1];
  assert.ok(htmlAppVer && Number(htmlAppVer) >= 197);
  assert.equal(swAppVer, htmlAppVer);
  assert.ok(app.includes('sincronizarEstadoHostLan'));
  assert.ok(app.includes('extrairPinDeTextoLan'));
  assert.ok(renderizarPaginaHtmlPareamento({ url: 'http://127.0.0.1:1', syncUrl: 'http://127.0.0.1:1/sync?pin=123456', pin: '123456', remainingSeconds: 300 }).includes('123456'));
  assert.ok(gerarQrSvg('http://192.168.1.10:54321/sync?pin=123456&t=abcdef0123456789abcdef01').includes('<svg'));
  assert.equal(mesclarBibliotecas({ favorites: [{ id: 'a' }] }, { favorites: [{ id: 'b' }] }).favorites.length, 2);
});
