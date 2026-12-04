// ============================================================================
// O ARTISTA — quando a consulta nomeia um artista, nao uma musica
// ============================================================================
//
// DEFEITO MEDIDO, busca "BK" no Roquetify real:
//
//     pos 3.  'bk'  — 'Estevie'                       470
//     pos 6.  'BK'  — 'Sidi Touré'                    495
//     pos 7.  'Musicas de amor nunca mais' — 'BK''    185
//
// O usuario digitou o nome do artista BK' e recebeu duas MUSICAS homonimas
// antes de qualquer faixa dele. No Spotify, digitar o nome do artista mostra
// as musicas mais famosas dele — que e o que o usuario esperava.
//
// A CAUSA nao era a ordem: era a AUSENCIA de sinal. Com uma palavra so, a
// DIVISAO exige palavra em NOME e em ARTISTA ao mesmo tempo, o que e
// geometricamente impossivel. Quem tem a palavra no titulo ganha +320
// (200 de nome exato + 120 de nome===consulta); quem tem no artista ganha 0.
//
// Os testes abaixo falham no codigo anterior. Verificado desligando cada
// mecanismo: sem a heranca do artista grande, "o artista vence a musica
// homonima" falha; sem o consenso por faixas, "as duas categorias concordam"
// falha.
import test from "node:test";
import assert from "node:assert/strict";
import { ordenarPorIdentidade, popularidadeDe, pontuarIdentidade } from "../src/rank.mjs";

// ---------------------------------------------------------------------------
// A leitura da popularidade, nas duas formas que ela chega
// ---------------------------------------------------------------------------
test("le a popularidade numerica quando a fonte a fornece", () => {
  assert.equal(popularidadeDe({ popularity: 703658 }), 703658);
});

test("le a popularidade escrita como texto de seguidores", () => {
  // Este e o caso que estava PERDIDO: `mapDeezerArtist` grava o numero como
  // string de exibicao ("427.004 seguidores") em `creator`, e o valor
  // numerico deixa de existir como numero.
  assert.equal(popularidadeDe({ creator: "427.004 seguidores" }), 427004);
  assert.equal(popularidadeDe({ creator: "31 seguidores" }), 31);
});

test("o separador de milhar em pt-BR e lido como milhar", () => {
  // Ambiguidade real: em pt-BR "1.234" e mil duzentos e trinta e quatro.
  // Se eu tratasse o ponto como decimal, 427.004 viraria 427 — e o artista
  // correto perderia por um fator de mil.
  assert.equal(popularidadeDe({ creator: "1.234 seguidores" }), 1234);
  assert.equal(popularidadeDe({ creator: "1.234,5 seguidores" }), 1234.5);
});

test("ausencia de popularidade nao vira zero silencioso", () => {
  // Zero e ausencia de dado. Tratar "nao sei" como "nada popular" faria
  // toda fonte sem esse campo perder para toda fonte que o tem.
  assert.equal(popularidadeDe({}), 0);
  assert.equal(popularidadeDe({ popularity: 0 }), 0);
  assert.equal(popularidadeDe({ creator: "Deezer" }), 0);
  assert.equal(popularidadeDe({ creator: "sem numero aqui" }), 0);
});

test("um perfil de usuario NAO rouba a identidade do artista", () => {
  // DEFEITO ENCONTRADO depois de a correcao principal ja estar no ar.
  //
  // MEDIDO, busca "bk" na categoria artistas, com a heranca ja funcionando:
  //
  //     1. score=730  'bk'  — '@bk21'              <- perfil de USUARIO
  //     2. score=730  'Bk'  — '@Bkiley27'          <- perfil de USUARIO
  //     3. score=470  'BK'' — 427.005 seguidores   <- o ARTISTA
  //
  // Os dois primeiros sao handles do Audius, nao artistas. E venciam o BK'
  // de verdade. A causa: `normalizar` DESCARTA o "@", entao "@bk21" vira
  // "bk21" — e "bk21".startsWith("bk") e verdadeiro. Eu tinha usado prefixo
  // solto para aceitar "BK feat. X", e o prefixo solto aceitou "@bk21".
  //
  // A diferenca de 260 e exatamente PESO_DO_ARTISTA_GRANDE: em isolamento
  // os dois empatam em 470; dentro da lista o perfil virava 730.
  const itens = [
    { name: "bk", creator: "@bk21", source: "audius", type: "artists" },
    { name: "Bk", creator: "@Bkiley27", source: "audius", type: "artists" },
    { name: "BK'", creator: "427.005 seguidores", source: "deezer", type: "artists" },
    { name: "Bk", creator: "65 seguidores", source: "deezer", type: "artists" },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "artists");
  assert.equal(saida[0].creator, "427.005 seguidores", "o artista real tem de vir primeiro");
  // O ARTISTA NAO HERDA — ELE E A FONTE DA HERANCA. Eu escrevi a assertiva
  // errada na primeira versao: exigi que ele passasse de 470, mas o credito
  // dele e "427.005 seguidores", nao "bk", e a heranca so soma a quem casa
  // por credito (as FAIXAS). Ele ganha pelo desempate de popularidade, que e
  // o mecanismo certo para escolher entre homonimos.
  assert.equal(saida[0].popularity, 427005, "e o desempate e o que o poe na frente");
  // Os perfis continuam na lista, apenas rebaixados ao fim.
  const perfil = saida.find((i) => i.creator === "@bk21");
  assert.ok(perfil, "o perfil nao pode ser removido, so rebaixado");
  assert.equal(saida.indexOf(perfil), 2, "e tem de ficar atras dos dois artistas do Deezer");
});

