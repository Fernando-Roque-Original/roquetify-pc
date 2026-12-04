// language: JavaScript, file: playlist-import-novos-provedores.test.js
//
// REGRESSAO DA QUEIXA "falta poder adicionar playlist para poder tocar"
// ---------------------------------------------------------------------------
// A importacao JA funcionava para Spotify, YouTube e Deezer — cadeia completa
// verificada (index.html -> qol-ui -> playlist-sync -> server.mjs ->
// playlist-import-providers -> PLAYLISTS_KEY -> playTrack).
//
// O que NAO existia: SoundCloud e Bandcamp. Quem colava um link de set do
// SoundCloud recebia "Use um link de playlist do YouTube, Spotify ou Deezer"
// e concluia, com razao, que faltava poder adicionar playlist.
//
// Este arquivo trava o reconhecimento das URLs novas E — igualmente importante
// — recusa as que NAO sao playlist.

import { test } from "node:test";
import assert from "node:assert/strict";

import { parsePlaylistReference } from "../src/playlist-import.mjs";

// ---------------------------------------------------------------------------
// SOUNDCLOUD — /sets/
// ---------------------------------------------------------------------------

test("SoundCloud: reconhece um set", () => {
  const r = parsePlaylistReference("https://soundcloud.com/artista/sets/minha-playlist");
  assert.ok(r, "deveria reconhecer");
  assert.equal(r.provider, "soundcloud");
  assert.equal(r.id, "artista/sets/minha-playlist");
  assert.equal(r.url, "https://soundcloud.com/artista/sets/minha-playlist");
});

test("SoundCloud: aceita subdominio m., barra final e slug com hifen/ponto", () => {
  for (const entrada of [
    "https://m.soundcloud.com/user/sets/set-2024",
    "https://www.soundcloud.com/dj_nome/sets/live.set.final",
    "https://soundcloud.com/user/sets/abc/",
  ]) {
    const r = parsePlaylistReference(entrada);
    assert.ok(r, `deveria reconhecer ${entrada}`);
    assert.equal(r.provider, "soundcloud");
  }
});

test("SoundCloud: NAO aceita faixa isolada nem perfil", () => {
  // `/artista/faixa` e UMA faixa; `/artista` e um perfil. Nenhum dos dois e
  // uma playlist, e importar como se fosse seria enganar o usuario.
  for (const entrada of [
    "https://soundcloud.com/artista/minha-faixa",
    "https://soundcloud.com/artista",
    "https://soundcloud.com/artista/likes",
  ]) {
    assert.equal(parsePlaylistReference(entrada), null, `NAO deveria aceitar ${entrada}`);
  }
});

// ---------------------------------------------------------------------------
// BANDCAMP — /album/
// ---------------------------------------------------------------------------

test("Bandcamp: reconhece album no dominio principal e no subdominio do artista", () => {
  const a = parsePlaylistReference("https://bandcamp.com/album/meu-album");
  assert.ok(a);
  assert.equal(a.provider, "bandcamp");
  assert.equal(a.id, "meu-album");

  const b = parsePlaylistReference("https://artista.bandcamp.com/album/outro-album");
  assert.ok(b, "o subdominio do artista e o formato mais comum");
  assert.equal(b.provider, "bandcamp");
  assert.equal(b.id, "outro-album");
  assert.equal(b.url, "https://artista.bandcamp.com/album/outro-album");
});

test("Bandcamp: NAO aceita faixa isolada", () => {
  // `/track/<slug>` e UMA musica. Importar como "playlist de uma faixa" nao e
  // o que o usuario pediu.
  for (const entrada of [
    "https://artista.bandcamp.com/track/uma-musica",
    "https://bandcamp.com/track/x",
    "https://artista.bandcamp.com/music",
  ]) {
    assert.equal(parsePlaylistReference(entrada), null, `NAO deveria aceitar ${entrada}`);
  }
});

// ---------------------------------------------------------------------------
// FRONTEIRA — os provedores antigos NAO podem regredir
// ---------------------------------------------------------------------------

test("Spotify, YouTube e Deezer continuam funcionando", () => {
  const sp = parsePlaylistReference("https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(sp?.provider, "spotify");
  assert.equal(sp?.id, "37i9dQZF1DXcBWIGoYBM5M");

  const spUri = parsePlaylistReference("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(spUri?.provider, "spotify");

  const yt = parsePlaylistReference("https://music.youtube.com/playlist?list=PLabc123_-");
  assert.equal(yt?.provider, "youtube");
  assert.equal(yt?.id, "PLabc123_-");

  const dz = parsePlaylistReference("https://www.deezer.com/playlist/908622995");
  assert.equal(dz?.provider, "deezer");
  assert.equal(dz?.id, "908622995");
});

test("o YouTube continua recusando link de video (nao e playlist)", () => {
  assert.equal(parsePlaylistReference("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), null);
});

// ---------------------------------------------------------------------------
// SEGURANCA — as mesmas guardas dos provedores antigos
// ---------------------------------------------------------------------------

test("recusa http, credenciais embutidas e porta", () => {
  // A guarda existe antes dos provedores novos e continua valendo para eles.
  for (const entrada of [
    "http://soundcloud.com/a/sets/b",
    "https://user:senha@soundcloud.com/a/sets/b",
    "https://soundcloud.com:8443/a/sets/b",
    "http://artista.bandcamp.com/album/x",
    "https://user:senha@bandcamp.com/album/x",
  ]) {
    assert.equal(parsePlaylistReference(entrada), null, `NAO deveria aceitar ${entrada}`);
  }
});

test("recusa entrada vazia, lixo e dominio parecido", () => {
  for (const entrada of [
    "",
    null,
    undefined,
    "nao e url",
    "https://soundcloud.com.evil.test/a/sets/b",
    "https://fakebandcamp.com/album/x",
    "javascript:alert(1)",
  ]) {
    assert.equal(parsePlaylistReference(entrada), null, `NAO deveria aceitar ${JSON.stringify(entrada)}`);
  }
});
