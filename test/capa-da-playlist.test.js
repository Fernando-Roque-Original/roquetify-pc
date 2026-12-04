/**
 * A CAPA DA PLAYLIST — o defeito que o operador relatou, travado como teste.
 *
 * ===========================================================================
 * O QUE ELE DISSE
 * ===========================================================================
 *
 *     "a capa da playlist 'Piratas Ninjas e Saiyadins Gangsters' (145 faixas)
 *      tem capa no cabecalho, mas as outras (TESTE, Musicas curtidas) nao
 *      tem a capa real"
 *
 *     "as capas ainda continuam genericas"
 *
 * ===========================================================================
 * A CAUSA, MEDIDA EM 21/10/2026
 * ===========================================================================
 * `sondas/medir-se-a-playlist-tem-capa.py` perguntou ao provedor:
 *
 *     a PLAYLIST no nivel de cima:
 *       id · importCompleteness · name · provider · tracks · warnings
 *       -> **NAO TEM CAPA**
 *
 *     as FAIXAS:
 *       **145 de 145 tem `artworkUrl`** — e 5 das 5 primeiras sao distintas
 *
 * > *A playlist nunca teve capa; as faixas sempre tiveram.*
 * > **E o `playlistDeImport` descartava as capas ao montar a lista.**
 *
 * *O `app.js:1977` derivava na hora (`faixas.find(f => f.artworkUrl)`), o que
 * funcionava enquanto as faixas estivessem ali — e **nao sobrevivia ao backup**,
 * porque a playlist nunca **guardou** qual e a capa dela.*
 *
 * ===========================================================================
 * E POR QUE **NAO** USAMOS O MOSAICO DO SPOTIFY
 * ===========================================================================
 * *O Spotify monta `mosaic.scdn.co/300/<h1><h2><h3><h4>` com as capas das quatro
 * primeiras faixas — e nos temos as quatro.*
 *
 * **Mas seria uma dependencia nova num host de terceiro**, e o pedido do
 * operador e o oposto:
 *
 *     "nosso objetivo e nao depender de algo que provavelmente pode quebrar
 *      no futuro"
 *
 * **Entao a capa e a da PRIMEIRA FAIXA que tem uma** — *o mesmo host que o app
 * ja usa para capa de faixa.* **Zero dependencia nova.**
 */

import test from "node:test";
import assert from "node:assert/strict";
import { capaDaPlaylist, playlistDeImport, sanearPlaylists } from "../src/playlists.mjs";

const CAPA_A = "https://i.scdn.co/image/aaaa";
const CAPA_B = "https://i.scdn.co/image/bbbb";

const importado = (faixas) => ({
  name: "Piratas Ninjas e Saiyadins Gangsters",
  tracks: faixas,
});

// ============================================================================
// A FUNCAO PURA
// ============================================================================

test("CAPA: a primeira faixa COM capa e a capa da playlist", () => {
  // A ordem importa: se a primeira nao tem, a segunda vale. E o caso real —
  // uma faixa importada de uma fonte sem capa nao pode apagar a capa da lista.
  assert.equal(capaDaPlaylist({ faixas: [{ name: "a" }, { artworkUrl: CAPA_B }] }), CAPA_B);
});

test("CAPA: a primeira VENCE, e nao a ultima", () => {
  const faixas = [{ artworkUrl: CAPA_A }, { artworkUrl: CAPA_B }];
  assert.equal(capaDaPlaylist({ faixas }), CAPA_A);
});

test("CAPA: playlist sem faixa com capa devolve vazio, e nao undefined", () => {
  // **O vazio e deliberado:** e ele que faz o campo NAO entrar no objeto
  // (a guarda do `library-backup`, logo abaixo).
  assert.equal(capaDaPlaylist({ faixas: [{ name: "sem capa" }] }), "");
  assert.equal(capaDaPlaylist({ faixas: [] }), "");
  assert.equal(capaDaPlaylist({}), "");
  assert.equal(capaDaPlaylist(null), "");
});

test("CAPA: capa vazia ou so espaco NAO conta como capa", () => {
  // Uma `artworkUrl: "   "` faria o `<img src="   ">` — uma imagem quebrada
  // na tela, que e pior que a inicial.
  assert.equal(capaDaPlaylist({ faixas: [{ artworkUrl: "" }, { artworkUrl: "   " }] }), "");
  assert.equal(capaDaPlaylist({ faixas: [{ artworkUrl: 42 }] }), "");
});

// ============================================================================
// A GUARDA DO BACKUP — a mesma regra do `origin`
// ============================================================================

