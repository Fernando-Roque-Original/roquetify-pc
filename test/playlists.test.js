import test from "node:test";
import assert from "node:assert/strict";
import {
  ID_DAS_CURTIDAS, NOME_DAS_CURTIDAS,
  adicionarFaixa, apagarPlaylist, bibliotecaCompleta, criarPlaylist,
  curtidasComoPlaylist, eCurtidas, normalizarNome, novoIdDePlaylist,
  removerFaixa, renomearPlaylist, sanearPlaylists
} from "../src/playlists.mjs";

const FAIXA = { id: "youtube:abc", name: "Evidências", creator: "Chitãozinho & Xororó", streamUrl: "ytmusic:abc" };

// ============================================================================
// O NOME
// ============================================================================

test("PLAYLIST: espacos sobrando caem", () => {
  assert.equal(normalizarNome("  Rock   Nacional  "), "Rock Nacional");
});

test("PLAYLIST: nome vazio vira 'Nova playlist', e nao erro", () => {
  // O Spotify nao abre um formulario validavel: ele cria e deixa renomear.
  // Recusar aqui obrigaria a UI a inventar um nome antes de a playlist existir.
  assert.equal(criarPlaylist("").nome, "Nova playlist");
  assert.equal(criarPlaylist("   ").nome, "Nova playlist");
  assert.equal(criarPlaylist(null).nome, "Nova playlist");
});

test("PLAYLIST: nome repetido E permitido — o que nao repete e o id", () => {
  const a = criarPlaylist("Rock");
  const b = criarPlaylist("Rock", [a]);
  assert.equal(a.nome, b.nome);
  assert.notEqual(a.id, b.id, "duas playlists com o mesmo nome sao DUAS playlists");
});

test("PLAYLIST: nome gigante e cortado", () => {
  assert.equal(normalizarNome("x".repeat(500)).length, 80);
});

test("PLAYLIST: renomear com nome vazio NAO apaga o nome anterior", () => {
  const p = criarPlaylist("Rock");
  const depois = renomearPlaylist([p], p.id, "   ");
  assert.equal(depois[0].nome, "Rock", "renomear para vazio apagou o nome");
});

// ============================================================================
// O ID
// ============================================================================

test("PLAYLIST: o id novo nao colide com os existentes", () => {
  const existentes = Array.from({ length: 40 }, (_, i) => ({ id: `pl-fixo-${i}` }));
  const novo = novoIdDePlaylist(existentes);
  assert.ok(!existentes.some((e) => e.id === novo), "o id novo colidiu com um existente");
});

test("PLAYLIST: ids criados em sequencia sao diferentes", () => {
  const ids = new Set();
  let atuais = [];
  for (let i = 0; i < 50; i += 1) {
    const p = criarPlaylist(`Lista ${i}`, atuais);
    ids.add(p.id);
    atuais = [...atuais, p];
  }
  assert.equal(ids.size, 50, "houve colisao de id");
});

// ============================================================================
// AS FAIXAS
// ============================================================================

test("PLAYLIST: a mesma faixa nao entra duas vezes", () => {
  const p = criarPlaylist("Rock");
  const uma = adicionarFaixa([p], p.id, FAIXA);
  const duas = adicionarFaixa(uma, p.id, FAIXA);
  assert.equal(duas[0].faixas.length, 1, "a faixa entrou duas vezes");
});

test("PLAYLIST: a faixa e COPIADA, nao referenciada", () => {
  // Guardar so o id obrigaria a re-resolver tudo ao abrir a playlist, e a
  // playlist abriria vazia sempre que o catalogo estivesse fora do ar.
  const p = criarPlaylist("Rock");
  const depois = adicionarFaixa([p], p.id, FAIXA);
  assert.equal(depois[0].faixas[0].streamUrl, "ytmusic:abc");
  assert.equal(depois[0].faixas[0].name, "Evidências");
});

test("PLAYLIST: remover tira so aquela faixa", () => {
  const outra = { ...FAIXA, id: "youtube:xyz", name: "Aquarela" };
  let p = criarPlaylist("Rock");
  let lista = adicionarFaixa([p], p.id, FAIXA);
  lista = adicionarFaixa(lista, p.id, outra);
  lista = removerFaixa(lista, p.id, FAIXA.id);
  assert.equal(lista[0].faixas.length, 1);
  assert.equal(lista[0].faixas[0].id, "youtube:xyz");
});

