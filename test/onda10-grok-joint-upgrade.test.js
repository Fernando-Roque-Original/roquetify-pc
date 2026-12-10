import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePlaylistImport, parsePlaylistReference } from '../src/playlist-import.mjs';
import { createSpotifyAuth } from '../src/spotify-auth.mjs';
import { createRoquetifyServer } from '../server.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('Onda 10: Google Takeout CSV com Video Title / Channel Title / Playlist Title importa corretamente', () => {
  const csv = [
    'Playlist Title,Video ID,Video Title,Channel Title',
    'Favoritas 2026,dQw4w9WgXcQ,Never Gonna Give You Up,Rick Astley',
    'Favoritas 2026,9bZkp7q19f0,GANGNAM STYLE,officialpsy',
  ].join('\r\n');
  const parsed = parsePlaylistImport(csv, { filename: 'takeout.csv' });
  assert.equal(parsed.name, 'Favoritas 2026');
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.tracks[0].videoId, 'dQw4w9WgXcQ');
  assert.equal(parsed.tracks[0].name, 'Never Gonna Give You Up');
  assert.equal(parsed.tracks[0].creator, 'Rick Astley');
  assert.equal(parsed.tracks[0].streamUrl, 'ytmusic:dQw4w9WgXcQ');
  assert.equal(parsed.tracks[0].fullOnly, true);
});

test('Onda 10: Google Takeout CSV com preâmbulo de metadados + somente Video ID importa faixas tocáveis e rejeita índice de playlists', () => {
  const takeoutPlaylist = [
    'Playlist ID,Channel ID,Time Created,Time Updated,Title,Description,Visibility',
    'PL1234567890,UCabc123,2026-01-01,2026-02-01,Treino Pesado,,Private',
    '',
    'Video ID,Playlist video creation timestamp',
    'dQw4w9WgXcQ,2026-01-02T10:00:00Z',
    '9bZkp7q19f0,2026-01-03T11:00:00Z',
  ].join('\n');
  const parsed = parsePlaylistImport(takeoutPlaylist, { filename: 'treino.csv' });
  assert.equal(parsed.name, 'Treino Pesado');
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.tracks[0].id, 'youtube:dQw4w9WgXcQ');
  assert.equal(parsed.tracks[0].streamUrl, 'ytmusic:dQw4w9WgXcQ');
  assert.equal(parsed.tracks[0].playbackType, 'audio');

  const playlistsIndex = [
    'Playlist ID,Channel ID,Title,Visibility',
    'PL1234567890,UCabc123,Treino Pesado,Private',
  ].join('\n');
  assert.throws(
    () => parsePlaylistImport(playlistsIndex, { filename: 'playlists.csv' }),
    /índice de playlists do Google Takeout/i
  );
});

test('Onda 10: M3U/M3U8 importa #EXTINF, links YouTube seguros e nunca vaza caminhos locais de disco', () => {
  const m3u = [
    '#EXTM3U',
    '#PLAYLIST:Sessão Noturna',
    '#EXTINF:213,Filipe Ret - Invicto',
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=tracking',
    '#EXTINF:195,Charlie Brown Jr. - Só Os Loucos Sabem',
    'C:\\Users\\segredo\\Music\\Charlie Brown Jr. - Só Os Loucos Sabem.mp3',
    'https://youtu.be/9bZkp7q19f0?t=30',
  ].join('\n');
  const parsed = parsePlaylistImport(m3u, { filename: 'noite.m3u8' });
  assert.equal(parsed.name, 'Sessão Noturna');
  assert.equal(parsed.tracks.length, 3);
  assert.equal(parsed.tracks[0].creator, 'Filipe Ret');
  assert.equal(parsed.tracks[0].name, 'Invicto');
  assert.equal(parsed.tracks[0].durationSeconds, 213);
  assert.equal(parsed.tracks[0].videoId, 'dQw4w9WgXcQ');
  assert.equal(parsed.tracks[0].streamUrl, 'ytmusic:dQw4w9WgXcQ');
  assert.equal(parsed.tracks[1].creator, 'Charlie Brown Jr.');
  assert.equal(parsed.tracks[1].name, 'Só Os Loucos Sabem');
  assert.equal(parsed.tracks[1].externalUrl, '');
  assert.doesNotMatch(JSON.stringify(parsed), /C:\\Users|segredo/i);
  assert.equal(parsed.tracks[2].videoId, '9bZkp7q19f0');
});

test('Onda 10: parsePlaylistReference aceita m.youtube.com/playlist e canonicaliza para www.youtube.com', () => {
  const ref = parsePlaylistReference('https://m.youtube.com/playlist?list=PLabc_123-xyz&si=mobile');
  assert.deepEqual(ref, {
    provider: 'youtube',
    id: 'PLabc_123-xyz',
    url: 'https://www.youtube.com/playlist?list=PLabc_123-xyz',
  });
});

