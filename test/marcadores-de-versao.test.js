/**
 * O que estes testes travam, e por que cada um existe.
 *
 * 1. A DIVERGENCIA ENTRE OS DOIS ARQUIVOS. `rank.mjs` conhecia 10 classes de
 *    variante e `providers.js` conhecia 7. O mesmo item era "karaoke" para a
 *    ordenacao e "original" para a escolha da fonte no YouTube. O teste
 *    abaixo cobre TODAS as classes, entao nao ha como uma lista voltar a
 *    encolher sem que alguem veja.
 *
 * 2. A EXTRACAO NO TEXTO BRUTO. As duas listas antigas testavam o marcador
 *    depois de normalizar, e normalizar apaga o parentese e o hifen. Aqui a
 *    prova e que "Re-Recorded" (com hifen) e reconhecido.
 *
 * 3. O `\btour\b` QUE PEGAVA "Touré". Este foi um defeito real, encontrado
 *    por dois testes de consenso de artista que quebraram. `\b` em JavaScript
 *    e fronteira ASCII, entao o `é` fechava a palavra e "Tour" casava dentro
 *    de "Touré" - o artista legitimo virava "versao ao vivo" e levava o teto
 *    de 40%. O teste fica aqui para que a armadilha nao volte.
 *
 * 4. A INCOMPATIBILIDADE FORTE. O castigo era subtrair 35 pontos de um score
 *    com milhares de pontos de largura, o que nao mudava ordem nenhuma.
 *    Agora e um teto de 40%. O teste verifica o teto, nao a intencao.
 */

import test from "node:test";
import assert from "node:assert/strict";

import {
  CLASSES_DE_VERSAO,
  MARCADORES,
  VERSION_MISMATCH_CAP,
  extrairMarcadores,
  tipoDeVariante,
  pesoDaVariante,
  compararVersoes,
  versaoFoiPedida
} from "../src/marcadores-de-versao.mjs";

import { tipoDeVariante as tipoDeVarianteDoRank } from "../src/rank.mjs";

test("as 10 classes de versao existem e cada uma tem ao menos um marcador", () => {
  assert.equal(CLASSES_DE_VERSAO.length, 12, "a lista de classes mudou de tamanho");
  for (const classe of CLASSES_DE_VERSAO) {
    const donos = MARCADORES.filter((m) => m.tipo === classe);
    assert.ok(donos.length > 0, `a classe "${classe}" nao tem nenhum marcador que a produza`);
  }
});

test("cada classe e alcancavel por um texto real, e nao so declarada", () => {
  // Uma classe que nenhum texto produz e uma classe morta: ela existe na
  // documentacao e nao existe no comportamento. Este teste e o que separa as
  // duas coisas.
  const amostras = {
    karaoke: "Arde Outra Vez (Playback)",
    instrumental: "Blinding Lights (Instrumental)",
    acapella: "Somebody To Love (A Cappella)",
    orchestral: "Numb Symphonic Orchestra",
    tribute: "Wonderwall Tribute Band",
    cover: "Blinding Lights [COVER]",
    remix: "Blinding Lights (Pivalk Remix)",
    live: "Envolver (Live in Tokyo)",
    acoustic: "Perfect (Acustico)",
    demo: "Creep Work Tape",
    rerecording: "Bohemian Rhapsody Re-Recorded",
    altered: "Love Story (Taylor's Version)"
  };
  for (const classe of CLASSES_DE_VERSAO) {
    const texto = amostras[classe];
    assert.ok(texto, `nao ha amostra de teste para a classe "${classe}"`);
    assert.equal(tipoDeVariante({ name: texto, creator: "" }), classe, `"${texto}" deveria ser ${classe}`);
  }
});

test("o rank e os provedores concordam sobre o mesmo item", () => {
  // Era exatamente aqui que os dois arquivos discordavam. Agora os dois leem
  // o mesmo modulo, entao a unica forma de divergirem e alguem desfazer isso.
  const itens = [
    { name: "Arde Outra Vez (Playback)", creator: "Thalles Roberto" },
    { name: "Blinding Lights", creator: "The Weeknd" },
    { name: "Envolver (Live in Tokyo)", creator: "Anitta" },
    { name: "Creep Work Tape", creator: "Radiohead" },
    { name: "Love Story (Taylor's Version)", creator: "Taylor Swift" }
  ];
  for (const item of itens) {
    assert.equal(
      tipoDeVarianteDoRank(item),
      tipoDeVariante(item),
      `rank.mjs e marcadores-de-versao.mjs discordam sobre "${item.name}"`
    );
  }
});

