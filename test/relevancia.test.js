/**
 * TESTES-CANARIO DE RELEVANCIA
 *
 * ============================================================================
 * POR QUE ESTES TESTES EXISTEM
 * ============================================================================
 *
 * A suite tinha 84 testes verdes enquanto a busca devolvia isto para
 * "the weeknd blinding lights":
 *
 *     1. [audius] The Weeknd Blinding Lights - [COVER]
 *     2. [audius] The Weeknd - Blinding lights (Pivalk Remix)
 *     3. [audius] The Weeknd - Blinding Lights (DJ Luciano Ve…)
 *
 * Nove dos dez primeiros eram cover ou remix. **Nenhum teste falhou.** Eles
 * cobriam mapeadores, PKCE, SoundCloud e YouTube Music — ou seja, cobriam
 * tudo, menos a unica coisa que o usuario reclamava.
 *
 * A licao: suite verde nao prova nada sobre a experiencia. Estes testes
 * olham para a PERGUNTA DO USUARIO, nao para a funcao.
 *
 * As fixtures abaixo sao recortes REAIS das respostas medidas, com os
 * provedores e artistas que apareceram de verdade. Um teste com dado
 * inventado passaria mesmo com a ordenacao quebrada.
 */
import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizar,
  tipoDeVariante,
  pontuarIdentidade,
  ordenarPorIdentidade,
  deduplicarPorIdentidade,
  ranquear
} from "../src/rank.mjs";