test('Onda 10: UI, temas claros, tema escuro soft, alvos 44px e armadilha de foco da Vitrine estão íntegros', async () => {
  const [themeCss, mobileCss, vitrineJs, indexHtml] = await Promise.all([
    readFile(join(APP, 'src', 'theme.css'), 'utf8'),
    readFile(join(APP, 'mobile.css'), 'utf8'),
    readFile(join(APP, 'src', 'vitrine.mjs'), 'utf8'),
    readFile(join(APP, 'index.html'), 'utf8'),
  ]);

  // Temas claros paper e mint incluídos no bloco de tinta do dock/topbar
  assert.match(themeCss, /html\[data-theme="paper"\] \.player-dock/);
  assert.match(themeCss, /html\[data-theme="mint"\] \.player-dock/);

  // Tema escuro soft removido da Seção 24.2-24.4 de superfícies claras
  const secao24 = themeCss.slice(themeCss.indexOf('/* 24.2'));
  assert.doesNotMatch(secao24, /html\[data-theme="soft"\]/);

  // Alvos 44x44 em letras e botão remover da fila
  assert.match(themeCss, /\.lyrics-panel header button \{[\s\S]*?width:\s*44px;\s*\r?\n\s*height:\s*44px;/);
  assert.match(themeCss, /\.queue-item > button \{[\s\S]*?width:\s*44px;\s*\r?\n\s*height:\s*44px;/);

  // Mobile dock respeita var(--black) e var(--text) nos temas claros
  assert.match(mobileCss, /background:\s*var\(--black\)\s*!important;\s*\r?\n\s*color:\s*var\(--text\)\s*!important;/);
  assert.doesNotMatch(mobileCss, /background:\s*var\(--surface-alt,\s*#1f1f1f\)\s*!important;/);

  // Vitrine FOCAVEIS exclui button[tabindex="-1"] e aria-hidden="true"
  assert.match(vitrineJs, /button:not\(\[disabled\]\):not\(\[hidden\]\):not\(\[tabindex="-1"\]\)/);
  assert.match(vitrineJs, /getAttribute\("aria-hidden"\)\s*!==\s*"true"/);

  // #playlist-import-file aceita .m3u/.m3u8 sem usar '/*'
  const inputMatch = indexHtml.match(/<input id="playlist-import-file"[^>]*>/);
  assert.ok(inputMatch);
  assert.match(inputMatch[0], /\.m3u,\.m3u8/);
  assert.doesNotMatch(inputMatch[0], /\/\*/);
});

test('Onda 10: /api/playlist-import anexa cookie de sessão Spotify em localhost:<port> além de 127.0.0.1', async () => {
  let usedToken;
  const server = createRoquetifyServer({
    spotifyAuth: createSpotifyAuth({
      clientId: 'b'.repeat(32),
      fetchImpl: async () => Response.json({ access_token: 'LOCALHOST-TOKEN', refresh_token: 'R', expires_in: 3600 }),
    }),
    playlistImporter: async (options) => {
      usedToken = options.accessToken;
      return { name: 'Localhost Fixture', tracks: [], warnings: [] };
    },
  });
  await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
  const port = server.address().port;
  const ipOrigin = `http://127.0.0.1:${port}`;
  try {
    const started = await fetch(`${ipOrigin}/api/spotify/auth/start`, {
      method: 'POST',
      headers: { origin: ipOrigin, 'content-type': 'application/json' },
      body: '{}',
    });
    const pendingCookie = started.headers.get('set-cookie').split(';')[0];
    const startData = await started.json();
    const state = new URL(startData.url).searchParams.get('state');
    const cb = await fetch(`${ipOrigin}/api/spotify/callback?state=${encodeURIComponent(state)}&code=abc`, {
      redirect: 'manual',
      headers: { cookie: pendingCookie },
    });
    const sessionCookie = cb.headers.get('set-cookie').split(';')[0];

    const imported = await fetch(`http://localhost:${port}/api/playlist-import`, {
      method: 'POST',
      headers: {
        origin: `http://localhost:${port}`,
        'content-type': 'application/json',
        cookie: sessionCookie,
      },
      body: JSON.stringify({ provider: 'spotify', id: 'a'.repeat(22) }),
    });
    assert.equal(imported.status, 200);
    assert.equal(usedToken, 'LOCALHOST-TOKEN');
  } finally {
    server.closeAllConnections();
    await new Promise((resolveClose) => server.close(resolveClose));
  }
});