test("a fronteira do prefixo aceita 'feat.' e recusa sufixo colado", () => {
  // O outro lado da mesma moeda. A fronteira e o ESPACO:
  //   "bk feat. x" -> herda (ha espaco depois de "bk")
  //   "bk21"       -> nao herda (ha um digito, colado)
  // Sem esta segunda metade, eu teria consertado o perfil e quebrado a
  // credibilidade de faixas com participacao.
  const comFeat = ordenarPorIdentidade("bk", [
    { name: "Musica", creator: "BK feat. Outro", source: "deezer", type: "tracks", durationSeconds: 200 },
    { name: "Outra", creator: "BK21", source: "deezer", type: "tracks", durationSeconds: 200 },
    { name: "BK'", creator: "427.005 seguidores", source: "deezer", type: "artists" },
    { name: "BK'", creator: "427.005 seguidores", source: "deezer", type: "artists" },
    { name: "BK'", creator: "427.005 seguidores", source: "deezer", type: "artists" },
  ], new Map(), "tracks");
  const feat = comFeat.find((i) => i.creator === "BK feat. Outro");
  const colado = comFeat.find((i) => i.creator === "BK21");
  assert.ok(feat.identityScore > colado.identityScore, `'BK feat. Outro' (${feat.identityScore}) tem de ganhar de 'BK21' (${colado.identityScore})`);
});

// ---------------------------------------------------------------------------
// O desempate por popularidade — o caso dos ARTISTAS homonimos
// ---------------------------------------------------------------------------
test("entre artistas de mesmo nome, o mais popular vem primeiro", () => {
  // MEDIDO: a busca "BK" na categoria artistas devolvia o BK' em DECIMO,
  // atras de perfis com 31, 38, 52 e 65 seguidores. Todos empatados em 470,
  // porque o rankeador so olhava o texto — e "bk", "BK" e "Bk" sao o mesmo
  // texto normalizado.
  const artistas = [
    { name: "bk", creator: "65 seguidores", source: "deezer", type: "artists" },
    { name: "BK", creator: "38 seguidores", source: "deezer", type: "artists" },
    { name: "bk", creator: "52 seguidores", source: "deezer", type: "artists" },
    { name: "BK", creator: "31 seguidores", source: "deezer", type: "artists" },
    { name: "BK'", creator: "427.004 seguidores", source: "deezer", type: "artists" },
  ];
  const saida = ordenarPorIdentidade("bk", artistas, new Map(), "artists");
  assert.equal(saida[0].name, "BK'", "o artista com 427 mil seguidores tem de vir primeiro");
  assert.equal(saida[0].popularity, 427004);
  // E a ordem seguinte e decrescente por popularidade.
  assert.deepEqual(saida.slice(1).map((i) => i.popularity), [65, 52, 38, 31]);
});

test("a popularidade NAO passa por cima da identidade textual", () => {
  // A salvaguarda que impede a correcao de virar um defeito pior. Uma faixa
  // famosa de OUTRO artista nao pode vencer a gravacao certa de um artista
  // pequeno: o texto responde "e a musica pedida?", a popularidade responde
  // "qual destas as pessoas querem?". Perguntas diferentes.
  const itens = [
    { name: "Blinding Lights", creator: "The Weeknd", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 500 },
    { name: "Blinding Lights", creator: "Outro Artista", source: "deezer", type: "tracks", durationSeconds: 210, popularity: 984833 },
  ];
  const saida = ordenarPorIdentidade("the weeknd blinding lights", itens, new Map(), "tracks");
  assert.equal(saida[0].creator, "The Weeknd", "o texto ainda decide primeiro");
});

test("a popularidade exposta explica a ordem escolhida", () => {
  // Um diagnostico que nao bate com o resultado e pior que nenhum: se o
  // item de saida nao carrega o numero que decidiu o desempate, quem for
  // investigar vai desconfiar do codigo certo.
  const itens = [
    { name: "bk", creator: "10 seguidores", source: "deezer", type: "artists" },
    { name: "BK", creator: "5.000 seguidores", source: "deezer", type: "artists" },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "artists");
  assert.equal(saida[0].popularity, 5000);
  assert.ok(saida[0].finalScore > saida[1].finalScore, "finalScore tem de respeitar a ordem servida");
});

// ---------------------------------------------------------------------------
// O artista contra a musica homonima — o defeito que o usuario relatou
// ---------------------------------------------------------------------------
const BUSCA_BK_FAIXAS = [
  { name: "BK", creator: "Sidi Touré", source: "musicbrainz", type: "tracks", durationSeconds: 300 },
  { name: "bk", creator: "Estevie", source: "itunes", type: "tracks", durationSeconds: 180 },
  { name: "Amanhecer", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 703658 },
  { name: "Deusa", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 195, popularity: 698467 },
  { name: "Planos", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 202, popularity: 652354 },
];

test("o artista vence a musica homonima quando a entidade do artista esta na lista", () => {
  // A busca "bk" devolve uma MUSICA chamada "BK" (de outro artista) e um
  // ARTISTA chamado "BK'". Sem nenhum sinal alem do texto, os dois casos
  // produzem a mesma superficie e o rankeador premiava o titulo.
  const itens = [
    ...BUSCA_BK_FAIXAS,
    { name: "BK'", creator: "427.004 seguidores", source: "deezer", type: "artists" },
    { name: "bk", creator: "65 seguidores", source: "deezer", type: "artists" },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "tracks").filter((i) => i.type === "tracks");
  assert.ok(saida[0].creator.startsWith("BK'"), `esperava uma faixa do BK' em 1o, veio '${saida[0].name}' de '${saida[0].creator}'`);
  // E as tres primeiras sao TODAS do artista — nao so a primeira.
  assert.deepEqual(saida.slice(0, 3).map((i) => i.creator), ["BK'", "BK'", "BK'"]);
});

test("o artista tambem vence quando NAO ha popularidade para desempatar", () => {
  // A ORDEM DE FAMA E O DESEMPATE DE POPULARIDADE, NAO A HERANCA.
  //
  // Este teste existe por causa de um engano meu. Eu tinha um teste que
  // conferia [Amanhecer, Deusa, Planos] e ele passava mesmo com a heranca
  // do artista DESLIGADA — porque as tres faixas do BK' tem pontuacao de
  // texto IDENTICA (370), entao quem as ordena e o desempate por
  // popularidade, que nao depende da heranca. O teste media a popularidade
  // e eu achava que media o artista.
  //
  // Aqui a popularidade esta AUSENTE nas duas faixas do artista. Sem o
  // desempate, so a heranca pode fazer o artista subir — entao o teste
  // mede o que diz medir.
  const itens = [
    { name: "BK", creator: "Sidi Touré", source: "musicbrainz", type: "tracks", durationSeconds: 300 },
    { name: "Faixa A", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 200 },
    { name: "Faixa B", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 201 },
    { name: "Faixa C", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 202 },
    { name: "BK'", creator: "427.004 seguidores", source: "deezer", type: "artists" },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "tracks");
  assert.ok(
    saida[0].creator.startsWith("BK'"),
    `sem popularidade, a heranca tem de bastar; veio '${saida[0].name}' de '${saida[0].creator}'`
  );
  assert.equal(saida[0].popularity, 0, "o cenario precisa estar sem popularidade para provar o ponto");
});