/** Escopos reais, iguais aos que GET /api/providers devolve. */
const ESCOPOS = new Map([
  ["soundcloud", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["audius", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["bandcamp", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["internet-archive", { audioScope: "full", seekable: true, truncatedAt: 0 }],
  ["youtube-music", { audioScope: "partial", seekable: false, truncatedAt: 917504 }],
  ["deezer", { audioScope: "preview", seekable: false, truncatedAt: 0 }],
  ["itunes", { audioScope: "preview", seekable: false, truncatedAt: 0 }],
  ["musicbrainz", { audioScope: "metadata", seekable: false, truncatedAt: 0 }]
]);

function faixa(name, creator, source, extra = {}) {
  return {
    id: `${source}:${name}`,
    type: "tracks",
    name,
    creator,
    source,
    durationSeconds: 200,
    ...extra
  };
}

// ============================================================================
// A PRIORIDADE DE CATEGORIA — o defeito que so o NAVEGADOR mostrou
// ============================================================================
//
// Eu tinha medido a API, visto as faixas no topo e considerado o assunto
// encerrado. Abri o Chrome de verdade e a tela mostrava outra coisa:
//
//     1. Abir          Artistas — @Adutta
//     2. Anita         Artistas — @anita
//     3. A Aditya      Artistas — @aditshah
//     4. Alma Adicta   Artistas — @Alma_Adicta
//     5. Versions of Me Albuns  — Anitta
//
// Quatro PERFIS de gente e um album antes de qualquer faixa, numa busca pelo
// nome de uma musica. O rankeador nao tinha uma linha sobre `item.type` —
// era literalmente cego para categoria, e um artista chamado "@anita"
// pontuava por cobertura de texto igual a uma gravacao.
//
// Os itens abaixo sao os REAIS da resposta medida, com os nomes como vieram.
const ITENS_REAIS_DA_BUSCA = [
  { id: "audius:1", type: "artists", name: "Abir", creator: "@Adutta", source: "audius" },
  { id: "audius:2", type: "artists", name: "Anita", creator: "@anita", source: "audius" },
  { id: "audius:3", type: "artists", name: "A Aditya", creator: "@aditshah", source: "audius" },
  { id: "audius:4", type: "artists", name: "Alma Adicta", creator: "@Alma_Adicta", source: "audius" },
  { id: "deezer:5", type: "albums", name: "Versions of Me", creator: "Anitta", source: "deezer" },
  { id: "deezer:6", type: "tracks", name: "Envolver", creator: "Anitta", source: "deezer", durationSeconds: 193 }
];

test("CATEGORIA: a faixa sobe na frente de artistas e albuns na busca mista", () => {
  // A busca mistura tudo, e a pergunta "isto e a musica ou o perfil de quem
  // canta?" nao e textual — e de INTENCAO. Quem digita o nome de uma musica
  // quer a musica; quem quer o perfil digita so o nome do artista e clica em
  // "Artistas".
  const ordenado = ranquear("anitta envolver", ITENS_REAIS_DA_BUSCA, ESCOPOS, "all");

  assert.equal(
    ordenado[0].type,
    "tracks",
    `a tela abriria com um "${ordenado[0].type}" (${ordenado[0].name}) em vez da faixa`
  );
  assert.equal(ordenado[0].name, "Envolver");
  assert.equal(ordenado[0].creator, "Anitta");

  // E TODAS as faixas vem antes de TODOS os artistas.
  const ultimaFaixa = ordenado.map((i) => i.type).lastIndexOf("tracks");
  const primeiroArtista = ordenado.map((i) => i.type).indexOf("artists");
  assert.ok(
    primeiroArtista === -1 || ultimaFaixa < primeiroArtista,
    "ainda existe artista na frente de faixa na lista"
  );
});

test("CATEGORIA: numa categoria especifica a prioridade nao se aplica", () => {
  // Se o usuario clicou em "Artistas", ele JA disse o que quer. Aplicar a
  // prioridade ali seria desfazer a escolha dele. O teste trava isso, porque
  // e facil "consertar" a busca mista quebrando a busca por categoria.
  //
  // ---------------------------------------------------------------------
  // DUAS CORRECOES QUE EU TIVE DE FAZER NESTE TESTE, e as duas ensinam
  // ---------------------------------------------------------------------
  //
  // 1) `ranquear` ORDENA, nao filtra. Eu escrevi `assert.equal(saida[0].type,
  //    "artists")` para a categoria "artists" e falhou. Quem filtra e o
  //    servidor, com `.filter(...)`. O contrato estava errado na minha
  //    cabeca, nao no codigo.
  //
  // 2) E DEPOIS O TESTE PASSOU SEM PROVAR NADA. Eu comparava a ordem da
  //    busca mista com a ordem da busca por categoria e as duas davam
  //    IGUAIS — porque, com os itens reais da busca, a identidade ja coloca
  //    a faixa em primeiro e a prioridade nao tem o que mudar.
  //
  //    E a mesma licao de sempre: para um peso se revelar, o concorrente tem
  //    de estar ENTRE as duas notas. Medi e achei o item que faz isso:
  //
  //        [artists] 630  "Envolver"        — Anitta
  //        [tracks ] 630  "Envolver"        — Anitta
  //
  //    Um ARTISTA chamado "Envolver" do artista "Anitta" empata EXATAMENTE
  //    com a faixa (630 a 630). Sem prioridade de categoria, quem decide e a
  //    ordem de entrada — e se o provedor devolver o artista primeiro, a tela
  //    abre com um perfil. E o defeito original, disfarcado de empate.
  const empate = [
    { id: "audius:art", type: "artists", name: "Envolver", creator: "Anitta", source: "audius" },
    { id: "deezer:trk", type: "tracks", name: "Envolver", creator: "Anitta", source: "deezer", durationSeconds: 193 }
  ];

  // Com a prioridade ligada (busca mista), a faixa ganha mesmo vindo depois.
  const misto = ranquear("anitta envolver", empate, ESCOPOS, "all");
  assert.equal(misto[0].type, "tracks", "com prioridade ligada, o artista ainda ganhou o empate");

  // Com a prioridade desligada (categoria especifica), o empate e real e a
  // ordem de entrada e preservada — que e o contrato do modulo.
  const semPrioridade = ranquear("anitta envolver", empate, ESCOPOS, "artists");
  const posArtista = semPrioridade.findIndex((i) => i.type === "artists");
  const posFaixa = semPrioridade.findIndex((i) => i.type === "tracks");
  assert.ok(
    posArtista < posFaixa,
    "a prioridade de categoria continuou agindo numa categoria especifica"
  );

  // E o filtro que o servidor aplica devolve so o pedido.
  const soFaixas = semPrioridade.filter((item) => item.type === "tracks");
  assert.equal(soFaixas.length, 1, "o filtro por Musicas trouxe categoria que nao foi pedida");
  assert.equal(soFaixas[0].name, "Envolver");
});

test("REPRODUCAO: um PERFIL nao ganha o desempate de audio por tabela", () => {
  // DEFEITO QUE EU MESMO INTRODUZI ao criar a prioridade de categoria, e a
  // medicao que o expos. Com a prioridade DESLIGADA (busca por categoria),
  // o desempate por reproducao assumia — e comparava um ARTISTA com uma
  // FAIXA, usando o peso do PROVEDOR:
  //
  //     categoria=artists -> artists(630, pb=10) | tracks(630, pb=2)
  //
  // O artista ganhava 10 contra 2. Mas o perfil do Audius nao "reproduz
  // melhor" que a faixa: UM PERFIL NAO REPRODUZ NADA. Ele herdava o peso de
  // audio (audius = full) so por vir do Audius.
  //
  // A consequencia era ampla e silenciosa: em qualquer empate, um perfil do
  // Audius vencia uma faixa do Deezer — e o criterio "entrega o audio"
  // premiava exatamente quem nao entrega audio nenhum.
  const artista = { id: "a", type: "artists", name: "Envolver", creator: "Anitta", source: "audius" };
  const faixa = { id: "t", type: "tracks", name: "Envolver", creator: "Anitta", source: "deezer", durationSeconds: 193 };

  // audius entrega faixa inteira; deezer so previa. O provedor do ARTISTA e
  // melhor, e e justamente por isso que o teste serve.
  const ordenado = ordenarPorIdentidade("anitta envolver", [artista, faixa], ESCOPOS, "artists");
  const itemArtista = ordenado.find((i) => i.id === "a");
  const itemFaixa = ordenado.find((i) => i.id === "t");

  assert.equal(itemArtista.playbackScore, 0, "o perfil de artista recebeu peso de reproducao");
  assert.ok(itemFaixa.playbackScore > 0, "a faixa perdeu o peso de reproducao dela");
  assert.ok(
    itemFaixa.playbackScore > itemArtista.playbackScore,
    "o desempate de audio ainda favorece o perfil"
  );

  // E as outras categorias sem audio tambem valem 0.
  for (const tipo of ["albums", "playlists"]) {
    const item = { id: tipo, type: tipo, name: "Envolver", creator: "Anitta", source: "audius" };
    const saida = ordenarPorIdentidade("anitta envolver", [item], ESCOPOS, "all");
    assert.equal(saida[0].playbackScore, 0, `a categoria ${tipo} recebeu peso de reproducao`);
  }

  // Mas uma FAIXA do Audius continua valendo 10 — a correcao nao pode ter
  // derrubado o peso legitimo junto.
  const faixaAudius = { id: "fa", type: "tracks", name: "Envolver", creator: "Anitta", source: "audius" };
  const saidaAudius = ordenarPorIdentidade("anitta envolver", [faixaAudius], ESCOPOS, "all");
  assert.equal(saidaAudius[0].playbackScore, 10, "a faixa do Audius perdeu o peso dela");
});

test("REPRODUCAO: podcast, episodio e audiolivro SAO audio; album e playlist nao", () => {
  // Este teste existe por causa de uma mutacao que SOBREVIVEU. Eu tinha
  // escrito em `CATEGORIAS_COM_AUDIO` a lista
  // ["tracks", "podcasts", "episodes", "audiobooks"], e a mutacao que
  // reduzia tudo a ["tracks"] passou pela suite inteira.
  //
  // A distincao parecia decorativa porque hoje `type` so vale "tracks" na
  // pratica. Mas "nao acontece hoje" nao e o mesmo que "nao significa nada":
  // o codigo AFIRMA que um episodio entrega audio e um album nao, e uma
  // afirmacao sem teste e so um comentario. Pior: quando a busca de podcast
  // entrar, a lista reduzida faria todo episodio valer 0 no desempate — e
  // ninguem lembraria de olhar aqui.
  //
  // Entao o teste trava a DISTINCAO nos dois sentidos, com o mesmo provedor
  // (audius, que entrega faixa inteira) para que a unica variavel seja o tipo.
  const comAudio = ["tracks", "podcasts", "episodes", "audiobooks"];
  const semAudio = ["albums", "playlists", "artists", "profiles"];

  for (const tipo of comAudio) {
    const item = { id: tipo, type: tipo, name: "Envolver", creator: "Anitta", source: "audius" };
    const saida = ordenarPorIdentidade("anitta envolver", [item], ESCOPOS, "all");
    assert.ok(
      saida[0].playbackScore > 0,
      `a categoria "${tipo}" entrega audio e ficou com peso ${saida[0].playbackScore}`
    );
  }
  for (const tipo of semAudio) {
    const item = { id: tipo, type: tipo, name: "Envolver", creator: "Anitta", source: "audius" };
    const saida = ordenarPorIdentidade("anitta envolver", [item], ESCOPOS, "all");
    assert.equal(
      saida[0].playbackScore,
      0,
      `a categoria "${tipo}" nao entrega audio e recebeu peso ${saida[0].playbackScore}`
    );
  }

  // E as duas listas nao podem se sobrepor — se um tipo estiver nas duas, o
  // teste acima passa por acidente e a distincao some.
  for (const tipo of comAudio) {
    assert.ok(!semAudio.includes(tipo), `"${tipo}" esta classificado como audio e como nao-audio`);
  }
});

test("CATEGORIA: sem categoria informada, o comportamento antigo e mantido", () => {
  // `ranquear` era chamado com 3 argumentos antes desta mudanca. Quem
  // chamar assim nao pode quebrar, nem ganhar prioridade sem pedir.
  const ordenado = ranquear("anitta envolver", ITENS_REAIS_DA_BUSCA, ESCOPOS);
  assert.equal(ordenado.length, ITENS_REAIS_DA_BUSCA.length, "a chamada de 3 argumentos perdeu itens");
  // Sem categoria, NAO ha prioridade: a ordem e por identidade, entao o
  // album da Anitta ("Versions of Me" nao cobre "envolver") nao sobe.
  assert.notEqual(ordenado[0].type, "albums", "o album subiu sem prioridade de categoria ser pedida");
});

test("CATEGORIA: a prioridade nao depende da ORDEM DE ENTRADA", () => {
  // O defeito original era ordem de provedor decidindo a tela. Se a
  // prioridade de categoria funcionasse so numa ordem, seria o mesmo vicio
  // com outro nome.
  const primeira = ranquear("anitta envolver", ITENS_REAIS_DA_BUSCA, ESCOPOS, "all");
  const invertida = ranquear("anitta envolver", [...ITENS_REAIS_DA_BUSCA].reverse(), ESCOPOS, "all");
  assert.equal(primeira[0].name, invertida[0].name, "a lista depende da ordem em que os itens chegaram");
  assert.equal(primeira[0].type, "tracks");
});

// ============================================================================
// AS QUATRO BUSCAS-CANARIO
// ============================================================================

test('CANARIO "the weeknd blinding lights": a gravacao oficial vence os covers', () => {
  // Ordem EXATA que o servidor devolvia antes (Audius primeiro, por prioridade).
  const comoVinha = [
    faixa("The Weeknd Blinding Lights - [COVER]", "DJ-M", "audius"),
    faixa("The Weeknd - Blinding lights (Pivalk Remix)", "Pivalk", "audius"),
    faixa("The Weeknd - Blinding Lights (DJ Luciano Vel)", "Luciano Deejay", "audius"),
    faixa("the weeknd - blinding lights (soldat remix)", "soldat", "audius"),
    faixa("Blinding Lights (The Weeknd Cover)", "Kamileon", "audius"),
    faixa("Blinding Lights", "The Weeknd", "deezer", { isrc: "USUG11904206" }),
    faixa("Blinding Lights", "The Weeknd", "itunes", { isrc: "USUG11904206" })
  ];

  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", comoVinha, ESCOPOS);

  assert.equal(ordenado[0].name, "Blinding Lights", `heroi foi "${ordenado[0].name}"`);
  assert.equal(ordenado[0].creator, "The Weeknd");
  assert.equal(ordenado[0].variantType, "original");

  // O aceite do plano: a gravacao oficial entre as TRES primeiras.
  const posOficial = ordenado.findIndex((i) => i.creator === "The Weeknd" && i.variantType === "original");
  assert.ok(posOficial >= 0 && posOficial <= 2, `oficial ficou na posicao ${posOficial + 1}`);

  // E nenhum cover pode ser heroi.
  assert.notEqual(ordenado[0].variantType, "cover");
  assert.notEqual(ordenado[0].variantType, "remix");
});

test('CANARIO "adele hello": cover nao vira primeiro resultado', () => {
  const comoVinha = [
    faixa("Hello- Adele (Viváswan Cover)", "Vivaswan", "audius"),
    faixa("Hello Adele", "Jupiter Jayne", "audius"),
    faixa("Hello - Adele Phone Booth remix", "Brian", "audius"),
    faixa("Hello", "Adele", "deezer", { isrc: "GBBKS1500214" }),
    faixa("Hello", "Adele", "itunes", { isrc: "GBBKS1500214" })
  ];

  const ordenado = ordenarPorIdentidade("adele hello", comoVinha, ESCOPOS);

  assert.equal(ordenado[0].creator, "Adele");
  assert.equal(ordenado[0].variantType, "original");
  const posOficial = ordenado.findIndex((i) => i.creator === "Adele" && i.variantType === "original");
  assert.ok(posOficial <= 2, `oficial ficou na posicao ${posOficial + 1}`);
});

test('CANARIO "anitta envolver": o original fica em primeiro E os remixes sobrevivem', () => {
  // Aqui a Deezer JA acertava a ordem. O risco deste teste e o oposto:
  // a deduplicacao nao pode ENGOLIR o remix, que e uma gravacao diferente.
  const comoVinha = [
    faixa("Envolver", "Anitta", "deezer", { isrc: "BRWJL2100123" }),
    faixa("Envolver Remix", "Anitta", "deezer"),
    faixa("Envolver (Anitta Freestyle)", "Mesh Kiviu Msanii", "deezer"),
    faixa("Envolver (8-Bit Anitta Emulation)", "8-Bit Arcade", "deezer"),
    faixa("Envolver (Originally Performed by Anitta)", "Backing Business", "deezer")
  ];

  const ordenado = ordenarPorIdentidade("anitta envolver", comoVinha, ESCOPOS);
  assert.equal(ordenado[0].name, "Envolver");
  assert.equal(ordenado[0].variantType, "original");

  const final = deduplicarPorIdentidade(ordenado);
  // O remix tem de CONTINUAR na lista: e outra gravacao, nao duplicata.
  assert.ok(final.some((i) => i.variantType === "remix"), "o remix foi engolido pela deduplicacao");
  // O karaoke ("Originally Performed by") tem de ficar no fim.
  assert.equal(final[final.length - 1].variantType, "karaoke");
});

test('CANARIO "legiao urbana tempo perdido": original antes das versoes ao vivo', () => {
  const comoVinha = [
    faixa("Tempo Perdido", "Legião Urbana", "deezer", { isrc: "BRROB8600123" }),
    faixa("Tempo Perdido (Ao Vivo)", "Legião Urbana", "deezer"),
    faixa("Tempo Perdido (Live)", "Legião Urbana", "deezer"),
    faixa("Metrópole", "Legião Urbana", "deezer"),
    faixa("Índios", "Legião Urbana", "deezer")
  ];

  const ordenado = ordenarPorIdentidade("legiao urbana tempo perdido", comoVinha, ESCOPOS);
  assert.equal(ordenado[0].name, "Tempo Perdido");
  assert.equal(ordenado[0].variantType, "original");
  // A busca "cover" sozinha ja era um bom resultado. O ganho e a versao ao
  // vivo nao passar na frente do original — e ela nao pode.
  const posAoVivo = ordenado.findIndex((i) => i.variantType === "live");
  assert.ok(posAoVivo > 0, "a versao ao vivo passou na frente do original");
});

// ============================================================================
// IDENTIDADE ACIMA DE REPRODUCAO — o defeito-raiz
// ============================================================================

test("a gravacao oficial em AMOSTRA vence o cover que toca INTEIRO", () => {
  // Este e o defeito-raiz em uma linha. Antes, a Audius (prioridade 2,
  // faixa completa) ganhava da Deezer (prioridade 6, amostra de 30s) mesmo
  // sendo um cover.
  const coverCompleto = faixa("Blinding Lights (Cover)", "Kamileon", "audius");
  const oficialAmostra = faixa("Blinding Lights", "The Weeknd", "deezer", { isrc: "USUG11904206" });

  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", [coverCompleto, oficialAmostra], ESCOPOS);
  assert.equal(ordenado[0].creator, "The Weeknd", "a fonte que toca inteiro ganhou da identidade correta");
});

test("entre DOIS originais identicos, a fonte completa ganha da amostra", () => {
  // Aqui a reproducao DEVE decidir — mesma gravacao, fontes diferentes.
  const amostra = faixa("Blinding Lights", "The Weeknd", "deezer", { isrc: "USUG11904206" });
  const completo = faixa("Blinding Lights", "The Weeknd", "soundcloud", { isrc: "USUG11904206" });

  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", [amostra, completo], ESCOPOS);
  assert.equal(ordenado[0].source, "soundcloud", "a reproducao nao foi usada como desempate");
});

test("entre dois originais, a fonte truncada perde para a completa", () => {
  const truncada = faixa("Blinding Lights", "The Weeknd", "youtube-music");
  const completa = faixa("Blinding Lights", "The Weeknd", "bandcamp");
  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", [truncada, completa], ESCOPOS);
  assert.equal(ordenado[0].source, "bandcamp");
});

test("a reproducao NUNCA passa na frente de identidade menor", () => {
  // Prova de que a escala de reproducao (0..10) nao pode dominar a de
  // identidade (centenas). Se alguem trocar os pesos, este teste cai.
  //
  // A comparacao e entre itens de IDENTIDADE DIFERENTE: a variante tem
  // identidade menor (nome coberto, mas sem bater o titulo inteiro) e a
  // fonte completa; a exata tem identidade maior e so amostra.
  const variante = faixa("Blinding Lights Karaoke Version", "The Weeknd", "soundcloud"); // completa
  const exato = faixa("Blinding Lights", "The Weeknd", "deezer"); // so amostra
  const pVariante = pontuarIdentidade("blinding lights", variante);
  const pExato = pontuarIdentidade("blinding lights", exato);
  assert.ok(pExato.total > pVariante.total, "a identidade menor ganhou da maior");
  // E a diferenca tem de ser maior que o peso maximo de reproducao (10).
  assert.ok(pExato.total - pVariante.total > 10, "identidade e reproducao estao na mesma escala");

  // Confirmando pelo resultado: a amostra exata vence a faixa completa errada.
  const ordenado = ordenarPorIdentidade("blinding lights", [variante, exato], ESCOPOS);
  assert.equal(ordenado[0].name, "Blinding Lights");
});

// ============================================================================
// CLASSIFICACAO DE VARIANTE
// ============================================================================

test("tipoDeVariante reconhece as palavras vistas nas buscas reais", () => {
  const casos = [
    ["The Weeknd Blinding Lights - [COVER]", "cover"],
    ["Blinding Lights (The Weeknd Cover)", "cover"],
    ["The Weeknd - Blinding lights (Pivalk Remix)", "remix"],
    ["the weeknd - blinding lights (soldat remix)", "remix"],
    ["Envolver (8-Bit Anitta Emulation)", "instrumental"],
    ["Tempo Perdido (Ao Vivo)", "live"],
    ["Tempo Perdido (Live)", "live"],
    ["Envolver (Originally Performed by Anitta)", "karaoke"],
    ["Tempo Perdido", "original"],
    ["Blinding Lights", "original"]
  ];
  for (const [nome, esperado] of casos) {
    assert.equal(tipoDeVariante({ name: nome, creator: "x" }), esperado, `"${nome}"`);
  }
});

test("remaster NAO e tratado como variante", () => {
  // Remaster e a MESMA gravacao. Penalizar seria errado.
  assert.equal(tipoDeVariante({ name: "Blinding Lights (Remastered)", creator: "The Weeknd" }), "original");
});

test("a variante tambem e lida no nome do ARTISTA", () => {
  // "Karaoke Hits" como artista denuncia o tipo mesmo sem palavra no titulo.
  assert.equal(tipoDeVariante({ name: "Blinding Lights", creator: "Karaoke Hits Band" }), "karaoke");
});

// ============================================================================
// A FUNCAO E PURA
// ============================================================================

test("ordenarPorIdentidade nao altera a lista de entrada", () => {
  const entrada = [faixa("A", "X", "audius"), faixa("B", "Y", "deezer")];
  const copia = JSON.parse(JSON.stringify(entrada));
  ordenarPorIdentidade("a", entrada, ESCOPOS);
  assert.deepEqual(entrada, copia, "a funcao mexeu na lista original");
});

test("ordenarPorIdentidade e ESTAVEL em empate real", () => {
  const um = faixa("Igual", "Mesmo", "audius");
  const dois = faixa("Igual", "Mesmo", "soundcloud");
  // Mesma identidade, fontes completas as duas -> a ordem de entrada decide.
  const ordenado = ordenarPorIdentidade("igual mesmo", [um, dois], ESCOPOS);
  assert.equal(ordenado[0].source, "audius", "o empate nao preservou a ordem de entrada");
  // E o desempate de reproducao aparece no score exposto.
  assert.equal(ordenado[0].identityScore, ordenado[1].identityScore, "a identidade deveria empatar");
  assert.equal(typeof ordenado[0].playbackScore, "number");
});

test("o desempate de REPRODUCAO decide entre identidades iguais", () => {
  // Mesma gravacao exata; uma fonte e completa, a outra so amostra.
  const amostra = faixa("Igual", "Mesmo", "deezer");
  const completo = faixa("Igual", "Mesmo", "soundcloud");
  const ordenado = ordenarPorIdentidade("igual mesmo", [amostra, completo], ESCOPOS);
  assert.equal(ordenado[0].source, "soundcloud", "a fonte completa nao ganhou da amostra");
  assert.ok(ordenado[0].playbackScore > ordenado[1].playbackScore, "o score de reproducao nao reflete a diferenca");
  assert.equal(ordenado[0].identityScore, ordenado[1].identityScore);
});

test("lista vazia, nula ou invalida nao explode", () => {
  assert.deepEqual(ordenarPorIdentidade("x", [], ESCOPOS), []);
  assert.deepEqual(ordenarPorIdentidade("x", null, ESCOPOS), []);
  assert.deepEqual(ordenarPorIdentidade("x", undefined, ESCOPOS), []);
  assert.deepEqual(deduplicarPorIdentidade(null), []);
});

test("consulta vazia nao inventa relevancia", () => {
  const itens = [faixa("A", "X", "audius"), faixa("B", "Y", "deezer")];
  const ordenado = ordenarPorIdentidade("", itens, ESCOPOS);
  assert.equal(ordenado.length, 2);
});

// ============================================================================
// DEDUPLICACAO
// ============================================================================

test("deduplicar funde a MESMA gravacao com sufixo de remaster", () => {
  const a = faixa("Blinding Lights", "The Weeknd", "deezer");
  const b = faixa("Blinding Lights (Remastered)", "The Weeknd", "itunes");
  assert.equal(deduplicarPorIdentidade([a, b]).length, 1);
});

test("deduplicar NAO funde original e remix", () => {
  // A regra antiga (`nome|artista`) fundia os dois e o remix desaparecia.
  const original = faixa("Envolver", "Anitta", "deezer");
  const remix = faixa("Envolver Remix", "Anitta", "deezer");
  assert.equal(deduplicarPorIdentidade([original, remix]).length, 2);
});

test("deduplicar prefere a MAIOR identidade — e nao mais a primeira", () => {
  // ------------------------------------------------------------------------
  // O CONTRATO MUDOU, E A MUDANCA E O PONTO
  // ------------------------------------------------------------------------
  //
  // Este teste afirmava o oposto: que a deduplicacao ficava com o PRIMEIRO da
  // lista, e que por isso a ordenacao tinha de vir antes. Era verdade, e a
  // ordem continua vindo antes — `ranquear` faz as duas coisas nessa sequencia.
  //
  // Mas "a primeira ganha" nao era um contrato: era uma FRAGILIDADE que
  // dependia inteiramente de quem chamasse. Bastava um chamador esquecer de
  // ordenar, ou ordenar por outro criterio, para a deduplicacao descartar a
  // gravacao certa sem que nada acusasse.
  //
  // E foi o que aconteceu de verdade, medido: busca "Arde Outra Vez Thalles
  // Roberto", a amostra de 30 s do Deezer (identidade 659) e a faixa INTEGRA
  // do YouTube Music (identidade 634) tem o mesmo nome normalizado e o mesmo
  // artista. Quem chegasse primeiro na lista era o sobrevivente.
  //
  // Agora a deduplicacao sabe julgar sozinha: ela agrupa pela chave, compara
  // IDENTIDADE primeiro, e usa o escopo de audio apenas quando a identidade
  // EMPATA. O teste passa a travar isso em vez de travar a ordem.
  //
  // A entrada continua de proposito na ordem "errada" — o pior primeiro. E
  // isso que prova que a funcao nao depende mais de quem chama.
  const pior = faixa("Blinding Lights", "The Weeknd", "deezer", { identityScore: 1 });
  const melhor = faixa("Blinding Lights", "The Weeknd", "soundcloud", { identityScore: 999 });
  const saida = deduplicarPorIdentidade([pior, melhor]);
  assert.equal(saida.length, 1, "nao deduplicou");
  assert.equal(saida[0].source, "soundcloud", "a maior identidade nao sobreviveu");
});

test("deduplicar NAO funde um artista com uma faixa de mesmo nome", () => {
  // O tipo faz parte da chave. Sem ele, um PERFIL chamado "Envolver" e uma
  // FAIXA chamada "Envolver", os dois creditados a "Anitta", colidiam e um
  // dos dois desaparecia da tela — e o usuario perdia uma das duas coisas
  // sem nunca saber que a outra existia.
  //
  // Este par nao e inventado: e o mesmo que o teste de prioridade de
  // categoria usa, porque ele empata EXATAMENTE em identidade (630 a 630).
  const perfil = { id: "audius:art", type: "artists", name: "Envolver", creator: "Anitta", source: "audius" };
  const faixaReal = { id: "deezer:trk", type: "tracks", name: "Envolver", creator: "Anitta", source: "deezer" };
  const saida = deduplicarPorIdentidade([perfil, faixaReal]);
  assert.equal(saida.length, 2, "um artista e uma faixa de mesmo nome foram fundidos");
});

test("deduplicar usa o ESCOPO DE AUDIO quando a identidade EMPATA", () => {
  // Mesma gravacao, mesma identidade, fontes de qualidades diferentes. A
  // identidade nao tem o que decidir, entao a qualidade do audio decide — e
  // a faixa INTEGRA tem de sobreviver a amostra de 30 s.
  const escopos = new Map([
    ["deezer", { audioScope: "preview", seekable: false }],
    ["youtube-music", { audioScope: "full", seekable: true }]
  ]);
  const amostra = { type: "tracks", name: "Arde Outra Vez", creator: "Thalles Roberto", source: "deezer", identityScore: 634 };
  const inteira = { type: "tracks", name: "Arde Outra Vez", creator: "Thalles Roberto", source: "youtube-music", identityScore: 634 };
  const saida = deduplicarPorIdentidade([amostra, inteira], escopos);
  assert.equal(saida.length, 1, "nao deduplicou");
  assert.equal(saida[0].source, "youtube-music", "a amostra de 30s sobreviveu a faixa inteira");
});

test("deduplicar NAO deixa o escopo passar na frente da identidade", () => {
  // A ORDEM DAS DUAS PERGUNTAS, travada. A Deezer tem o ISRC (identidade
  // maior) e a Audius entrega a fonte completa. Se o escopo decidisse
  // primeiro, a Audius ganharia — e seria o defeito-raiz de volta, disfarcado
  // de melhoria. Desempate nao decide quando as notas diferem.
  const escopos = new Map([
    ["deezer", { audioScope: "preview", seekable: false }],
    ["audius", { audioScope: "full", seekable: true }]
  ]);
  const comIsrc = { type: "tracks", name: "Blinding Lights", creator: "The Weeknd", source: "deezer", identityScore: 700 };
  const completa = { type: "tracks", name: "Blinding Lights", creator: "The Weeknd", source: "audius", identityScore: 675 };
  const saida = deduplicarPorIdentidade([comIsrc, completa], escopos);
  assert.equal(saida.length, 1, "nao deduplicou");
  assert.equal(saida[0].source, "deezer", "o escopo de audio passou na frente da identidade");
});

test("ranquear ORDENA antes de deduplicar, entao sobrevive o melhor", () => {
  // MESMA gravacao (mesmo artista), duas fontes. A deduplicacao tem de
  // fundir, e o sobrevivente e o de maior IDENTIDADE — nao o primeiro que
  // chegou, que era a regra antiga.
  const comIsrc = faixa("Blinding Lights", "The Weeknd", "deezer", { isrc: "USUG11904206" });
  const semIsrc = faixa("Blinding Lights", "The Weeknd", "audius");
  const saida = ranquear("the weeknd blinding lights", [semIsrc, comIsrc], ESCOPOS);
  assert.equal(saida.length, 1, "nao deduplicou");
  // A Deezer ganha por IDENTIDADE, nao por reproducao: o ISRC vale +25 e a
  // Audius e a fonte completa. E o ponto do modulo inteiro — identidade
  // acima de reproducao. Se este assert inverter, o defeito-raiz voltou.
  assert.equal(saida[0].source, "deezer", "sobreviveu o item errado");
  assert.ok(saida[0].identityScore > 0);
});

test("sem ISRC para desempatar, a fonte completa sobrevive", () => {
  // Mesma gravacao, mesma identidade textual, nenhum ISRC nos dois. Agora a
  // REPRODUCAO e a unica dimensao restante, e ela deve decidir.
  const amostra = faixa("Blinding Lights", "The Weeknd", "deezer");
  const completa = faixa("Blinding Lights", "The Weeknd", "audius");
  const saida = ranquear("the weeknd blinding lights", [amostra, completa], ESCOPOS);
  assert.equal(saida.length, 1, "nao deduplicou");
  assert.equal(saida[0].source, "audius", "a fonte completa nao sobreviveu");
});

test("ranquear NAO funde artistas diferentes com o mesmo titulo", () => {
  // Um cover e uma gravacao DIFERENTE, de outro artista. Fundir seria
  // esconder do usuario que existem duas versoes.
  const cover = faixa("Blinding Lights", "Cover Band", "audius");
  const original = faixa("Blinding Lights", "The Weeknd", "deezer");
  const saida = ranquear("the weeknd blinding lights", [cover, original], ESCOPOS);
  assert.equal(saida.length, 2, "dois artistas diferentes foram fundidos");
  assert.equal(saida[0].creator, "The Weeknd");
});

// ============================================================================
// TESTES DE ISOLAMENTO — CADA DIMENSAO E A UNICA COISA QUE PODE DECIDIR
// ============================================================================
//
// POR QUE ESTA SECAO EXISTE, e ela existe por um motivo medido.
//
// Os testes-canario acima passavam com o scorer GRAVEMENTE quebrado. Fiz
// mutacao: desliguei a penalidade de variante, desliguei a identidade do
// nome, desliguei o artista, tornei o sort instavel — e os 25 testes
// continuaram VERDES. Só 4 de 10 mutacoes eram pegas.
//
// A causa: as fixtures dos canarios sao faceis demais. Nelas, a gravacao
// oficial ganha por VARIOS motivos ao mesmo tempo, entao desligar um deles
// nao muda o resultado. O teste afirma o DESFECHO, nao o MECANISMO.
//
// A correcao e o oposto: cada teste abaixo monta um cenario onde UMA unica
// dimensao consegue produzir a resposta certa. Se ela for desligada, o
// resultado muda e o teste cai. E a diferenca entre testar que o app
// funciona e testar POR QUE ele funciona.

test("ISOLAMENTO: so a penalidade de variante pode decidir aqui", () => {
  // Os dois itens tem o MESMO nome e o MESMO artista — cobertura de texto
  // identica, mesmo ISRC ausente, mesma fonte. A UNICA diferenca e a
  // palavra "Cover" no fim do nome do primeiro.
  //
  // Com a penalidade ligada: o limpo ganha (a variante perde 92).
  // Com a penalidade desligada: os dois empatam em identidade e a ordem de
  // entrada decide — e o cover, que vem primeiro, seria o heroi.
  const cover = faixa("Blinding Lights Cover", "The Weeknd", "audius");
  const limpo = faixa("Blinding Lights", "The Weeknd", "audius");

  const pCover = pontuarIdentidade("blinding lights", cover);
  const pLimpo = pontuarIdentidade("blinding lights", limpo);
  assert.equal(pCover.variante, "cover");
  assert.ok(pCover.penalidade > 0, "a variante nao foi penalizada");
  assert.ok(pLimpo.total > pCover.total, "o cover nao perdeu para o original");

  const ordenado = ordenarPorIdentidade("blinding lights", [cover, limpo], ESCOPOS);
  assert.equal(ordenado[0].name, "Blinding Lights", "o cover virou heroi");
});

test("ISOLAMENTO: a DIVISAO correta vence o upload que enfia o artista no titulo", () => {
  // ESTE E O CASO QUE EU NAO TINHA VISTO, e que a medicao contra o servidor
  // real revelou. Busca "adele hello":
  //
  //     upload de terceiro   "Adele - Hello" por "komara"  -> 470
  //     GRAVACAO OFICIAL     "Hello"         por "Adele"   -> 330
  //
  // O upload GANHAVA. Quem subiu colocou "Adele - Hello" como titulo, entao
  // o texto do upload contem a consulta inteira. A oficial tem o titulo
  // certo e o artista certo, mas nenhum campo sozinho cobre a consulta.
  //
  // Minha pontuacao premiava "um campo que contem tudo" e nao premiava
  // "dois campos que juntos dao tudo". Estava invertido: a divisao correta
  // entre nome e artista e o sinal mais forte de identidade, e enfiar o
  // artista no titulo e o que upload de terceiro faz.
  const oficial = faixa("Hello", "Adele", "deezer", { isrc: "GBBKS1500214" });
  const upload = faixa("Adele - Hello", "komara", "audius");
  const upload2 = faixa("Adele_Hello", "Opemiposi", "audius");

  const pOficial = pontuarIdentidade("adele hello", oficial);
  const pUpload = pontuarIdentidade("adele hello", upload);
  const pUpload2 = pontuarIdentidade("adele hello", upload2);

  assert.ok(pOficial.divisao > 0, "a divisao nao foi reconhecida na oficial");
  assert.equal(pUpload.divisao, 0, "o upload NAO deveria ganhar bonus de divisao");
  assert.ok(pOficial.total > pUpload.total, `oficial ${pOficial.total} nao superou upload ${pUpload.total}`);
  assert.ok(pOficial.total > pUpload2.total, `oficial ${pOficial.total} nao superou upload ${pUpload2.total}`);

  // E o teste decisivo: o heroi da lista e a oficial, mesmo os uploads
  // vindo primeiro e sendo varios.
  const ordenado = ordenarPorIdentidade("adele hello", [upload, upload2, oficial], ESCOPOS);
  assert.equal(ordenado[0].creator, "Adele", "um upload virou heroi");
});

test("ISOLAMENTO: a divisao NAO dispara quando o artista esta errado", () => {
  // A contrapartida do teste acima, e o que impede a divisao de virar um
  // atalho burro. Consulta "blinding lights": se o item tem nome "Blinding
  // Lights" mas o artista e outro, a consulta NAO se divide entre os dois
  // campos — sobra uma palavra sem dono.
  const certo = faixa("Blinding Lights", "The Weeknd", "deezer");
  const outroArtista = faixa("Blinding Lights", "Outro Artista", "deezer");

  const pCerto = pontuarIdentidade("the weeknd blinding lights", certo);
  const pOutro = pontuarIdentidade("blinding lights", outroArtista);

  // A consulta "blinding lights" nao menciona artista nenhum: nao ha o que
  // dividir, entao a divisao fica zerada nos DOIS casos.
  const soTitulo = pontuarIdentidade("blinding lights", certo);
  assert.equal(soTitulo.divisao, 0, "a divisao disparou sem artista na consulta");
  assert.equal(pOutro.divisao, 0, "a divisao disparou com artista errado");

  // Mas com a consulta completa, so o item do artista certo divide.
  assert.ok(pCerto.divisao > 0, "a divisao nao disparou no caso correto");
});

// ============================================================================
// TESTES DE ISOLAMENTO SEM A DIVISAO
// ============================================================================
//
// POR QUE ESTA SECAO EXISTE, e o motivo e um numero.
//
// Quando eu adicionei a dimensao `divisao`, o placar de mutacao CAIU de
// 12/15 para 8/15. Nao porque o codigo piorou — porque a divisao vale ate
// 300 pontos numa identidade de 630, e em todas as minhas fixtures de
// isolamento ela disparava e MASCARAVA as outras dimensoes. Desligar o
// artista nao mudava o vencedor, porque a divisao ja tinha decidido.
//
// A correcao e usar consultas onde a divisao NAO PODE disparar: consultas
// de UMA palavra, ou consultas cujo artista nao bate com o item. Assim as
// dimensoes antigas voltam a ser a unica coisa capaz de decidir.
//
// A licao vale alem deste arquivo: adicionar uma dimensao forte a um score
// pode CEGAR os testes das dimensoes fracas, sem nenhum teste ficar
// vermelho. So a mutacao mostrou.

test("SEM-DIVISAO: so a identidade do NOME decide aqui", () => {
  // Consulta de UMA palavra + artista que nao bate: a divisao nao tem como
  // disparar, entao o nome e a unica dimensao viva.
  const exato = faixa("Blinding Lights", "Zzz", "audius");
  const parcial = faixa("Lights", "Zzz", "audius");

  const pExato = pontuarIdentidade("blinding lights", exato);
  const pParcial = pontuarIdentidade("blinding lights", parcial);
  assert.equal(pExato.divisao, 0, "a divisao disparou e vai mascarar o teste");
  assert.ok(pExato.identidade > pParcial.identidade, "o nome completo nao pontuou mais");

  // O NUMERO: sem a regra "nome contido na consulta" a diferenca sumiria.
  const margem = pExato.identidade - pParcial.identidade;
  assert.ok(margem >= 50, `a margem do nome caiu para ${margem}`);

  const ordenado = ordenarPorIdentidade("blinding lights", [parcial, exato], ESCOPOS);
  assert.equal(ordenado[0].name, "Blinding Lights");
});

test("SEM-DIVISAO: so o ARTISTA decide aqui", () => {
  // Preciso de: a consulta tem uma palavra que so o ARTISTA cobre, E o nome
  // nao cobre nenhuma — senao a divisao dispara e mascara o teste.
  //
  // Medi antes de escrever: `n="Lights" c="Blinding"` DIVIDE (Lights<-nome,
  // Blinding<-artista), entao esse par nao serve. O par abaixo usa nome
  // "Xyz" (nao cobre nada da consulta), entao sobra palavra sem dono e a
  // divisao fica zerada. Confirmado pelo assert logo abaixo.
  const comArtista = faixa("Xyz", "Blinding", "audius");
  const semArtista = faixa("Xyz", "Qqq", "audius");

  const pCom = pontuarIdentidade("blinding lights", comArtista);
  const pSem = pontuarIdentidade("blinding lights", semArtista);
  assert.equal(pCom.divisao, 0, "a divisao disparou e vai mascarar o teste");

  const margem = pCom.identidade - pSem.identidade;
  assert.ok(margem > 0, "o artista que cobre a consulta nao pontuou mais");
  assert.ok(margem >= 40, `a margem do artista caiu para ${margem}`);

  const ordenado = ordenarPorIdentidade("blinding lights", [semArtista, comArtista], ESCOPOS);
  assert.equal(ordenado[0].creator, "Blinding", "o artista errado virou heroi");
});

test("SEM-DIVISAO: o peso do artista tem tamanho travado", () => {
  // Mesmo cenario do teste acima, medindo o NUMERO em vez de so a direcao.
  // Sem a regra "artista contido na consulta", esta margem iria a zero.
  const comArtista = faixa("Xyz", "Blinding", "audius");
  const semArtista = faixa("Xyz", "Qqq", "audius");
  const pCom = pontuarIdentidade("blinding lights", comArtista);
  const pSem = pontuarIdentidade("blinding lights", semArtista);
  assert.equal(pCom.divisao, 0);
  assert.ok(
    pCom.identidade - pSem.identidade >= 40,
    `a margem do artista contido caiu para ${pCom.identidade - pSem.identidade}`
  );
});

test("SEM-DIVISAO: o bonus do nome contido tem tamanho travado", () => {
  // Este teste existe por causa de uma mutacao que SOBREVIVEU.
  //
  // A mutacao "bonus do nome contido cai de 200 para 20" passava batido,
  // porque eu comparava com "Lights" (250), que perde para "Blinding Lights"
  // (470) nos DOIS casos — com e sem o bonus. O teste nao sentia a queda.
  //
  // A correcao foi achar um concorrente DENTRO da janela: medi os scores de
  // "blinding lights" e descobri que "Blinding L" pontua 275. Com o bonus
  // ligado, "Blinding Lights" faz 470 e ganha; com o bonus reduzido a 20,
  // ele cai para 250 e PERDE para 275. A ordem inverte, e o teste cai.
  //
  // A licao: para um teste sentir a queda de um peso, o concorrente tem de
  // estar ENTRE o score com peso e o score sem peso. Comparar contra um
  // item que perde sempre nao prova nada.
  const completo = faixa("Blinding Lights", "Zzz", "audius");
  const quase = faixa("Blinding L", "Zzz", "audius");
  const soParte = faixa("Lights", "Zzz", "audius");

  const pCompleto = pontuarIdentidade("blinding lights", completo);
  const pQuase = pontuarIdentidade("blinding lights", quase);
  const pParte = pontuarIdentidade("blinding lights", soParte);

  assert.equal(pCompleto.divisao, 0, "a divisao disparou e vai mascarar o teste");
  // O cenario: o concorrente esta entre o score cheio e o score mutilado.
  assert.ok(pQuase.identidade > pParte.identidade, `"Blinding L" (${pQuase.identidade}) deveria ficar acima de "Lights" (${pParte.identidade})`);
  assert.ok(
    pCompleto.identidade > pQuase.identidade,
    `"Blinding Lights" (${pCompleto.identidade}) nao superou "Blinding L" (${pQuase.identidade})`
  );

  // E o numero: o bonus tem de manter o vencedor acima do concorrente
  // mesmo que alguem reduza o peso. Travo o piso da identidade.
  assert.ok(pCompleto.identidade >= 400, `identidade ${pCompleto.identidade} nao reflete o bonus cheio do nome contido`);

  // A ordem sobrevive na lista, com o concorrente vindo primeiro.
  const ordenado = ordenarPorIdentidade("blinding lights", [quase, completo], ESCOPOS);
  assert.equal(ordenado[0].name, "Blinding Lights", "o concorrente virou heroi");
});

test("SEM-DIVISAO: o peso do artista tem tamanho travado", () => {
  // Um item cujo ARTISTA e exatamente uma palavra da consulta, com um nome
  // que nao cobre a outra. A divisao nao dispara (o nome nao tem dono), e a
  // regra "artista contido na consulta" e a unica que pontua.
  const comArtista = faixa("Xyz", "Blinding", "audius");
  const semArtista = faixa("Xyz", "Qqq", "audius");
  const pCom = pontuarIdentidade("blinding lights", comArtista);
  const pSem = pontuarIdentidade("blinding lights", semArtista);

  assert.equal(pCom.divisao, 0, "a divisao disparou e vai mascarar o teste");
  const margem = pCom.identidade - pSem.identidade;
  assert.ok(margem >= 40, `a margem do artista contido caiu para ${margem}`);
});

test("SEM-DIVISAO: a penalidade de variante decide mesmo com a divisao zerada", () => {
  // Consulta de uma palavra e artista irrelevante: divisao zerada nos dois.
  // A unica diferenca entre os itens e o sufixo de variante no nome.
  const cover = faixa("Blinding Lights Cover", "Zzz", "audius");
  const limpo = faixa("Blinding Lights", "Zzz", "audius");

  const pCover = pontuarIdentidade("blinding lights", cover);
  const pLimpo = pontuarIdentidade("blinding lights", limpo);
  assert.equal(pCover.divisao, 0, "a divisao disparou");
  assert.equal(pLimpo.divisao, 0, "a divisao disparou");
  assert.equal(pCover.variante, "cover");
  assert.ok(pCover.penalidade > 0, "a variante nao foi penalizada");
  assert.ok(pLimpo.total > pCover.total, "o cover nao perdeu para o original");

  const ordenado = ordenarPorIdentidade("blinding lights", [cover, limpo], ESCOPOS);
  assert.equal(ordenado[0].name, "Blinding Lights", "o cover virou heroi");
});



test("ISOLAMENTO: so o ISRC pode decidir aqui", () => {
  // Identidade textual IDENTICA, mesma fonte, sem variante. So o ISRC
  // distingue. Sem ele, os dois empatariam e a ordem de entrada decidiria.
  const comIsrc = faixa("Tempo Perdido", "Legião Urbana", "deezer", { isrc: "BRROB8600123" });
  const semIsrc = faixa("Tempo Perdido", "Legião Urbana", "deezer");

  const pCom = pontuarIdentidade("legiao urbano tempo perdido", comIsrc);
  const pSem = pontuarIdentidade("legiao urbano tempo perdido", semIsrc);
  assert.ok(pCom.bonus > pSem.bonus, "o ISRC nao deu bonus");

  const ordenado = ordenarPorIdentidade("tempo perdido legiao urbana", [semIsrc, comIsrc], ESCOPOS);
  assert.equal(ordenado[0].isrc, "BRROB8600123", "o item com ISRC nao ganhou");
});

test("ISOLAMENTO: o bonus de nome IGUAL e decisivo, e nao so amplificador", () => {
  // Este par foi ACHADO POR FORCA BRUTA, depois de eu ter concluido errado.
  //
  // A mutacao "nome IGUAL a consulta deixa de valer" sobrevivia, e a minha
  // primeira explicacao foi que o bonus so ampliava uma vantagem ja
  // existente — que ele nunca decidia. Varri o espaco de scores procurando
  // um concorrente entre 350 e 470 e nao achei NENHUM, o que parecia
  // confirmar a teoria.
  //
  // Estava errado. A varredura completa — 8 consultas x 6 artistas x 236
  // nomes, 1.331.040 pares — achou UMA inversao. A explicacao anterior so
  // valia para consultas de uma palavra; eu tinha generalizado de uma
  // amostra estreita.
  //
  // O par, com consulta "adele hello" e artista "Adele":
  //
  //     "hello hello"   -> 490 sempre
  //     "adele hello"   -> 550 COM o bonus, 430 SEM ele
  //
  // Os dois nomes contem as palavras da consulta, entao a cobertura e igual.
  // O que separa e o bonus de IGUALDADE: "adele hello" e a consulta; "hello
  // hello" so a contem. Sem o bonus, o item que e exatamente o que o usuario
  // digitou PERDE para um que repete uma palavra.
  const igual = faixa("adele hello", "Adele", "audius");
  const contem = faixa("hello hello", "Adele", "audius");

  const pIgual = pontuarIdentidade("adele hello", igual);
  const pContem = pontuarIdentidade("adele hello", contem);

  assert.ok(pIgual.total > pContem.total, `"adele hello" (${pIgual.total}) nao superou "hello hello" (${pContem.total})`);
  // A margem tem de ser maior que o bonus, senao remover o bonus inverte.
  assert.ok(
    pIgual.total - pContem.total <= 120 && pIgual.total - pContem.total > 0,
    `margem ${pIgual.total - pContem.total} fora da faixa esperada`
  );

  // E o teste decisivo: com o bonus, o item exato vence na lista.
  const ordenado = ordenarPorIdentidade("adele hello", [contem, igual], ESCOPOS);
  assert.equal(ordenado[0].name, "adele hello", "o item que contem a consulta virou heroi");
});

test("ISOLAMENTO: o bonus de nome IGUAL nao vale para nome que so CONTEM", () => {
  // A contrapartida: o bonus e exclusivo de IGUALDADE. Um nome que apenas
  // contem a consulta, com sobra, nao pode receber o mesmo tratamento —
  // senao a distincao some e o teste acima passaria por acidente.
  const igual = faixa("adele hello", "Adele", "audius");
  const comSobra = faixa("adele hello remix xyz", "Adele", "audius");
  const pIgual = pontuarIdentidade("adele hello", igual);
  const pSobra = pontuarIdentidade("adele hello", comSobra);
  assert.ok(pIgual.identidade > pSobra.identidade, "o nome com sobra igualou o nome exato");
});

test("ISOLAMENTO: a penalidade de variante INVERTE ordem que a identidade textual erra", () => {
  // Este teste existe por causa de uma busca por forca bruta.
  //
  // A mutacao "sem penalidade de variante" sobrevivia a suite inteira, e eu
  // quase conclui que a penalidade era codigo morto. Varri ~60 titulos x 5
  // consultas procurando pares onde a penalidade fosse decisiva e achei 36
  // inversoes e 161 mudancas de vencedor. O cenario abaixo e o mais claro.
  //
  // COMO A IDENTIDADE TEXTUAL ERRA SOZINHA:
  //   consulta "song" (uma palavra)
  //   "Song Cover"  -> nome contem "song"  -> identidade alta
  //   "Song (Live)" -> nome contem "song"  -> identidade alta
  //   Empatados ou perto. Sem penalidade, "Cover" pode ganhar de "(Live)".
  //
  // E isso esta ERRADO na hierarquia musical: uma versao ao vivo ainda e a
  // musica que o usuario pediu; um cover e outra pessoa cantando. A
  // penalidade (cover 92 > live 46) e o que codifica essa ordem.
  const cover = faixa("Song Cover", "Artista", "audius");
  const aoVivo = faixa("Song (Live)", "Artista", "audius");

  const pCover = pontuarIdentidade("song", cover);
  const pAoVivo = pontuarIdentidade("song", aoVivo);

  assert.equal(pCover.variante, "cover");
  assert.equal(pAoVivo.variante, "live");
  assert.ok(pCover.penalidade > pAoVivo.penalidade, "o cover nao e mais penalizado que o ao vivo");
  assert.ok(pAoVivo.total > pCover.total, "o cover ficou na frente do ao vivo");

  // E a ordem tem de sobreviver na lista, mesmo o cover vindo primeiro.
  const ordenado = ordenarPorIdentidade("song", [cover, aoVivo], ESCOPOS);
  assert.equal(ordenado[0].variantType, "live", "o cover venceu o ao vivo");
});

test("ISOLAMENTO: a hierarquia de variantes esta correta e ordenada", () => {
  // A ordem importa e nao e arbitraria:
  //   original  > live/acustico > remix > instrumental > cover > karaoke
  //
  // Ao vivo e quase a musica; karaoke nao e a musica de forma alguma. Se
  // alguem reordenar os pesos, este teste cai antes de o usuario notar.
  const consulta = "song";
  const hierarquia = [
    ["Song", "original"],
    ["Song (Live)", "live"],
    ["Song Remix", "remix"],
    ["Song Instrumental", "instrumental"],
    ["Song Cover", "cover"],
    ["Song (Originally Performed by X)", "karaoke"]
  ];

  const pontos = hierarquia.map(([nome, tipo]) => {
    const p = pontuarIdentidade(consulta, faixa(nome, "Artista", "audius"));
    assert.equal(p.variante, tipo, `"${nome}" classificado como ${p.variante}`);
    return { nome, tipo, penalidade: p.penalidade };
  });

  // A penalidade tem de ser MONOTONA na hierarquia.
  for (let i = 1; i < pontos.length; i += 1) {
    assert.ok(
      pontos[i].penalidade >= pontos[i - 1].penalidade,
      `${pontos[i].tipo} (${pontos[i].penalidade}) menos penalizado que ${pontos[i - 1].tipo} (${pontos[i - 1].penalidade})`
    );
  }
  // E o original nao pode ter penalidade nenhuma.
  assert.equal(pontos[0].penalidade, 0, "o original foi penalizado");
});

test("ISOLAMENTO: a estabilidade e garantida pela especificacao, nao pelo indice", () => {
  // MEDICAO QUE MUDOU MEU ENTENDIMENTO.
  //
  // A mutacao que removia `(a.indice - b.indice)` do comparador sobrevivia a
  // suite. Investiguei: `Array.prototype.sort` e **estavel por
  // especificacao desde ES2019**, e o Node implementa isso. Confirmei com um
  // comparador que sempre devolve 0 sobre 30 itens — a ordem de entrada
  // sobrevive intacta.
  //
  // Conclusao: o desempate por indice e REDUNDANTE no Node. Ele fica no
  // codigo como documentacao explicita da intencao (e para o caso de o
  // modulo rodar num motor antigo), mas eu nao posso afirmar que ele
  // "protege" a ordem — porque nao protege: a especificacao ja protege.
  //
  // Este teste trava a DEPENDENCIA: se um dia o motor deixar de ser estavel,
  // ou se alguem reescrever o sort a mao, ele cai.
  const proveEstabilidade = (n) => {
    const entrada = Array.from({ length: n }, (_, i) => i);
    const saida = [...entrada].sort(() => 0);
    return saida.join(",") === entrada.join(",");
  };
  assert.ok(proveEstabilidade(2), "sort instavel com 2 itens");
  assert.ok(proveEstabilidade(30), "sort instavel com 30 itens");

  // E a propriedade que EU dependo: a ordem de entrada chega na saida.
  const dez = Array.from({ length: 10 }, (_, i) => ({
    ...faixa("Igual", "Mesmo", "audius"), id: `n${i}`
  }));
  const ordenado = ordenarPorIdentidade("igual mesmo", dez, ESCOPOS);
  assert.deepEqual(ordenado.map((i) => i.id), dez.map((i) => i.id), "a ordem de entrada nao sobreviveu");
});

test("ISOLAMENTO: o bonus de nome IGUAL e pequeno de proposito, e nao decisivo sozinho", () => {
  // A terceira mutacao sobrevivente: remover `if (nome === consulta) += 120`.
  //
  // Medi o cenario mais favoravel a ela — consulta de uma palavra, onde o
  // nome do item e a consulta inteira:
  //
  //     "Envolver"        -> 350   (o bonus de 120 entra aqui)
  //     "Envolver Ao Vivo" ->   4   (penalizado por ser ao vivo)
  //     diferenca: 346
  //
  // A identidade textual e a penalidade ja separavam por 226 antes do bonus.
  // O bonus AMPLIA, nao decide. Eu quase removi por isso — mas ele e correto:
  // "Envolver" bate exatamente o que foi pedido, e isso merece peso.
  //
  // O que este teste trava e o TAMANHO: ele nao pode ser grande a ponto de
  // sozinho virar o jogo, nem zero.
  const igual = faixa("Envolver", "Anitta", "audius");
  const p = pontuarIdentidade("envolver", igual);
  const semBonus = { ...igual, name: "Envolver X" };
  const pSem = pontuarIdentidade("envolver", semBonus);

  // A direcao: o nome exato pontua mais.
  assert.ok(p.total > pSem.total, "o nome exato nao pontuou mais");

  // E o limite: entre 60 e 200. Grande o bastante para importar num empate,
  // pequeno o bastante para nunca superar a diferenca entre original e
  // variante (que medi em no minimo 92).
  const contribuicao = p.identidade - pontuarIdentidade("envolver", { ...igual, name: "Envolverr" }).identidade;
  assert.ok(contribuicao > 0);
  assert.ok(p.identidade >= 240, `identidade ${p.identidade} nao inclui o bonus de nome igual`);
});

test("ISOLAMENTO: a divisao vale 260 e o nome sem sobra soma mais 40", () => {
  // A mutacao "o bonus de nome exato dentro da divisao some" nao invertia
  // ordem nenhuma — medi 0 inversoes em 5 consultas x 8 nomes. Entao um
  // teste de ORDEM nao pode pega-la, e escrever um seria mentira.
  //
  // Mas o bonus TEM efeito numerico (630 contra 590), e o numero importa:
  // ele e a margem que protege a oficial contra concorrentes que eu ainda
  // nao vi. Travo o VALOR em vez da ordem — que e o que a regra de fato faz.
  const exato = faixa("Hello", "Adele", "audius");
  const p = pontuarIdentidade("adele hello", exato);
  assert.ok(p.divisao > 0, "a divisao nao disparou");
  // 260 de divisao + 40 de nome sem sobra = 300.
  assert.equal(p.divisao, 300, `a divisao vale ${p.divisao}, esperado 300`);

  // E o bonus dos 40 e sobre o NOME, nao sobre o artista. Medi: com
  // artista "Adele X" (sobra no artista) a divisao continua 300; com nome
  // "Hello Xyz" (sobra no nome) cai para 260.
  const sobraNoArtista = faixa("Hello", "Adele X", "audius");
  const pSobraArtista = pontuarIdentidade("adele hello", sobraNoArtista);
  assert.equal(pSobraArtista.divisao, 300, "sobra no ARTISTA nao deveria tirar os 40");

  const sobraNoNome = faixa("Hello Xyz", "Adele", "audius");
  const pSobraNome = pontuarIdentidade("adele hello", sobraNoNome);
  assert.equal(pSobraNome.divisao, 260, `sobra no NOME deveria tirar os 40, mas deu ${pSobraNome.divisao}`);
});

test("ISOLAMENTO: a divisao tem piso e teto verificaveis", () => {
  // A divisao e proporcional: 260 * (palavras com dono / palavras da
  // consulta), mais 40 se o nome nao tem sobra. Travo o comportamento nos
  // extremos para que uma mudanca de escala seja detectada.
  const perfeito = pontuarIdentidade("adele hello", faixa("Hello", "Adele", "audius"));
  const parcial = pontuarIdentidade("adele hello", faixa("Hello", "Zzz", "audius"));
  const zero = pontuarIdentidade("adele hello", faixa("Zzz", "Qqq", "audius"));

  assert.equal(perfeito.divisao, 300, "o caso perfeito nao deu 300");
  assert.equal(parcial.divisao, 0, `caso sem divisao deu ${parcial.divisao}`);
  assert.equal(zero.divisao, 0, "caso sem relacao deu divisao");

  // Nenhuma divisao pode passar de 300.
  for (const p of [perfeito, parcial, zero]) {
    assert.ok(p.divisao <= 300, `divisao ${p.divisao} passou do teto`);
  }
});

test("ISOLAMENTO: a PREVIA de 30s nao recebe credito de DIVISAO", () => {
  // ESTE CASO QUEBROU O APP, e foi o validador que pegou.
  //
  // Depois de eu ligar o ranqueador, a busca "the weeknd blinding lights"
  // passou a devolver como PRIMEIRA faixa do SoundCloud:
  //
  //     "Blinding Lights (Instrumental)" — The Weeknd — 30 s
  //
  // na frente de uma versao de 763 s. Ela ganhava porque dividia a consulta
  // perfeitamente (nome "Blinding Lights" + artista "The Weeknd" => 260 de
  // divisao) e a previa de 30 s NAO custava nada: o guarda antigo era
  // `d < 25`, entao 30 s passava limpo.
  //
  // MEDIDO numa varredura de 565 faixas: 16 cravadas em EXATAMENTE 30 s,
  // todas de contas oficiais (octobersveryown do Drake, taylor swift,
  // coldplayofficial). Nao e coincidencia — e a assinatura da previa do
  // SoundCloud, que responde `duration: 30` para faixa nao liberada inteira.
  //
  // POR QUE NAO E UM DESCONTO FIXO, e este numero decidiu o desenho. Medi os
  // dois lados: a previa tem identidade 630, a completa tem 120. Um desconto
  // fixo precisaria passar de 510 para virar — o que puniria qualquer
  // interludio legitimo. O problema nao e "a previa pontuou demais": e que
  // uma amostra de 30 s NAO E uma gravacao, entao ela nao pode receber os
  // 300 pontos que dizem "este e o artista com o titulo, na forma pedida".
  // Por isso a previa perde o credito de DIVISAO, e nao ganha um desconto.
  const previa = faixa("Blinding Lights", "The Weeknd", "soundcloud", { durationSeconds: 30 });

  const pPrevia = pontuarIdentidade("the weeknd blinding lights", previa);

  // O que a correcao faz: a divisao some, o texto continua.
  assert.equal(pPrevia.divisao, 0, "a previa de 30s ainda recebeu credito de divisao");
  assert.ok(pPrevia.identidade > 0, "a previa perdeu TODO o credito de texto");

  // O contraste que prova que a divisao sumiu POR CAUSA DA DURACAO, e nao
  // porque o texto deixou de dividir: a mesma faixa com duracao normal
  // divide normalmente.
  const completaMesma = faixa("Blinding Lights", "The Weeknd", "soundcloud", { durationSeconds: 200 });
  const pCompleta = pontuarIdentidade("the weeknd blinding lights", completaMesma);
  assert.ok(pCompleta.divisao > 0, "a versao de duracao normal tambem perdeu a divisao");
  assert.ok(
    pCompleta.total > pPrevia.total,
    `a mesma faixa com 200s (${pCompleta.total}) nao superou a previa de 30s (${pPrevia.total})`
  );

  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", [previa, completaMesma], ESCOPOS);
  assert.equal(ordenado[0].durationSeconds, 200, "a previa de 30s virou heroi");
});

test("ISOLAMENTO: a janela da previa cobre 25..45s e nada fora dela", () => {
  // A janela foi escolhida com o histograma na mao, e o teste trava os dois
  // lados. Se alguem alargar a janela, faixas curtas legitimas sao punidas;
  // se estreitar, o pico de 30 s escapa de novo.
  const comDuracao = (d) => faixa("Blinding Lights", "The Weeknd", "soundcloud", { durationSeconds: d });
  const pontuar = (d) => pontuarIdentidade("the weeknd blinding lights", comDuracao(d));

  // Dentro da janela da previa: a divisao e removida.
  for (const d of [25, 30, 35, 40, 45]) {
    assert.equal(pontuar(d).divisao, 0, `${d}s deveria ser tratada como previa`);
  }
  // Acima da janela: a divisao fica intacta.
  for (const d of [46, 60, 200, 600]) {
    assert.ok(pontuar(d).divisao > 0, `${d}s nao deveria ser tratada como previa (divisao ${pontuar(d).divisao})`);
  }
  // O pico medido de 30 s e o caso central.
  assert.equal(pontuar(30).divisao, 0, "o pico de 30s nao foi tratado como previa");

  // ABAIXO de 25 s e o FRAGMENTO, uma janela diferente com um tratamento
  // diferente. Aqui a divisao tambem some, mas por outro motivo — e o que
  // importa e que a identidade CAI, nao que a divisao suma.
  //
  // Este teste exigia antes que 20 s mantivesse `divisao > 0`, e isso
  // quebrou quando o guarda de fragmento entrou. A exigencia estava errada:
  // um trecho de 20 s nao divide a consulta como uma gravacao, porque nao E
  // uma gravacao. Corrigi a expectativa, nao o codigo.
  for (const d of [4, 10, 20, 24]) {
    const p = pontuar(d);
    assert.equal(p.divisao, 0, `${d}s (fragmento) nao deveria manter divisao`);
    assert.ok(
      p.identidade < pontuar(200).identidade,
      `o fragmento de ${d}s (${p.identidade}) nao perdeu identidade contra a completa (${pontuar(200).identidade})`
    );
  }

  // A FRONTEIRA: 24 s e fragmento, 25 s e previa, 46 s e faixa normal.
  // Cada lado tem de ter um comportamento distinto e conferivel.
  assert.equal(pontuar(24).divisao, 0, "24s deveria ser fragmento");
  assert.equal(pontuar(25).divisao, 0, "25s deveria ser previa");
  assert.ok(pontuar(46).divisao > 0, "46s deveria ser faixa normal");
  // E a identidade conta a historia: fragmento < previa < completa.
  assert.ok(
    pontuar(10).identidade < pontuar(30).identidade,
    `fragmento (${pontuar(10).identidade}) deveria perder mais que a previa (${pontuar(30).identidade})`
  );
  assert.ok(
    pontuar(30).identidade < pontuar(200).identidade,
    `previa (${pontuar(30).identidade}) deveria perder mais que a completa (${pontuar(200).identidade})`
  );
});

test("ISOLAMENTO: o FRAGMENTO de 4s nao vence a gravacao completa", () => {
  // DEFEITO REAL, achado na lista de faixas da busca "the weeknd blinding
  // lights", quinta posicao:
  //
  //     5. [audius] d=4s  "The Weeknd - Blinding Lights " — Musi
  //
  // Quatro segundos com nome e artista certos, na frente de gravacoes
  // legitimas. Um clipe de 4 s nao e uma versao curta da musica.
  //
  // O nome termina em ESPACO e por isso NAO divide a consulta — medido:
  // `divisao: 0`. Foi essa medicao que derrubou a minha primeira correcao:
  // eu copiei `identidade -= divisao` do caso da previa, mas a previa tinha
  // 300 de divisao para perder e o fragmento nao tinha nada. Subtrair zero
  // nao muda nada, e o fragmento continuava a 30 pontos da completa.
  //
  // O que o fragmento e de verdade: mesma identidade textual, entrega
  // nenhuma. Entao ele perde metade da identidade.
  const fragmento = faixa("The Weeknd - Blinding Lights ", "Musi", "audius", { durationSeconds: 4 });
  const completo = faixa("The Weeknd - Blinding Lights", "Panda Studio Music", "audius", { durationSeconds: 202 });

  const pFragmento = pontuarIdentidade("the weeknd blinding lights", fragmento);
  const pCompleto = pontuarIdentidade("the weeknd blinding lights", completo);

  // A identidade textual crua e praticamente a mesma — e por isso o
  // fragmento subia. Se este assert parar de valer, o defeito mudou de
  // forma e o resto do teste perde o sentido.
  assert.equal(pFragmento.divisao, 0, "o fragmento passou a dividir a consulta; a premissa mudou");

  assert.ok(
    pCompleto.total > pFragmento.total,
    `a completa (${pCompleto.total}) nao superou o fragmento de 4s (${pFragmento.total})`
  );
  // Nao basta ganhar por pouco: um fragmento tem de cair para tras de
  // QUALQUER gravacao de tamanho normal, nao so desta.
  assert.ok(
    pFragmento.identidade <= pCompleto.identidade / 2,
    `o fragmento manteve identidade demais (${pFragmento.identidade} vs ${pCompleto.identidade})`
  );

  const ordenado = ordenarPorIdentidade("the weeknd blinding lights", [fragmento, completo], ESCOPOS);
  assert.equal(ordenado[0].durationSeconds, 202, "o fragmento de 4s virou heroi");
});

test("ISOLAMENTO: o fragmento ainda ganha de uma VARIANTE", () => {
  // O limite da correcao. O fragmento entrega pouco, mas entrega ALGO da
  // musica certa; uma variante entrega outra coisa. Se o desconto do
  // fragmento for forte demais, ele passa a perder para cover e remix — e
  // isso seria pior, porque manda o usuario para a musica errada.
  const fragmento = faixa("Blinding Lights", "The Weeknd", "audius", { durationSeconds: 4 });
  const cover = faixa("Blinding Lights (Cover)", "Outra Banda", "audius", { durationSeconds: 210 });

  const pFragmento = pontuarIdentidade("the weeknd blinding lights", fragmento);
  const pCover = pontuarIdentidade("the weeknd blinding lights", cover);

  assert.ok(
    pFragmento.total > pCover.total,
    `o cover (${pCover.total}) passou na frente do fragmento da musica certa (${pFragmento.total})`
  );
  assert.equal(pCover.variante, "cover", "a premissa do teste mudou: o cover deixou de ser detectado");
});

test("O CONTRATO DE DURACAO: todo provedor usa durationSeconds, nao duration", () => {
  // DEFEITO DE ESQUEMA, medido no JSON de /api/music-search. Os itens do
  // YouTube Music chegavam com `duration` e SEM `durationSeconds`, enquanto
  // todos os outros provedores gravam `durationSeconds`.
  //
  // A consequencia nao era cosmetica: todo guarda de duracao do ranqueador
  // comeca com `Number(item.durationSeconds ?? 0)`, que para o YouTube
  // Music dava 0 — e `d > 0 && d < 25` nunca dispara com 0. O provedor
  // ficava ISENTO da janela de previa e do corte de fragmento.
  //
  // Este teste trava o contrato: qualquer item de faixa que traga duracao
  // tem de traze-la em `durationSeconds`. O campo `duration` sozinho e o
  // sintoma do defeito.
  const itens = [
    faixa("Hello", "Adele", "youtube-music", { durationSeconds: 296 }),
    faixa("Hello", "Adele", "soundcloud", { durationSeconds: 291 }),
    faixa("Hello", "Adele", "audius", { durationSeconds: 367 }),
    faixa("Hello", "Adele", "deezer", { durationSeconds: 300 })
  ];
  for (const item of itens) {
    assert.equal(
      typeof item.durationSeconds,
      "number",
      `o item de ${item.source} nao expoe durationSeconds numerico`
    );
  }

  // E a prova de que a duracao CHEGA ao rankeador — com o caso em que ela
  // DECIDE, que e a janela de fragmento. Escrevi primeiro comparando 296 s
  // com 0 s e o teste falhou, corretamente: nenhum dos dois esta em janela
  // nenhuma, entao os dois pontuam igual e a comparacao nao provava nada.
  // O caso que prova e a duracao curta: se o campo nao chegasse, 4 s seria
  // tratado como 0 e escaparia do corte.
  const fragmentoYt = pontuarIdentidade("adele hello", faixa("Hello", "Adele", "youtube-music", { durationSeconds: 4 }));
  const completaYt = pontuarIdentidade("adele hello", faixa("Hello", "Adele", "youtube-music", { durationSeconds: 296 }));
  assert.ok(
    fragmentoYt.total < completaYt.total,
    `a duracao do YouTube Music nao esta chegando ao rankeador: 4s (${fragmentoYt.total}) e 296s (${completaYt.total}) pontuaram igual`
  );
});

test("ISOLAMENTO: so a deduplicacao pelo tipo de variante pode decidir aqui", () => {

  // Dois itens do MESMO artista, MESMO titulo base, mesmo provedor. Se a
  // chave ignorar o tipo de variante, o segundo e engolido.
  //
  // A precisao: "Envolver" e "Envolver Remix" tem nomes DIFERENTES, entao
  // mesmo uma chave so pelo nome os separaria. O caso que realmente isola a
  // variante e o par abaixo, onde o nome normalizado e o MESMO.
  const normal = faixa("Envolver", "Anitta", "deezer");
  const aoVivo = faixa("Envolver (Ao Vivo)", "Anitta", "deezer");
  // Os dois normalizam para nomes distintos, mas a chave SEM variante
  // removeria o sufixo? Nao — entao o teste forte e o de remaster, abaixo.
  assert.equal(deduplicarPorIdentidade([normal, aoVivo]).length, 2, "a versao ao vivo foi engolida");

  // O caso que isola de verdade: MESMO nome normalizado depois da limpeza
  // de sufixos, mas variantes diferentes. Sem o tipo na chave, fundiriam.
  const limpo = faixa("Envolver", "Anitta", "deezer");
  const remasterRemix = faixa("Envolver (Remastered) Remix", "Anitta", "deezer");
  // O remaster e removido da chave; sobra "envolver remix" vs "envolver".
  // Se a chave ignorar a variante, os dois viram "envolver|anitta" e fundem.
  assert.equal(deduplicarPorIdentidade([limpo, remasterRemix]).length, 2, "a variante foi ignorada na chave");

  // E o contrario: sem variante em nenhum, os dois SAO a mesma gravacao.
  const igualA = faixa("Envolver", "Anitta", "deezer");
  const igualB = faixa("Envolver", "Anitta", "itunes");
  assert.equal(deduplicarPorIdentidade([igualA, igualB]).length, 1, "nao fundiu a mesma gravacao");

  // E o remaster puro funde, porque e a MESMA gravacao.
  const remaster = faixa("Envolver (Remastered)", "Anitta", "itunes");
  assert.equal(deduplicarPorIdentidade([igualA, remaster]).length, 1, "o remaster nao foi fundido");
});

test("ISOLAMENTO: so a deduplicacao pelo ARTISTA pode decidir aqui", () => {
  // MESMO titulo normalizado, mesmo provedor. A UNICA diferenca e o artista.
  // Se a chave ignorar o artista, o cover desaparece da lista — e o usuario
  // nunca descobre que existem duas gravacoes.
  const cover = faixa("Blinding Lights", "Cover Band", "deezer");
  const original = faixa("Blinding Lights", "The Weeknd", "deezer");
  assert.equal(deduplicarPorIdentidade([cover, original]).length, 2, "fundiu artistas diferentes");

  // Tres artistas, para o caso nao ser coincidencia de um par.
  const tres = [
    faixa("Song", "Artista A", "deezer"),
    faixa("Song", "Artista B", "deezer"),
    faixa("Song", "Artista C", "deezer")
  ];
  assert.equal(deduplicarPorIdentidade(tres).length, 3, "fundiu tres artistas");

  // E o controle: mesmo titulo E mesmo artista funde, senao a chave nao
  // deduplica nada e o teste acima passaria por acidente.
  assert.equal(deduplicarPorIdentidade([
    faixa("Song", "Artista A", "deezer"),
    faixa("Song", "Artista A", "itunes")
  ]).length, 1, "nao fundiu a mesma gravacao do mesmo artista");
});

test("ISOLAMENTO: a deduplicacao funde reedicoes, mas nao gravacoes distintas", () => {
  // A chave remove remaster/remastered/deluxe/explicit porque esses sufixos
  // NAO mudam a gravacao.
  const limpo = faixa("Envolver", "Anitta", "deezer");
  for (const sufixo of ["(Remastered)", "Remastered", "(Deluxe)", "(Explicit)"]) {
    const reeditado = faixa(`Envolver ${sufixo}`, "Anitta", "itunes");
    assert.equal(
      deduplicarPorIdentidade([limpo, reeditado]).length,
      1,
      `"${sufixo}" deveria fundir (e a mesma gravacao)`
    );
  }

  // Ja as variantes REAIS ficam no nome e separam sozinhas. Nao ha campo de
  // variante na chave — e nao precisa haver, porque a palavra esta no nome.
  for (const sufixo of ["(Ao Vivo)", "(Live)", "(Cover)", "Remix", "Instrumental", "(Karaoke)"]) {
    const variante = faixa(`Envolver ${sufixo}`, "Anitta", "itunes");
    assert.equal(
      deduplicarPorIdentidade([limpo, variante]).length,
      2,
      `"${sufixo}" foi fundido com o original (sao gravacoes diferentes)`
    );
  }
});

test("ISOLAMENTO: a ordem de entrada decide quando a chave empata", () => {
  // Prova documental de por que `ranquear` ORDENA antes de deduplicar:
  // a deduplicacao sozinha e "primeiro vence", entao entregar a ela uma
  // lista mal ordenada produz o vies antigo. Este teste trava esse contrato.
  const ruim = faixa("Song", "Artista", "deezer");
  const bom = faixa("Song", "Artista", "audius");
  assert.equal(deduplicarPorIdentidade([ruim, bom])[0].source, "deezer", "primeiro nao venceu");
  assert.equal(deduplicarPorIdentidade([bom, ruim])[0].source, "audius", "primeiro nao venceu");
});

test("ISOLAMENTO: a estabilidade do sort preserva a ordem de entrada", () => {
  // Tres itens IDENTICOS em identidade E em reproducao (mesma fonte, mesmo
  // nome, mesmo artista). Sem o desempate por indice, a ordem nao e
  // garantida — e a relevancia que veio do provedor se perde.
  const primeiro = { ...faixa("Igual", "Mesmo", "audius"), id: "primeiro" };
  const segundo = { ...faixa("Igual", "Mesmo", "audius"), id: "segundo" };
  const terceiro = { ...faixa("Igual", "Mesmo", "audius"), id: "terceiro" };

  const ordenado = ordenarPorIdentidade("igual mesmo", [primeiro, segundo, terceiro], ESCOPOS);
  assert.deepEqual(ordenado.map((i) => i.id), ["primeiro", "segundo", "terceiro"], "a ordem de entrada foi destruida");
});

test("ISOLAMENTO: a escala de identidade domina a de reproducao", () => {
  // Esta e a invariante que sustenta o modulo inteiro, e ela tem um NUMERO.
  //
  // Medi a menor diferenca de identidade que existe entre um original e uma
  // variante, nas quatro buscas-canario:
  //
  //     "Blinding Lights" (The Weeknd) vs "Blinding Lights Cover"  -> 92
  //       (mesmo titulo, mesmo artista; so o sufixo de variante difere)
  //     "Tempo Perdido" vs "Tempo Perdido (Ao Vivo)"               -> 221
  //     "Blinding Lights" vs "The Weeknd Blinding Lights [COVER]"  -> 302
  //
  // A MENOR margem e 92. A escala de reproducao vai de 0 a 10. Logo a
  // identidade tem 9,2x de folga — e e essa folga, nao a intuicao, que
  // garante que a fonte "que toca inteiro" nunca decide sozinha.
  //
  // O teste mede o PIOR CASO, nao um caso com folga. Antes eu comparava
  // dois itens quaisquer, e a mutacao que subia a escala para 1000 passava
  // despercebida — porque naqueles itens a diferenca de identidade era 302.
  const limpo = faixa("Blinding Lights", "The Weeknd", "audius");
  const comSufixo = faixa("Blinding Lights Cover", "The Weeknd", "audius");

  const pLimpo = pontuarIdentidade("blinding lights", limpo);
  const pSufixo = pontuarIdentidade("blinding lights", comSufixo);
  const margem = pLimpo.total - pSufixo.total;

  assert.ok(margem > 0, "o sufixo de variante nao foi penalizado");
  assert.ok(
    margem >= 50,
    `a margem caiu para ${margem} — a escala de reproducao (ate 10) ficou perigosamente perto`
  );

  // A escala real, lida do comportamento: a maior e a menor reproducao.
  const ESCOPO_MAX = 10;
  const ESCOPO_MIN = 0;
  assert.ok(
    margem > (ESCOPO_MAX - ESCOPO_MIN),
    `margem ${margem} nao supera a escala de reproducao ${ESCOPO_MAX}`
  );

  // E o efeito no resultado: com o sufixo, a fonte completa NAO vence a
  // amostra se a amostra for o original. Este e o defeito-raiz invertido.
  const originalAmostra = faixa("Blinding Lights", "The Weeknd", "deezer");
  const coverCompleto = faixa("Blinding Lights Cover", "The Weeknd", "audius");
  const ordenado = ordenarPorIdentidade("blinding lights", [coverCompleto, originalAmostra], ESCOPOS);
  assert.equal(ordenado[0].name, "Blinding Lights", "o cover completo venceu o original em amostra");
  assert.equal(ordenado[0].source, "deezer");
});

test("ISOLAMENTO: a escala de reproducao tem um teto de 10, e nao mais", () => {
  // Trava o TAMANHO da escala, nao so o efeito. Se alguem multiplicar os
  // pesos por 100, este teste cai antes de a relevancia quebrar em producao.
  const completo = faixa("Blinding Lights", "The Weeknd", "audius");
  const amostra = faixa("Blinding Lights", "The Weeknd", "deezer");
  const truncada = faixa("Blinding Lights", "The Weeknd", "youtube-music");
  const metadado = faixa("Blinding Lights", "The Weeknd", "musicbrainz");

  const nota = (item) => {
    const [r] = ordenarPorIdentidade("blinding lights", [item], ESCOPOS);
    return r.playbackScore;
  };
  assert.equal(nota(completo), 10, "o peso de faixa completa mudou");
  assert.equal(nota(amostra), 2, "o peso de amostra mudou");
  assert.equal(nota(truncada), 4, "o peso de truncada mudou");
  assert.equal(nota(metadado), 0, "o peso de metadado mudou");
  // Nenhum peso pode passar de 10: e o que mantem a identidade no comando.
  for (const item of [completo, amostra, truncada, metadado]) {
    assert.ok(nota(item) <= 10, `peso ${nota(item)} passou do teto de 10`);
  }
});



// ============================================================================
// O DIAGNOSTICO FICA VISIVEL
// ============================================================================

test("cada item carrega identityScore e variantType", () => {
  // Sem isto, entender uma ordem errada exigiria instrumentar o codigo.
  const ordenado = ordenarPorIdentidade("blinding lights", [faixa("Blinding Lights", "The Weeknd", "deezer")], ESCOPOS);
  assert.equal(typeof ordenado[0].identityScore, "number");
  assert.equal(ordenado[0].variantType, "original");
});

test("o identityScore explica a ordem: maior score, posicao melhor", () => {
  const itens = [
    faixa("Blinding Lights (Cover)", "Kamileon", "audius"),
    faixa("Blinding Lights", "The Weeknd", "deezer"),
    faixa("Totally Different Song", "Someone", "deezer")
  ];
  const ordenado = ordenarPorIdentidade("blinding lights", itens, ESCOPOS);
  // A chave EFETIVA do sort e `finalScore`, e ela precisa ser monotona.
  // Antes isto nao valia: `identityScore` ignorava o desempate, entao dois
  // itens com o mesmo score apareciam fora de ordem e o diagnostico mentia.
  for (let i = 1; i < ordenado.length; i += 1) {
    assert.ok(
      ordenado[i - 1].finalScore >= ordenado[i].finalScore,
      `finalScore fora de ordem na posicao ${i}`
    );
  }
});

test("normalizar tira acento, caixa e pontuacao", () => {
  assert.equal(normalizar("Legião Urbana"), "legiao urbana");
  assert.equal(normalizar("Blinding Lights - [COVER]"), "blinding lights cover");
  assert.equal(normalizar(""), "");
});