test("PLAYLIST: faixa sem id e ignorada em vez de gravar lixo", () => {
  const p = criarPlaylist("Rock");
  assert.equal(adicionarFaixa([p], p.id, { name: "sem id" })[0].faixas.length, 0);
  assert.equal(adicionarFaixa([p], p.id, null)[0].faixas.length, 0);
});

test("PLAYLIST: mexer numa playlist nao toca nas outras", () => {
  const a = criarPlaylist("Rock");
  const b = criarPlaylist("Jazz", [a]);
  const depois = adicionarFaixa([a, b], a.id, FAIXA);
  assert.equal(depois[0].faixas.length, 1);
  assert.equal(depois[1].faixas.length, 0, "a faixa vazou para a outra playlist");
});

test("PLAYLIST: apagar tira so a escolhida", () => {
  const a = criarPlaylist("Rock");
  const b = criarPlaylist("Jazz", [a]);
  const depois = apagarPlaylist([a, b], a.id);
  assert.equal(depois.length, 1);
  assert.equal(depois[0].nome, "Jazz");
});

// ============================================================================
// CURTIDAS COMO SECAO PROPRIA (item 6 do pedido)
// ============================================================================

test("CURTIDAS: sao apresentadas como playlist, com nome proprio", () => {
  const p = curtidasComoPlaylist([FAIXA]);
  assert.equal(p.nome, NOME_DAS_CURTIDAS);
  assert.equal(p.id, ID_DAS_CURTIDAS);
  assert.equal(p.faixas.length, 1);
});

test("CURTIDAS: a forma de playlist NAO e uma playlist gravada", () => {
  // Ela nao tem armazenamento proprio: quem a edita escreve em
  // `roquetify:favorites`. Sem esta marca, o chamador gravaria num lugar
  // errado e as curtidas sumiriam.
  assert.equal(eCurtidas(curtidasComoPlaylist([])), true);
  assert.equal(eCurtidas(criarPlaylist("Rock")), false);
});

test("CURTIDAS: aparecem na biblioteca mesmo quando vazias", () => {
  // No Spotify elas sao um ponto fixo. Uma entrada que so aparece depois da
  // primeira curtida faz o usuario procurar uma coisa que ele nunca viu.
  const b = bibliotecaCompleta([], []);
  assert.equal(b.length, 1);
  assert.equal(b[0].nome, NOME_DAS_CURTIDAS);
});

test("CURTIDAS: vem sempre em primeiro, antes das playlists", () => {
  const p = criarPlaylist("Rock");
  const b = bibliotecaCompleta([p], [FAIXA]);
  assert.equal(b[0].nome, NOME_DAS_CURTIDAS);
  assert.equal(b[1].nome, "Rock");
});

test("CURTIDAS: nao entram duas vezes se vierem gravadas por engano", () => {
  const solta = { id: ID_DAS_CURTIDAS, nome: NOME_DAS_CURTIDAS, faixas: [] };
  const b = bibliotecaCompleta([solta], [FAIXA]);
  assert.equal(b.filter((x) => eCurtidas(x)).length, 1);
});

// ============================================================================
// O SANEAMENTO DO QUE VEM GRAVADO
// ============================================================================

test("SANEAR: descarta o que nao tem forma de playlist", () => {
  const sujo = [null, "texto", 42, {}, { id: "" }, { id: "ok", nome: "Boa" }];
  const limpo = sanearPlaylists(sujo);
  assert.equal(limpo.length, 1);
  assert.equal(limpo[0].nome, "Boa");
});

test("SANEAR: id repetido entra uma vez so", () => {
  const limpo = sanearPlaylists([{ id: "x", nome: "A" }, { id: "x", nome: "B" }]);
  assert.equal(limpo.length, 1);
});

test("SANEAR: 'faixas' que nao e lista vira lista vazia", () => {
  // Este dado sobrevive a versoes do app. Sem esta correcao o defeito
  // apareceria como tela em branco, longe da causa.
  const limpo = sanearPlaylists([{ id: "x", nome: "A", faixas: "nao e lista" }]);
  assert.deepEqual(limpo[0].faixas, []);
});

test("SANEAR: faixas sem id sao descartadas", () => {
  const limpo = sanearPlaylists([{ id: "x", nome: "A", faixas: [{ name: "sem id" }, FAIXA] }]);
  assert.equal(limpo[0].faixas.length, 1);
});

test("SANEAR: entrada nula nao quebra", () => {
  assert.deepEqual(sanearPlaylists(null), []);
  assert.deepEqual(sanearPlaylists(undefined), []);
  assert.deepEqual(sanearPlaylists("texto"), []);
});