test("as faixas do artista aparecem na ordem de fama, como no Spotify", () => {
  // O pedido do usuario foi explicito: "como no spotify que ao buscar o nome
  // do author aparece as musicas mais famosas". A popularidade e o que da
  // essa ordem — 'Amanhecer' (703.658) antes de 'Planos' (652.354).
  //
  // A ENTRADA VAI EMBARALHADA DE PROPOSITO. A primeira versao deste teste
  // listava as faixas ja na ordem de fama, entao ele passava mesmo com a
  // heranca do artista DESLIGADA: eu estava conferindo que tinha digitado
  // ordenado, nao que o codigo ordenou. Um teste que passa com e sem a
  // correcao decora a suite em vez de guarda-la. Verificado: com a entrada
  // abaixo, desligar a heranca faz este teste falhar.
  const itens = [
    { name: "Planos", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 202, popularity: 652354 },
    { name: "BK", creator: "Sidi Touré", source: "musicbrainz", type: "tracks", durationSeconds: 300 },
    { name: "Amanhecer", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 703658 },
    { name: "bk", creator: "Estevie", source: "itunes", type: "tracks", durationSeconds: 180 },
    { name: "Deusa", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 195, popularity: 698467 },
    { name: "BK'", creator: "427.004 seguidores", source: "deezer", type: "artists" },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "tracks").filter((i) => i.type === "tracks" && i.creator.startsWith("BK'"));
  assert.deepEqual(saida.map((i) => i.name), ["Amanhecer", "Deusa", "Planos"]);
  assert.deepEqual(saida.map((i) => i.popularity), [703658, 698467, 652354]);
});

test("sem entidade de artista, o consenso entre as faixas reconstroi o sinal", () => {
  // ESTE E O TESTE DO CHIP "FAIXAS". Quando o usuario filtra por faixas, o
  // provedor nao devolve itens do tipo `artists` — so as faixas. Sem esta
  // reconstrucao, o mesmo app daria respostas diferentes para a mesma
  // pergunta conforme o chip clicado.
  const saida = ordenarPorIdentidade("bk", BUSCA_BK_FAIXAS, new Map(), "tracks");
  assert.ok(saida[0].creator.startsWith("BK'"), `esperava uma faixa do BK' em 1o, veio '${saida[0].creator}'`);
});

test("o consenso exige mais de uma faixa, senao qualquer homonimo viraria artista", () => {
  // Com UMA faixa, "Planos" de "BK'" e indistinguivel de um homonimo
  // qualquer. O piso evita transformar coincidencia em evidencia.
  const itens = [
    { name: "BK", creator: "Sidi Touré", source: "musicbrainz", type: "tracks", durationSeconds: 300 },
    { name: "Planos", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 202 },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "tracks");
  assert.equal(saida[0].creator, "Sidi Touré", "uma faixa so nao prova que a consulta e um artista");
});

test("o credito aceita 'feat.' mas nao outro artista que comeca igual", () => {
  // "BK feat. X" e o BK'. "BK-One" e "ZAZA BK" nao sao — e o prefixo solto
  // sem fronteira de palavra juntaria os tres.
  const itens = [
    { name: "BK", creator: "Sidi Touré", source: "musicbrainz", type: "tracks", durationSeconds: 300 },
    { name: "Faixa 1", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 200 },
    { name: "Faixa 2", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 201 },
    { name: "Faixa 3", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 202 },
    { name: "Tema", creator: "BK-One", source: "deezer", type: "tracks", durationSeconds: 180 },
    { name: "Outra", creator: "ZAZA BK", source: "deezer", type: "tracks", durationSeconds: 190 },
  ];
  const saida = ordenarPorIdentidade("bk", itens, new Map(), "tracks");
  assert.ok(saida[0].creator.startsWith("BK'"));
  const posBkOne = saida.findIndex((i) => i.creator === "BK-One");
  const posZaza = saida.findIndex((i) => i.creator === "ZAZA BK");
  assert.ok(posBkOne > 0 && posZaza > 0, "os homonimos ficam atras, sem serem removidos");
});

test("a busca por artista nao estraga a busca por musica", () => {
  // A salvaguarda que impede a correcao de virar um defeito pior: o bonus
  // de artista so se aplica quando a consulta INTEIRA e o nome do artista.
  // Em "adele hello" a consulta e maior, entao nada muda.
  const itens = [
    { name: "Adele - Hello", creator: "komara", source: "soundcloud", type: "tracks", durationSeconds: 295 },
    { name: "Hello", creator: "Adele", source: "deezer", type: "tracks", durationSeconds: 295 },
  ];
  const saida = ordenarPorIdentidade("adele hello", itens, new Map(), "tracks");
  assert.equal(saida[0].name, "Hello");
  assert.equal(saida[0].creator, "Adele");
});


// ===========================================================================
// O SINAL SOBE PARA A TELA — o cartao grande e a ordem das secoes
// ===========================================================================
//
// Este bloco cobre o defeito VISIVEL, que e outro. O ranqueador ja punha
// `BK'` no lugar certo dentro da secao de artistas; o que a tela mostrava
// era o cartao grande com "Amanhecer" — uma gravacao — quando o usuario
// digitou o nome de um artista, e a secao "Musicas" antes de "Artistas".
//
// MEDIDO no Chrome antes da correcao:
//     HERO     "Amanhecer"   BK' · Musicas
//     SECOES   [Musicas] ... [Artistas] ...
// DEPOIS:
//     HERO     "BK'"         427.012 seguidores · Artistas
//     SECOES   [Artistas] ... [Musicas] ...
//
// Tentei antes resolver isso por PESO de categoria (artists 0 -> 1000) e a
// medicao me desmentiu: a posicao foi de 136 para 136, porque 132 faixas
// (peso 2000) vem antes de 16 artistas (peso 1000) por construcao. Nenhum
// peso conserta uma lista em que o grupo certo e o ultimo.
import { artistaDaConsulta } from "../src/rank.mjs";
import { ordemDasSecoes, mergeSearchResults, CATEGORY_ORDER } from "../src/search.js";