test("CAPA: o campo so ENTRA quando ha capa — `undefined` faria o backup recusar", () => {
  // Este e o teste que protege a decisao do `origin`, aplicada a capa:
  // `{ artworkUrl: undefined }` FARIA o `library-backup.mjs` recusar o backup.
  // Nao e preciosismo: e o mesmo defeito, uma propriedade ao lado.
  const comCapa = playlistDeImport(importado([{ artworkUrl: CAPA_A }]), []);
  assert.equal(comCapa.artworkUrl, CAPA_A);

  const semCapa = playlistDeImport(importado([{ name: "sem capa" }]), []);
  assert.equal("artworkUrl" in semCapa, false);
  assert.equal(semCapa.artworkUrl, undefined);
});

test("CAPA: a playlist importada GUARDA a capa das faixas", () => {
  // O defeito original, em uma linha: as faixas tinham capa, e a lista nao.
  const faixas = [
    { id: "1", name: "Welcome To Jamrock", artworkUrl: CAPA_A },
    { id: "2", name: "It Was A Good Day", artworkUrl: CAPA_B },
  ];
  const playlist = playlistDeImport(importado(faixas), []);
  assert.equal(playlist.artworkUrl, CAPA_A);
  assert.equal(playlist.faixas.length, 2);
});

test("CAPA: o `origin` e a capa convivem, cada um com a sua guarda", () => {
  // As duas propriedades usam a MESMA regra: so entram quando existem.
  // Se uma delas for relaxada, este teste cai.
  const comAmbos = playlistDeImport(
    { ...importado([{ artworkUrl: CAPA_A }]), origin: { url: "https://open.spotify.com/playlist/x" } },
    [],
  );
  assert.equal(comAmbos.artworkUrl, CAPA_A);
  assert.equal(comAmbos.origin.url, "https://open.spotify.com/playlist/x");

  const semNenhum = playlistDeImport(importado([{ name: "a" }]), []);
  assert.equal("artworkUrl" in semNenhum, false);
  assert.equal("origin" in semNenhum, false);
});

// ============================================================================
// O SANEADOR — o lugar onde o campo morria
// ============================================================================

test("CAPA: o saneador NAO descarta a capa (o defeito, travado)", () => {
  // **ESTE E O TESTE DO DEFEITO REAL.** O `sanearPlaylists` RECONSTROI cada
  // playlist campo por campo, e tudo o que ele nao listar e descartado em
  // silencio — o dado esta no `localStorage`, sai da leitura, e nao chega a tela.
  //
  // Medido em 21/10/2026, nesta ordem:
  //   1. o `localStorage` tinha o campo
  //   2. o modulo novo estava carregado
  //   3. o campo sobrevivia ao storage
  //   4. **o cartao mostrava o `<svg>`** — o campo nao chegava
  const gravado = [{
    id: "p1", nome: "Piratas Ninjas", criadaEm: "2026-10-21T00:00:00.000Z",
    artworkUrl: CAPA_A,
    faixas: [{ id: "t1", name: "Welcome To Jamrock" }],
  }];
  const lido = sanearPlaylists(gravado);
  assert.equal(lido.length, 1);
  assert.equal(lido[0].artworkUrl, CAPA_A);
});

test("CAPA: e o saneador mantem a MESMA guarda — sem capa, sem campo", () => {
  // A guarda e a mesma do `origin` e do `playlistDeImport`: o campo so entra
  // quando existe. *Um `{ artworkUrl: undefined }` faria o backup recusar.*
  const semCapa = sanearPlaylists([{ id: "p2", nome: "TESTE", faixas: [{ id: "t1" }] }]);
  assert.equal("artworkUrl" in semCapa[0], false);

  const capaVazia = sanearPlaylists([{ id: "p3", nome: "X", artworkUrl: "   ", faixas: [{ id: "t1" }] }]);
  assert.equal("artworkUrl" in capaVazia[0], false);
});

test("CAPA: o saneador PRESERVA os outros campos que ele conhece", () => {
  // Este teste existe para provar que eu nao troquei um campo por outro:
  // o `origin` e a `importCompleteness` continuam passando.
  const lido = sanearPlaylists([{
    id: "p4", nome: "Y", criadaEm: "2026-10-21T00:00:00.000Z",
    artworkUrl: CAPA_B,
    origin: { url: "https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm" },
    importCompleteness: { status: "complete", receivedCount: 1, sourceCount: 1, evidence: "provider-pagination" },
    faixas: [{ id: "t1" }],
  }]);
  assert.equal(lido[0].artworkUrl, CAPA_B);
  assert.equal(lido[0].origin.url, "https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm");
  assert.equal(lido[0].importCompleteness.status, "complete");
});

test("CAPA: o caminho COMPLETO — importar, gravar e reler mantem a capa", () => {
  // O ciclo inteiro, que e o que a tela faz:
  //   playlistDeImport (escreve) -> sanearPlaylists (le) -> o cartao desenha
  const importada = playlistDeImport(importado([{ id: "t1", artworkUrl: CAPA_A }]), []);
  const relida = sanearPlaylists(JSON.parse(JSON.stringify([importada])));
  assert.equal(relida[0].artworkUrl, CAPA_A);
});

