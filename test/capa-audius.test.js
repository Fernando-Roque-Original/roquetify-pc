/**
 * A CAPA DO AUDIUS — o defeito do 503 na busca "bk".
 *
 * A prova de navegador registrou, ao buscar "bk":
 *
 *   503  https://cn1.mainnet.audiusindex.org/content/QmWrJY.../480x480.jpg
 *
 * O Audius devolve as capas apontando para um NO ARBITRARIO, diferente a
 * cada resposta. Medido numa unica chamada a `tracks/trending`:
 *
 *   audius-content-10.figment.io | validator.stuffisup.com
 *   cn1.mainnet.audiusindex.org  | creatornode.audius.co
 *
 * Quando um desses cai, as capas daquele no quebram. E o caminho
 * `/content/{cid}/...` e padronizado: o MESMO cid existe em qualquer no.
 *
 * Medido para o cid que falhou:
 *   cn1.mainnet.audiusindex.org   503
 *   creatornode2.audius.co        200  13828 bytes
 *   creatornode.audius.co         200  13828 bytes
 *   discoveryprovider.audius.co   200  13828 bytes
 *
 * A correcao: a capa do Audius sai apontada para um host nosso, e nao para o
 * no que o Audius escolheu. Este arquivo guarda isso.
 */

import test from "node:test";
import assert from "node:assert/strict";

import { mapAudiusTrack, mapAudiusUser } from "../src/providers.js";

const CID = "QmWrJYggHBbYYxyVHzqovqekFqRYywgYdqLrtVdCVve4wZ";

function faixaComCapaEm(host) {
  return {
    id: "D7KyD",
    title: "Amanhecer",
    user: { name: "BK", handle: "bk" },
    artwork: { "480x480": `https://${host}/content/${CID}/480x480.jpg`, "150x150": "" },
    duration: 212,
    is_streamable: true
  };
}

test("a capa do Audius nao aponta para o no que o Audius escolheu", () => {
  const item = mapAudiusTrack(faixaComCapaEm("cn1.mainnet.audiusindex.org"));
  assert.ok(item, "a faixa tem de ser mapeada");
  assert.ok(
    !item.artworkUrl.includes("audiusindex.org"),
    `a capa ainda aponta para o no morto: ${item.artworkUrl}`
  );
  assert.ok(
    item.artworkUrl.endsWith(`/content/${CID}/480x480.jpg`),
    "o CAMINHO tem de ser preservado; so o host muda"
  );
});

test("a capa do Audius aponta para um host que respondeu 200 na medicao", () => {
  // Os tres hosts medidos servindo este cid. Se a lista mudar, este teste
  // acusa — e uma lista medida nao pode virar uma lista lembrada.
  const vivos = ["discoveryprovider.audius.co", "creatornode2.audius.co", "creatornode.audius.co"];
  for (const host of ["cn1.mainnet.audiusindex.org", "validator.stuffisup.com", "audius-content-10.figment.io"]) {
    const item = mapAudiusTrack(faixaComCapaEm(host));
    const usado = new URL(item.artworkUrl).host;
    assert.ok(vivos.includes(usado), `host '${usado}' nao foi medido como vivo`);
  }
});

test("a capa do Audius preserva o cid — hosts diferentes servem o mesmo conteudo", () => {
  const deUm = mapAudiusTrack(faixaComCapaEm("cn1.mainnet.audiusindex.org")).artworkUrl;
  const deOutro = mapAudiusTrack(faixaComCapaEm("validator.stuffisup.com")).artworkUrl;
  assert.equal(deUm, deOutro, "dois nos do Audius tem de dar a MESMA url final");
});

test("a capa de perfil do Audius tambem e redirecionada", () => {
  const usuario = mapAudiusUser({
    id: "u1",
    name: "BK",
    handle: "bk",
    profile_picture: { "480x480": `https://cn1.mainnet.audiusindex.org/content/${CID}/480x480.jpg`, "150x150": "" }
  });
  assert.ok(usuario);
  assert.ok(!usuario.artworkUrl.includes("audiusindex.org"), "o perfil tambem tinha o no morto");
});

test("a capa do Audius cai para 150x150 quando nao ha 480x480", () => {
  const item = mapAudiusTrack({
    id: "D7KyD",
    title: "Amanhecer",
    user: { name: "BK", handle: "bk" },
    artwork: { "150x150": `https://cn1.mainnet.audiusindex.org/content/${CID}/150x150.jpg` },
    duration: 212,
    is_streamable: true
  });
  assert.ok(item.artworkUrl.endsWith("/150x150.jpg"), "o tamanho menor serve de alternativa");
  assert.ok(!item.artworkUrl.includes("audiusindex.org"));
});

test("uma capa que NAO e do Audius passa intacta", () => {
  // A reescrita so vale para `/content/...` do Audius. Uma URL de outro
  // provedor nao tem nada a ver com os nos do Audius e nao pode ser mexida.
  const item = mapAudiusTrack({
    id: "D7KyD",
    title: "Amanhecer",
    user: { name: "BK", handle: "bk" },
    artwork: { "480x480": "https://i.scdn.co/image/abc123", "150x150": "" },
    duration: 212,
    is_streamable: true
  });
  assert.equal(item.artworkUrl, "https://i.scdn.co/image/abc123");
});

test("faixa do Audius sem capa continua sem capa", () => {
  const item = mapAudiusTrack({
    id: "D7KyD",
    title: "Amanhecer",
    user: { name: "BK", handle: "bk" },
    artwork: {},
    duration: 212,
    is_streamable: true
  });
  assert.equal(item.artworkUrl, "");
});