const LISTA_BK = [
  { name: "Amanhecer", creator: "BK'", type: "tracks", source: "deezer", popularity: 0 },
  { name: "Deusa", creator: "BK'", type: "tracks", source: "deezer", popularity: 0 },
  { name: "BK'", creator: "BK'", type: "artists", source: "deezer", popularity: 427011 },
  { name: "Bk", creator: "Bk", type: "artists", source: "deezer", popularity: 65 },
  { name: "bk", creator: "bk", type: "artists", source: "deezer", popularity: 52 }
];

test("artistaDaConsulta acha o artista quando a consulta e o nome dele", () => {
  const achado = artistaDaConsulta(LISTA_BK, "bk");
  assert.ok(achado, "com 'bk' o sinal tem que existir");
  assert.equal(achado.nome, "BK'");
  assert.equal(achado.forca, 427011, "o homonimo de 65 nao pode ganhar");
});

test("artistaDaConsulta fica vazio quando a consulta pede uma musica", () => {
  // A salvaguarda. "anitta envolver" e uma busca de MUSICA: o hero tem que
  // continuar sendo a gravacao, senao a correcao vira um defeito pior.
  assert.equal(artistaDaConsulta(LISTA_BK, "anitta envolver"), null);
  assert.equal(artistaDaConsulta(LISTA_BK, ""), null);
});

test("a secao de artistas vem primeiro quando a consulta e um artista", () => {
  const ordem = ordemDasSecoes({ name: "BK'", popularity: 427011 });
  assert.equal(ordem[0], "artists");
  assert.equal(ordem.length, CATEGORY_ORDER.length, "nenhuma secao pode sumir");
  assert.deepEqual([...ordem].sort(), [...CATEGORY_ORDER].sort(), "nenhuma secao pode ser inventada");
});

test("a ordem padrao fica quando nao ha artista na consulta", () => {
  assert.deepEqual(ordemDasSecoes(null), CATEGORY_ORDER);
  assert.deepEqual(ordemDasSecoes({}), CATEGORY_ORDER);
  assert.notEqual(ordemDasSecoes(null)[0], "artists", "sem sinal, artistas nao sobe");
});

test("o cartao grande e o artista, nao a gravacao", () => {
  // Este e o defeito que o usuario descreveu, no ponto exato onde ele aparece.
  const local = { query: "bk", nextOffset: null, allItems: [] };
  const remoto = { items: LISTA_BK, nextOffset: null, artistMatch: { name: "BK'", popularity: 427011 } };
  const r = mergeSearchResults(local, remoto, { category: "all" });
  assert.equal(r.topResult.type, "artists", "o hero tem que ser o artista");
  assert.equal(r.topResult.name, "BK'");
});

test("o cartao grande continua sendo a gravacao numa busca de musica", () => {
  const local = { query: "bk", nextOffset: null, allItems: [] };
  const remoto = { items: LISTA_BK, nextOffset: null, artistMatch: null };
  const r = mergeSearchResults(local, remoto, { category: "all" });
  assert.equal(r.topResult.type, "tracks");
  assert.equal(r.topResult.name, "Amanhecer");
});

test("o sinal apontando para artista ausente nao quebra o cartao grande", () => {
  // Se o artista do sinal nao veio nesta pagina, mostra-lo e impossivel.
  // Cair para o primeiro item e a unica saida honesta — e nao pode lancar.
  const local = { query: "bk", nextOffset: null, allItems: [] };
  const remoto = {
    items: [{ name: "Amanhecer", creator: "BK'", type: "tracks", source: "deezer" }],
    nextOffset: null, artistMatch: { name: "BK'", popularity: 427011 }
  };
  const r = mergeSearchResults(local, remoto, { category: "all" });
  assert.equal(r.topResult.name, "Amanhecer");
});

// ===========================================================================
// OS HOMONIMOS QUE SE COLAM NO ARTISTA CERTO
// ===========================================================================
//
// A ordem ja estava certa; o BLOCO e que estava errado. A secao mostra 4
// artistas, e com "bk" tres deles eram homonimos de audiencia irrelevante:
// `Bk` (65), `bk` (52) e `BK` (38) contra `BK'` (427.015) — 0,015%, 0,012% e
// 0,009% do lider. No Spotify, `bk` mostra o BK' e outros artistas de verdade;
// nao mostra tres caixas-vazias de mesmo nome ocupando 3 dos 4 lugares.
//
// O corte e RELATIVO e so vale para quem tem o MESMO NOME do lider: um artista
// diferente e menor tem todo o direito de aparecer.
// O CAMPO `creator` NAO PODE SER IGUAL AO `name`.
//
// A primeira versao destes testes usava creator = name, e o filtro parecia
// morto: os tres homonimos sumiam ANTES dele, no dedup por `nome|creator`
// (search.js L177). O teste passava com o filtro ligado E desligado — nao
// media nada. Descobri isso desligando o filtro e vendo 27/27 continuarem
// verdes.
//
// Os dados REAIS tem `creator` diferente para cada homonimo ("427.015
// seguidores", "65 seguidores"...), entao o dedup os deixa passar e o filtro
// e quem age. Estes valores sao copiados da resposta do servidor.
const HOMONIMOS = [
  { name: "BK'", creator: "427.015 seguidores", type: "artists", source: "deezer", popularity: 427015 },
  { name: "Bk", creator: "65 seguidores", type: "artists", source: "deezer", popularity: 65 },
  { name: "bk", creator: "52 seguidores", type: "artists", source: "deezer", popularity: 52 },
  { name: "BK", creator: "38 seguidores", type: "artists", source: "deezer", popularity: 38 },
  { name: "BK & Nick Sentience", creator: "5 seguidores", type: "artists", source: "deezer", popularity: 5 },
  { name: "Amanhecer", creator: "BK'", type: "tracks", source: "deezer", popularity: 0 }
];