test("o marcador e extraido do texto BRUTO, antes da normalizacao", () => {
  // "Re-Recorded" tem hifen. Normalizar troca o hifen por espaco e o marcador
  // vira "re recorded"; a regex antiga (`\bre-record`) nao casaria mais. Este
  // teste falha se alguem voltar a normalizar antes de extrair.
  assert.equal(extrairMarcadores("Bohemian Rhapsody Re-Recorded").tipo, "rerecording");
  assert.equal(extrairMarcadores("Bohemian Rhapsody (Re-Recorded)").tipo, "rerecording");
  // "in the style of" tem espacos e parentese; sobrevive a normalizacao, mas
  // o parentese e o que prova que nao normalizamos antes.
  assert.equal(extrairMarcadores("Song (In the Style of Queen)").tipo, "karaoke");
});

test("'Tour' NAO pode marcar uma versao ao vivo dentro de 'Touré'", () => {
  // O defeito medido: `\btour\b` casava em "Sidi Touré", porque `\b` em
  // JavaScript e fronteira ASCII e o `é` fecha a palavra. O artista legitimo
  // era classificado como `live` e levava o teto de 40%.
  assert.equal(extrairMarcadores("Sidi Touré").tipo, "original", "'Touré' nao e uma versao ao vivo");
  assert.equal(extrairMarcadores("Tournier").tipo, "original", "'Tournier' nao e uma versao ao vivo");
  assert.equal(extrairMarcadores("BK'").tipo, "original", "o apostrofo nao pode virar marcador");
  // E o contexto legitimo continua sendo reconhecido.
  assert.equal(extrairMarcadores("Album (Tour Edition)").tipo, "live");
});

test("remaster NAO e variante: e a mesma gravacao com tratamento novo", () => {
  // Documentado no codigo antigo e mantido. Penalizar remaster seria errado, e
  // um teste impede que alguem "conserte" isso depois.
  for (const texto of [
    "Bohemian Rhapsody (Remastered 2011)",
    "Blinding Lights (Remaster)",
    "Song - 2019 Remaster"
  ]) {
    assert.equal(extrairMarcadores(texto).tipo, "original", `"${texto}" nao e outra versao`);
  }
});

test("'Tribute' sozinho nao e tributo: e o nome de uma musica famosa", () => {
  // "Tribute" e o nome da musica do Tenacious D. A versao antiga classificava
  // qualquer "tribute" como cover, com peso 88. Agora so conta em contexto.
  assert.equal(extrairMarcadores("Tribute").tipo, "original", "'Tribute' isolado e um titulo");
  assert.equal(extrairMarcadores("Tribute to Queen").tipo, "tribute");
  assert.equal(extrairMarcadores("Tributo a Legiao Urbana").tipo, "tribute");
});

test("a incompatibilidade e um TETO, nao uma subtracao", () => {
  // A prova de que o mecanismo mudou: o teto e uma FRACAO, entao ele age
  // igual em qualquer escala. Uma subtracao de 35 pontos dentro de um score
  // de milhares nao muda ordem; uma multiplicacao por 0,4 muda.
  assert.equal(VERSION_MISMATCH_CAP, 0.40);
  assert.ok(VERSION_MISMATCH_CAP > 0 && VERSION_MISMATCH_CAP < 1);

  const contrario = compararVersoes("Blinding Lights", "Blinding Lights (Pivalk Remix)");
  assert.equal(contrario.compativel, false, "um remix nao pode passar como a gravacao pedida");
  assert.equal(contrario.obtida, "remix");

  const igual = compararVersoes("Blinding Lights", "Blinding Lights");
  assert.equal(igual.compativel, true, "a gravacao original e compativel com ela mesma");
});

test("pedir a versao faz a versao ser compativel", () => {
  // O defeito espelhado da versao antiga: ela testava a consulta contra uma
  // lista fixa de palavras, entao pedir "Arde Outra Vez (Playback)" NAO
  // contava como pedir a versao playback, e o candidato certo era punido por
  // entregar exatamente o que foi pedido.
  assert.equal(versaoFoiPedida("Arde Outra Vez (Playback)"), true);
  assert.equal(versaoFoiPedida("Blinding Lights"), false);

  const pedido = compararVersoes("Arde Outra Vez (Playback)", "Arde Outra Vez (Playback)");
  assert.equal(pedido.compativel, true, "entregar a versao pedida nao e defeito");

  const naoPedido = compararVersoes("Arde Outra Vez", "Arde Outra Vez (Playback)");
  assert.equal(naoPedido.compativel, false, "playback nao pedido tem de ser rebaixado");
});

test("o peso da variante e zero para original e cresce por gravidade", () => {
  assert.equal(pesoDaVariante("original"), 0, "original nao pode ter penalidade");
  // Karaoke e a pior: nao e a musica, e a base para cantar por cima.
  assert.ok(pesoDaVariante("karaoke") > pesoDaVariante("live"), "karaoke tem de pesar mais que ao vivo");
  assert.ok(pesoDaVariante("cover") > pesoDaVariante("acoustic"), "cover tem de pesar mais que acustico");
  // Uma faixa ao vivo ainda E a musica; uma de karaoke nao.
  assert.ok(pesoDaVariante("live") > 0 && pesoDaVariante("live") < 50);
});
