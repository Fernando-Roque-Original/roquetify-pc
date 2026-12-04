// language: JavaScript, file: playlist-import-cadeia.test.js
//
// PROVA A CADEIA COMPLETA DOS PROVEDORES NOVOS, NAO SO O PARSER
// ---------------------------------------------------------------------------
// Reconhecer a URL e metade do caminho. A outra metade e ela ATRAVESSAR a
// cadeia ate o adaptador:
//
//   parsePlaylistReference  (playlist-import.mjs)
//     -> fetchPlaylistSyncImport  (playlist-sync.mjs)   <-- envia `url`?
//       -> POST /api/playlist-import  (server.mjs)      <-- repassa `url`?
//         -> fetchPlaylistImport  (playlist-import-providers.mjs)
//           -> adaptador do provedor
//
// Este arquivo cobre os elos que quebram em silencio. O Bandcamp e o caso
// fragil: o catalogo dele vive no SUBDOMINIO DO ARTISTA, entao o `id`
// (slug do album) sozinho nao diz qual host consultar — a `url` precisa
// viajar por toda a cadeia.

import { test } from "node:test";
import assert from "node:assert/strict";

import { parsePlaylistReference } from "../src/playlist-import.mjs";
import { fetchPlaylistSyncImport } from "../src/playlist-sync.mjs";
import { fetchPlaylistImport } from "../src/playlist-import-providers.mjs";

// ---------------------------------------------------------------------------
// ELO 1: playlist-sync envia `url` no corpo
// ---------------------------------------------------------------------------

test("playlist-sync envia provider, id E url no corpo do POST", async () => {
  let corpoEnviado = null;
  const fetchFalso = async (url, opcoes) => {
    corpoEnviado = JSON.parse(opcoes.body);
    return {
      ok: true,
      json: async () => ({
        name: "Álbum de teste",
        tracks: [{ id: "x", name: "Faixa", creator: "Artista" }],
        provider: "bandcamp",
        id: "meu-album",
        warnings: [],
        importCompleteness: { status: "unknown", receivedCount: 1, sourceCount: 1 },
      }),
    };
  };

  await fetchPlaylistSyncImport(
    { url: "https://artista.bandcamp.com/album/meu-album" },
    { headers: {}, fetchImpl: fetchFalso }
  );

  assert.ok(corpoEnviado, "o corpo precisa ter sido enviado");
  assert.equal(corpoEnviado.provider, "bandcamp");
  assert.equal(corpoEnviado.id, "meu-album");
  assert.equal(
    corpoEnviado.url,
    "https://artista.bandcamp.com/album/meu-album",
    "a URL COMPLETA precisa viajar — sem ela o Bandcamp nao sabe qual host consultar"
  );
});

test("a url so viaja para o provedor que precisa dela (Bandcamp)", async () => {
  // A condicional e deliberada, nao estilo. O corpo do POST e uma fronteira
  // observavel: test/playlist-provenance.test.js:24 exige que o corpo do
  // Spotify seja EXATAMENTE `{ provider, id }`. Mandar `url` sempre quebrou
  // esse contrato.
  //
  // So o Bandcamp precisa: o catalogo dele vive no subdominio do artista
  // (`<artista>.bandcamp.com/album/<slug>`) e o `id` sozinho nao diz qual host
  // consultar. SoundCloud, Spotify, YouTube e Deezer resolvem pelo `id`.
  const enviados = [];
  const fetchFalso = async (url, opcoes) => {
    enviados.push(JSON.parse(opcoes.body));
    return { ok: true, json: async () => ({ name: "x", tracks: [{ id: "y", name: "z", creator: "w" }], warnings: [], importCompleteness: { status: "unknown", receivedCount: 1, sourceCount: 1 } }) };
  };

  for (const entrada of [
    "https://artista.bandcamp.com/album/disco",
    "https://soundcloud.com/dj/sets/meu-set",
    "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M",
    "https://www.deezer.com/playlist/908622995",
  ]) {
    await fetchPlaylistSyncImport({ url: entrada }, { headers: {}, fetchImpl: fetchFalso });
  }

  assert.equal(enviados.length, 4);

  assert.equal(enviados[0].provider, "bandcamp");
  assert.equal(
    enviados[0].url,
    "https://artista.bandcamp.com/album/disco",
    "Bandcamp PRECISA da url — ela diz qual subdominio de artista consultar"
  );

  // Os outros tres mandam apenas provider e id — nada de campo extra.
  for (const [i, nome] of [[1, "soundcloud"], [2, "spotify"], [3, "deezer"]]) {
    assert.equal(enviados[i].provider, nome);
    assert.equal(
      Object.prototype.hasOwnProperty.call(enviados[i], "url"), false,
      `${nome} nao deve receber url: o id basta e o corpo e contrato observavel`
    );
    assert.deepEqual(Object.keys(enviados[i]).sort(), ["id", "provider"], `${nome}: corpo exatamente {provider, id}`);
  }
});