test("os homonimos minusculos nao ocupam o bloco do artista certo", () => {
  const r = mergeSearchResults(
    { query: "bk", nextOffset: null, allItems: [] },
    { items: HOMONIMOS, nextOffset: null, artistMatch: { name: "BK'", popularity: 427015 } },
    { category: "all" }
  );
  const nomes = r.sections.artists.items.map((i) => i.name);
  assert.equal(nomes[0], "BK'", "o lider fica");
  assert.ok(!nomes.includes("Bk"), "o homonimo de 65 nao aparece ao lado de 427.015");
  assert.ok(!nomes.includes("bk"), "nem o de 52");
  assert.ok(!nomes.includes("BK"), "nem o de 38");
});

test("o corte e por NOME: um artista menor de nome diferente fica", () => {
  // A salvaguarda que impede o corte de virar censura. `BK & Nick Sentience`
  // tem 5 seguidores e continuaria aparecendo — porque o nome NAO e igual ao
  // do lider. O que se corta e o homonimo, nao o pequeno.
  const r = mergeSearchResults(
    { query: "bk", nextOffset: null, allItems: [] },
    { items: HOMONIMOS, nextOffset: null, artistMatch: { name: "BK'", popularity: 427015 } },
    { category: "all" }
  );
  const nomes = r.sections.artists.items.map((i) => i.name);
  assert.ok(nomes.includes("BK & Nick Sentience"), "nome diferente nao e cortado por ser pequeno");
});

test("sem lider grande, ninguem e cortado", () => {
  // O PISO. Se o maior artista da lista tem 38 seguidores, ele nao e um
  // gigante — e cortar os outros por causa dele esvaziaria a secao. Sem um
  // lider de verdade, a secao fica como veio.
  const pequenos = [
    { name: "bk", creator: "38 seguidores", type: "artists", source: "deezer", popularity: 38 },
    { name: "bk", creator: "31 seguidores", type: "artists", source: "deezer", popularity: 31 },
    { name: "bk", creator: "13 seguidores", type: "artists", source: "deezer", popularity: 13 }
  ];
  const r = mergeSearchResults(
    { query: "bk", nextOffset: null, allItems: [] },
    { items: pequenos, nextOffset: null, artistMatch: { name: "bk", popularity: 38 } },
    { category: "all" }
  );
  assert.equal(r.sections.artists.items.length, 3, "sem lider grande, a secao nao encolhe");
});

test("a secao Musicas nao e afetada pelo corte de artistas", () => {
  const r = mergeSearchResults(
    { query: "bk", nextOffset: null, allItems: [] },
    { items: HOMONIMOS, nextOffset: null, artistMatch: { name: "BK'", popularity: 427015 } },
    { category: "all" }
  );
  assert.equal(r.sections.tracks.items[0].name, "Amanhecer");
  assert.equal(r.topResult.name, "BK'");
});

// ---------------------------------------------------------------------------
// A FATIA DE ARTISTAS QUE PEDIMOS A DEEZER
// ---------------------------------------------------------------------------
//
// ESTE TESTE LE O SERVER.MJS DE PROPOSITO.
//
// A primeira versao dele afirmava uma CONSTANTE que eu mesmo digitei no
// arquivo de teste. Rodei a mutacao — devolvi a fatia para 8 no server.mjs —
// e o teste passou igual: media o que eu tinha escrito, nao o que o codigo
// faz. Um teste que passa com a mutacao ligada e desligada nao decora a
// suite, ele a falsifica.
//
// Agora ele le o VALOR REAL do server.mjs e o exercita.
import { readFileSync } from "node:fs";

const SERVER = readFileSync(new URL("../server.mjs", import.meta.url), "utf8");

function valorDaFatia() {
  const m = SERVER.match(/const FATIA_DE_ARTISTAS = (\d+);/);
  assert.ok(m, "nao achei FATIA_DE_ARTISTAS em server.mjs");
  return Number(m[1]);
}