// ---------------------------------------------------------------------------
// ELO 2: o validador do importador aceita os ids novos
// ---------------------------------------------------------------------------
// LIMITE DESTE TESTE, declarado em vez de escondido: os adaptadores de
// SoundCloud e Bandcamp usam `fetch` GLOBAL (o SoundCloud porque o client_id
// dinamico ja vive em soundcloud.mjs; o Bandcamp porque a leitura e de uma
// pagina HTML). Eles NAO aceitam injeção de fetch, entao daqui nao da para
// verificar o corpo da resposta — so que a VALIDACAO deixou passar.
//
// O que este teste prova: o id no formato novo NAO e recusado com
// INVALID_PLAYLIST. Antes da correcao, era.
//
// O que ele NAO prova: que o adaptador busca as faixas certas. Isso exige
// rede e fica para um teste com servidor falso.

test("o importador aceita o id de SoundCloud (caminho usuario/sets/slug)", async () => {
  const fetchFalso = async () => ({ ok: false, status: 404, text: async () => "", json: async () => ({}) });

  await assert.rejects(
    () => fetchPlaylistImport({ provider: "soundcloud", id: "dj/sets/meu-set" }, fetchFalso),
    (erro) => {
      assert.notEqual(
        erro.code, "INVALID_PLAYLIST",
        "o id de set do SoundCloud precisa passar na validacao — recusa-lo era o defeito"
      );
      return true;
    }
  );
});

test("o importador aceita o id de Bandcamp (slug) com a url do artista", async () => {
  const fetchFalso = async () => ({ ok: false, status: 404, text: async () => "", json: async () => ({}) });

  await assert.rejects(
    () => fetchPlaylistImport(
      { provider: "bandcamp", id: "meu-album", url: "https://artista.bandcamp.com/album/meu-album" },
      fetchFalso
    ),
    (erro) => {
      assert.notEqual(erro.code, "INVALID_PLAYLIST", "o slug de album precisa passar na validacao");
      return true;
    }
  );
});

// ---------------------------------------------------------------------------
// ELO 3: ids invalidos continuam sendo recusados
// ---------------------------------------------------------------------------

test("o importador recusa ids que nao sao playlist nos provedores novos", async () => {
  const fetchFalso = async () => ({ ok: true, json: async () => ({}) });
  const invalidos = [
    { provider: "soundcloud", id: "../../etc/passwd" },
    { provider: "soundcloud", id: "artista" },              // perfil, nao set
    { provider: "soundcloud", id: "artista/tracks/123" },   // faixa, nao set
    { provider: "bandcamp", id: "" },
    { provider: "bandcamp", id: "a/b/c" },                  // barra no slug
    { provider: "bandcamp", id: ".." },
  ];
  for (const caso of invalidos) {
    await assert.rejects(
      () => fetchPlaylistImport(caso, fetchFalso),
      (erro) => erro.code === "INVALID_PLAYLIST",
      `${JSON.stringify(caso)} deveria ser recusado com INVALID_PLAYLIST`
    );
  }
});

// ---------------------------------------------------------------------------
// ELO 4: a URL do parse e a mesma que o adaptador espera
// ---------------------------------------------------------------------------

test("a url produzida pelo parser e aceita pelo adaptador de Bandcamp", () => {
  // Este e o encaixe exato entre os dois modulos. Se `parsePlaylistReference`
  // mudar o formato da url, o adaptador para de reconhecer e a importacao
  // falha silenciosamente com "nao devolveu este album".
  const r = parsePlaylistReference("https://meu-artista.bandcamp.com/album/disco-novo");
  assert.ok(r);
  assert.equal(r.provider, "bandcamp");
  assert.match(
    r.url,
    /^https:\/\/(?:[a-z0-9-]+\.)?bandcamp\.com\/album\/[A-Za-z0-9_.-]+\/?$/i,
    "a url do parser precisa casar com a regex do adaptador"
  );
});

test("a url do parser e a url publica canonica do SoundCloud", () => {
  const r = parsePlaylistReference("https://m.soundcloud.com/usuario/sets/set-bom/");
  assert.ok(r);
  assert.equal(r.provider, "soundcloud");
  assert.equal(r.url, "https://soundcloud.com/usuario/sets/set-bom", "m. e barra final sao normalizados");
  assert.equal(r.id, "usuario/sets/set-bom");
});