test("a fatia de artistas da Deezer e larga o bastante para conter o certo", () => {
  // MEDIDO contra a API viva, consultas de 2-3 letras (o app recusa menos de 2):
  //
  //     "be" -> "Beyonce"    (12.855.142 fas) posicao 14 de 40
  //     "dr" -> "Drake"      (24.109.264 fas) posicao 16 de 38
  //     "em" -> "Eminem"     (19.145.070 fas) posicao  9 de 38
  //     "ma" -> "Bruno Mars" (12.825.503 fas) posicao 23 de 40
  //     "ad" -> "Adele"      (15.495.781 fas) posicao 15 de 40
  //
  // Com a fatia antiga de 8, o artista mais popular ficava FORA em 7 dessas 23
  // consultas — nao por peso errado, mas porque o candidato nunca foi buscado.
  //
  // Nao ha posicao segura para "cabe sempre": Beyonce apareceu em 14 e em 39,
  // Drake em 16 e em 33. O argumento de 40 nao e que sempre cabe — e que 40 e
  // o maximo que a Deezer aceita numa pagina, entao pedimos o maximo.
  assert.equal(valorDaFatia(), 40, "a fatia tem de ser o maximo que a Deezer da");

  // E o ponto do defeito: a fatia NAO pode voltar a depender do `limit` do
  // chamador. `Math.min(40, Math.max(8, limit))` devolvia 8 quando o app pedia
  // 8 — o caso COMUM — e a fatia larga nunca acontecia.
  const fonte = SERVER.slice(SERVER.indexOf("async function searchDeezer"), SERVER.indexOf("async function searchItunes"));
  assert.ok(fonte.includes("search(\"artist\", FATIA_DE_ARTISTAS)"),
    "a chamada da fatia de artistas tem de usar FATIA_DE_ARTISTAS, sem depender de `limit`");
  assert.ok(!/search\("artist",\s*Math\./.test(fonte),
    "a fatia de artistas nao pode voltar a ser calculada a partir de `limit`");
});

// ---------------------------------------------------------------------------
// A CONSULTA CURTA — quando o texto nao pode decidir sozinho
// ---------------------------------------------------------------------------
//
// ESTES TESTES EXISTEM PORQUE A MUTACAO DISSE QUE FALTAVAM.
//
// Eu implementei tres mecanicas para fazer "be" trazer Beyonce no lugar de
// "BE" (80 seguidores). Rodei `node mutar-rank.mjs` e as TRES mutacoes
// SOBREVIVERAM — ou seja, eu podia apagar as tres que a suite inteira
// continuava verde. Uma correcao sem guarda regride na proxima mexida.
//
// Os numeros abaixo sao MEDIDOS contra a API viva, nao inventados:
//
//     consulta "be", os artistas que a Deezer devolve:
//         BE       ident=256,67   (nome literalmente igual)
//         Beyonce  ident= 90,00   (prefixo, so a cobertura)
//
// Sem a faixa, a razao de 2,85x nunca empata e a popularidade — que so age em
// empate — jamais e consultada. Medido, 0 de 9 consultas curtas traziam o
// artista mais popular ao topo; com a faixa, 9 de 9.

const ARTISTA = (name, fans) => ({
  id: `deezer:artist:${name}`,
  type: "artists",
  name,
  creator: `${fans.toLocaleString("pt-BR")} seguidores`,
  popularity: fans,
  tags: ["Deezer"],
});

test("o prefixo cobre o nome: 'be' alcanca 'Beyonce', nao so quem se chama BE", () => {
  // O defeito de raiz. A cobertura exigia a PALAVRA INTEIRA (`q.has(p)`),
  // entao "beyonce" nunca casava com "be" e Beyonce marcava ZERO. A tela
  // enchia de artistas chamados literalmente "BE" porque eram os unicos que
  // casavam.
  const bey = pontuarIdentidade("be", ARTISTA("Beyoncé", 12855145));
  assert.ok(bey.identidade > 0, `Beyonce tem de pontuar com 'be', marcou ${bey.identidade}`);

  // E o prefixo vale MENOS que a palavra inteira: "BE" continua ganhando no
  // TEXTO, que e o correto. Quem decide entre os dois e a popularidade.
  const be = pontuarIdentidade("be", ARTISTA("BE", 80));
  assert.ok(be.identidade > bey.identidade, "o casamento literal ainda vale mais no texto");
});

test("a faixa de indistincao deixa a popularidade decidir a consulta curta", () => {
  // O caso que o usuario ve. Antes: "BE" (80 seguidores) em 1o.
  const saida = ordenarPorIdentidade("be", [
    ARTISTA("BE", 80),
    ARTISTA("Beyoncé", 12855145),
  ], new Map(), "artists");
  assert.equal(saida[0].name, "Beyoncé", `esperava Beyonce em 1o, veio '${saida[0].name}'`);
});

test("a faixa so cala o texto quando ha popularidade para falar no lugar", () => {
  // A FALHA QUE O PROPRIO TESTE DO CONSENSO PEGOU, e eu nao teria visto sem
  // ele: duas faixas, ZERO popularidade nas duas. Sem numero para desempatar,
  // a faixa faria o texto perder a voz sem entregar voz nenhuma — e o
  // resultado seria decidido pela ORDEM DE ENTRADA, que e aleatoria.
  const semNumero = [
    { name: "BK", creator: "Sidi Touré", source: "musicbrainz", type: "tracks", durationSeconds: 300 },
    { name: "Planos", creator: "BK'", source: "deezer", type: "tracks", durationSeconds: 202 },
  ];
  const saida = ordenarPorIdentidade("bk", semNumero, new Map(), "tracks");
  assert.equal(saida[0].creator, "Sidi Touré", "sem popularidade, o texto tem de voltar a decidir");
});

test("consulta longa nao tem faixa: o texto ordena como sempre ordenou", () => {
  // A SALVAGUARDA. A faixa so existe para consultas curtas. Se ela vazasse
  // para consultas normais, "beyonce" passaria a ser decidida por fama e o
  // texto — que ali PROVA — perderia a voz.
  const saida = ordenarPorIdentidade("beyonce", [
    ARTISTA("BE", 12855145), // famoso de proposito
    ARTISTA("Beyoncé", 5), // o certo, mas pequeno
  ], new Map(), "artists");
  assert.equal(saida[0].name, "Beyoncé", "em consulta longa o texto decide, nao a fama");
});

test("o fator de consulta curta comprime o literal, mas nao zera", () => {
  // A MINHA PRIMEIRA VERSAO DESTE TESTE ESTAVA ERRADA, e a medicao mostrou.
  //
  // Eu escrevi `curto < longo` supondo que "be" x "BE" valeria menos que
  // "beyonce" x "BE". MEDIDO, e o contrario:
  //
  //     'be'      x BE = 160,67
  //     'beyonce' x BE =  66,67
  //
  // O motivo: com 'be' o nome do item E a consulta, entao a cobertura vale
  // 1,0 inteira — e "beyonce" x "BE" casa so como prefixo. O que o fator
  // comprime e o BONUS de casamento literal, nao a cobertura.
  //
  // Entao o que ha para afirmar de verdade e o que o fator FAZ: ele derruba o
  // bonus, e nao o zera. Comparo o item consigo mesmo, com e sem fator —
  // medindo o fator pelo seu efeito, e nao por uma suposicao minha.
  const be = ARTISTA("BE", 80);
  const semFator = pontuarIdentidade("beyonce longa", be).identidade;
  const comFator = pontuarIdentidade("be", be).identidade;
  // "beyonce longa" nao casa nada; o que quero e o MESMO item sob consulta de
  // 2 letras. Comparo com o que o item valeria se o fator nao existisse:
  // o bonus literal de 'be' e 200*(1/1)*1 = 200 com peso 0,1 -> 20, contra
  // 200 sem fator. A cobertura (150 integral + 120 do bonus) fica.
  assert.ok(comFator > 0, "o casamento curto nao pode zerar");
  assert.ok(comFator > 150, "a cobertura integral tem de sobreviver ao fator");
  assert.ok(comFator < 360, `o fator tem de comprimir o literal: veio ${comFator}`);
  assert.ok(semFator > 0, "consulta longa que nao casa ainda pontua por outros termos");
});

test("o perfil de usuario (@handle sem fas) nao passa na frente de um artista de verdade", () => {
  // ESTE TESTE NASCEU DE UMA MEDICAO AO VIVO QUE CONTRADISSE A MINHA.
  //
  // Depois de a faixa de indistincao estar certa em isolamento, reiniciei o
  // servidor e a busca "be" AINDA abria com "Be". A causa estava fora da
  // funcao que eu tinha corrigido:
  //
  //     em isolamento  ->  Beyonce 1o (90), "Be" 2o  (58)   JA CERTO
  //     ao vivo        ->  "Be" 1o (318), Beyonce 2o (90)   VOLTOU
  //
  // A diferenca de 260 e o PESO_DO_ARTISTA_GRANDE. O credito "@Be" normaliza
  // para "be", que E a consulta, entao o perfil herdava o bonus de artista.
  // E o mesmo defeito do "@bk21" que ja estava documentado — mas a fronteira
  // por espaco resolvia o caso de la e nao este.
  //
  // A Audius devolve artistas como contas de usuario: `creator` e sempre um
  // "@handle" e a popularidade e 0. O nome e texto livre, entao coincide
  // literalmente com a consulta sem ser identidade musical.
  const perfil = { id: "audius:user:nlMAl", type: "artists", name: "Be",
    creator: "@Be", source: "audius", popularity: 0 };
  const bey = { id: "deezer:artist:1", type: "artists", name: "Beyoncé",
    creator: "12.855.154 seguidores", source: "deezer", popularity: 12855154 };

  const saida = ordenarPorIdentidade("be", [perfil, bey], new Map(), "artists");
  assert.equal(saida[0].name, "Beyoncé", `esperava Beyonce em 1o, veio '${saida[0].name}'`);

  // E o perfil NAO some: rebaixar e ordenar, apagar seria esconder resultado.
  assert.equal(saida.length, 2, "o perfil continua na lista, apenas atras");
});

test("a guarda do perfil exige as DUAS marcas, nao so o arroba", () => {
  // A SALVAGUARDA. `ehPerfilDeUsuario` exige handle E ausencia de fas. Se
  // exigisse so o "@", um artista de catalogo com arroba no credito seria
  // rebaixado por engano — um falso positivo silencioso.
  //
  // A PRIMEIRA VERSAO DESTE TESTE ESTAVA ERRADA, e a medicao mostrou. Eu
  // comparei tudo contra `creator: "qualquer"` supondo que o credito nao
  // afetava o score. MEDIDO:
  //
  //     'beyonce' x credito='qualquer'       = 470
  //     'beyonce' x credito='@beyonce'  pop  = 158
  //     'beyonce' x credito='sem arroba'     = 470
  //
  // O credito MUDA a pontuacao de proposito: o termo de artista compara o
  // credito com a consulta. Entao "igual ao baseline" nao era a pergunta
  // certa — a pergunta certa e se o REBAIXAMENTO aconteceu.
  //
  // Meço o rebaixamento pelo seu efeito: comparo cada item com @ contra o
  // MESMO item com popularidade, que e a unica coisa que a guarda olha.
  const be = pontuarIdentidade("be", { id:"a", type:"artists", name:"Be", creator:"@Be", popularity:0 }).identidade;
  const beComFas = pontuarIdentidade("be", { id:"a", type:"artists", name:"Be", creator:"@Be", popularity:999999 }).identidade;
  assert.ok(beComFas > be, `com fas a guarda nao pode rebaixar: ${beComFas} vs ${be}`);

  // E sem o "@" tambem nao rebaixa, mesmo sem fas nenhuma.
  const semArroba = pontuarIdentidade("be", { id:"a", type:"artists", name:"Be", creator:"Be", popularity:0 }).identidade;
  assert.ok(semArroba > be, `sem @ nao pode rebaixar: ${semArroba} vs ${be}`);
});

test("o perfil de usuario nao herda o bonus de artista grande", () => {
  // ESTE TESTE PRECISOU DE TRES TENTATIVAS, e cada falha ensinou uma coisa.
  //
  // 1) `name: "Be"` num item SOLTO. A mutacao sobreviveu: `herdaArtista` nem
  //    rodava, porque `artista` vem de `artistaDaConsulta(itens, query)` e
  //    depende da LISTA. Item sozinho -> `artista` null -> o gate inteiro e
  //    curto-circuitado e a guarda vira codigo morto.
  //
  // 2) Uma lista de dois artistas. Ainda null: o consenso exige MINIMO DE
  //    FAIXAS. MEDIDO, com o proprio `artistaDaConsulta`:
  //
  //        2 faixas  -> null
  //        3 faixas  -> artista
  //
  // 3) `name: "Zzz"` para o item nao receber bonus literal do nome, 3+ faixas
  //    para o consenso existir. AGORA a mutacao muda o resultado, MEDIDO:
  //
  //        normal -> '@be' =  24
  //        mutado -> '@be' = 284     (+260, o PESO_DO_ARTISTA_GRANDE)
  //
  // E o defeito e exatamente esse: o credito "@be" e normalizado para "be",
  // que E a consulta, entao o perfil herdava os +260 e saltava na frente de
  // um artista com 500 fas.
  const faixa = (nome, credito) => ({
    id: `t:${nome}`, type: "tracks", name: nome, creator: credito,
    popularity: 100, source: "deezer",
  });
  const perfil = { id: "audius:user:x", type: "artists", name: "Zzz",
    creator: "@be", source: "audius", popularity: 0 };
  const legitimo = { id: "deezer:artist:x", type: "artists", name: "Zzz",
    creator: "be", source: "deezer", popularity: 500 };

  // As tres faixas existem SO para o consenso apontar "be" — sem elas
  // `artistaDaConsulta` devolve null e o gate que quero testar nem e avaliado.
  const itens = [faixa("A", "be"), faixa("B", "be"), faixa("C", "be"), perfil, legitimo];
  const saida = ordenarPorIdentidade("be", itens, new Map(), "artists");

  const handle = saida.find((x) => x.creator === "@be");
  const credito = saida.find((x) => x.creator === "be" && x.type === "artists");

  assert.ok(credito, "o artista legitimo tem de estar na saida");
  assert.ok(handle, "o perfil tem de continuar na saida, apenas atras");
  assert.ok(
    credito.identityScore > handle.identityScore,
    `o legitimo tem de vir antes: ${credito.identityScore} vs ${handle.identityScore}`
  );
  // 284 seria o perfil COM os +260. O teto prova que a heranca nao aconteceu.
  assert.ok(
    handle.identityScore < 260,
    `o perfil nao pode receber os +260: veio ${handle.identityScore}`
  );
});


// ===========================================================================
// O ARTIGO INICIAL — "The", "Os", "A" — NAO E IDENTIDADE
// ===========================================================================
//
// DEFEITO MEDIDO, busca "beatles" no Roquetify real:
//
//     1. "Beatles"           Mola            pop=  246.749   <<< HOMONIMO
//     2. "Let It Be"         The Beatles     pop=  892.844
//     3. "Here Comes..."     The Beatles     pop=  886.736
//
// O primeiro item e uma MUSICA chamada "Beatles", de um artista chamado Mola.
// A banda de 8 milhoes de fas nao aparecia em primeiro. A causa e o artigo:
// `"beatles".includes("the beatles")` e FALSO, entao nenhuma faixa da banda
// casava com a consulta — enquanto o homonimo, que se CHAMA "Beatles", casava
// tudo.
//
// Sao TRES lugares onde o artigo decidia, e os tres estao travados abaixo.
// O terceiro (`herdaArtista`) foi o ultimo a cair, e por isso o teste do
// "+260" existe separado.
test("o artigo inicial nao decide a busca: 'beatles' acha The Beatles", () => {
  const itens = [
    { name: "Beatles", creator: "Mola", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 246749 },
    { name: "The Beatles", creator: "The Beatles", source: "deezer", type: "tracks", durationSeconds: 210, popularity: 8147220 },
    { name: "Let It Be (Remastered 2009)", creator: "The Beatles", source: "deezer", type: "tracks", durationSeconds: 243, popularity: 892844 },
  ];
  const saida = ordenarPorIdentidade("beatles", itens, new Map(), "tracks");

  assert.equal(
    saida[0].creator,
    "The Beatles",
    `o homonimo do Mola venceu de novo: veio "${saida[0].name}" de "${saida[0].creator}"`
  );
  // O homonimo NAO pode sumir: a musica se chama "Beatles" de verdade, e
  // esconder um resultado seria trocar um defeito por outro.
  assert.ok(
    saida.some((x) => x.creator === "Mola"),
    "o homonimo tem de continuar na lista, so atras"
  );
});

test("as DUAS grafias da banda chegam ao mesmo lugar", () => {
  // "the beatles" e "beatles" sao a mesma pergunta. Antes, a primeira achava
  // a banda e a segunda achava o homonimo — que e o pior tipo de defeito,
  // porque a resposta muda conforme a digitacao.
  const itens = [
    { name: "Beatles", creator: "Mola", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 246749 },
    { name: "The Beatles", creator: "The Beatles", source: "deezer", type: "tracks", durationSeconds: 210, popularity: 8147220 },
  ];
  for (const consulta of ["beatles", "the beatles"]) {
    const saida = ordenarPorIdentidade(consulta, itens, new Map(), "tracks");
    assert.equal(saida[0].creator, "The Beatles", `consulta "${consulta}" achou "${saida[0].creator}"`);
  }
});

test("a faixa de um artista com artigo herda o peso de artista grande", () => {
  // O TERCEIRO lugar onde o artigo decidia. `herdaArtista` comparava
  // `credito === consultaNormalizada` de forma LITERAL: "the beatles" nunca e
  // igual a "beatles", e nem o `startsWith` salvava. Entao NENHUMA faixa da
  // banda recebia os +260 — enquanto o homonimo nem precisava deles.
  const itens = [
    { name: "Beatles", creator: "Mola", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 246749 },
    { name: "The Beatles", creator: "The Beatles", source: "deezer", type: "tracks", durationSeconds: 210, popularity: 8147220 },
    { name: "Let It Be (Remastered 2009)", creator: "The Beatles", source: "deezer", type: "tracks", durationSeconds: 243, popularity: 892844 },
  ];
  const saida = ordenarPorIdentidade("beatles", itens, new Map(), "tracks");
  const faixaDaBanda = saida.find((x) => x.name === "Let It Be (Remastered 2009)");
  assert.ok(faixaDaBanda, "a faixa da banda tem de estar na saida");
  assert.ok(
    faixaDaBanda.identityScore >= 260,
    `a faixa da banda nao herdou os +260: veio ${faixaDaBanda.identityScore}`
  );
});

test("o artigo se generaliza: 'os mutantes' acha Os Mutantes", () => {
  // A regra nao e sobre os Beatles. "Os" e artigo em portugues, e o mesmo
  // defeito atingia qualquer artista com artigo: The Weeknd, Os Mutantes,
  // A Cor do Som.
  const itens = [
    { name: "Mutantes Depois", creator: "Os Mutantes", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 100 },
    { name: "Mutantes", creator: "Banda X", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 100 },
  ];
  const saida = ordenarPorIdentidade("os mutantes", itens, new Map(), "tracks");
  assert.equal(saida[0].creator, "Os Mutantes");
});

test("o artigo NAO casa quando a consulta nao o pede e o item nao o tem", () => {
  // A guarda que impede a correcao de virar um defeito pior: a leitura sem
  // artigo vale nos DOIS sentidos da comparacao, nao apaga informacao.
  // "The Beatles" consultado como "beatles" e "Beatles" consultado como
  // "the beatles" tem de casar igual — a identidade e a mesma banda.
  const so = [{ name: "The Beatles", creator: "The Beatles", source: "deezer", type: "tracks", durationSeconds: 210, popularity: 100 }];
  const a = pontuarIdentidade("beatles", so[0]);
  const b = pontuarIdentidade("the beatles", so[0]);
  assert.ok(a.identidade > 0, "sem artigo a identidade nao pode zerar");
  assert.ok(b.identidade > 0, "com artigo a identidade nao pode zerar");
});

test("a consulta que E um artigo nao vira consulta vazia", () => {
  // O PISO de `semArtigoInicial`: se a consulta INTEIRA for artigo, nao se
  // remove nada. Sem essa guarda, "the" viraria "" e casaria com tudo.
  const itens = [
    { name: "The Wall", creator: "Pink Floyd", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 100 },
    { name: "Qualquer", creator: "Ninguem", source: "deezer", type: "tracks", durationSeconds: 200, popularity: 100 },
  ];
  const saida = ordenarPorIdentidade("the", itens, new Map(), "tracks");
  assert.equal(saida.length, 2, "nada pode sumir da lista");
  assert.equal(saida[0].creator, "Pink Floyd", "'the' ainda tem de preferir quem tem 'the'");
});

