import test from "node:test";
import assert from "node:assert/strict";
import { chooseYouTubeMatch } from "../src/providers.js";

// ---------------------------------------------------------------------------
// O CANAL DO YOUTUBE NUNCA ERA LIDO
// ---------------------------------------------------------------------------
//
// `chooseYouTubeMatch` recebia o canal em `item.creator` e somava o nome do
// artista ao TEXTO (titulo + canal juntos). O efeito medido, busca
// "Envolver Anitta":
//
//     1. 'Anitta - Envolver (Official Audio)'       canal 'Global Music'
//     2. 'Anitta - Envolver [Official Music Video]' canal 'Anitta'   <- o oficial
//
// O app escolhia a primeira. O canal de terceiro pontuava igual ao canal da
// propria artista, porque o TITULO ja continha "anitta" e o bonus nao
// distinguia onde a palavra estava. O empate caia no indice de entrada, ou
// seja, na ordem da raspagem.
//
// Um canal que E o artista e a evidencia mais direta de que o audio e dele:
// quem publica assina o que publica. No titulo, qualquer um pode escrever o
// nome do artista.

test("o canal do proprio artista vence um canal de terceiro com o mesmo titulo", () => {
  const escolhido = chooseYouTubeMatch(
    [
      { name: "Anitta - Envolver (Official Audio)", creator: "Global Music" },
      { name: "Anitta - Envolver [Official Music Video]", creator: "Anitta" }
    ],
    { title: "Envolver", artist: "Anitta" }
  );
  assert.equal(escolhido.creator, "Anitta");
});

test("as tres formas de canal oficial contam: colado, igual e com sufixo", () => {
  // Formas REAIS, medidas por oembed:
  //   "TheWeekndVEVO"      -> o YouTube cola as palavras
  //   "The Weeknd"         -> canal proprio
  //   "Adele - Topic"      -> canal gerado pela plataforma
  const casos = [
    { esperado: "TheWeekndVEVO", candidatos: [
      { name: "Blinding Lights", creator: "Music Mashup" },
      { name: "Blinding Lights", creator: "TheWeekndVEVO" }
    ], title: "Blinding Lights", artist: "The Weeknd" },
    { esperado: "Adele - Topic", candidatos: [
      { name: "Hello", creator: "Cover Songs" },
      { name: "Hello", creator: "Adele - Topic" }
    ], title: "Hello", artist: "Adele" },
    { esperado: "Legiao Urbana - Topic", candidatos: [
      { name: "Tempo Perdido", creator: "joaofmm02" },
      { name: "Tempo Perdido", creator: "Legiao Urbana - Topic" }
    ], title: "Tempo Perdido", artist: "Legião Urbana" }
  ];
  for (const caso of casos) {
    const escolhido = chooseYouTubeMatch(caso.candidatos, { title: caso.title, artist: caso.artist });
    assert.equal(escolhido.creator, caso.esperado, `${caso.artist}: esperava ${caso.esperado}`);
  }
});

// ---------------------------------------------------------------------------
// O CASAMENTO SEM FRONTEIRA — de novo, e por isso duas vezes
// ---------------------------------------------------------------------------
//
// A primeira versao do bonus de canal usava `candidateCreator.includes(token)`.
// Medido, busca "Bohemian Rhapsody Queen":
//
//     1. 'Bohemian Rhapsody (Remastered 2011)'  canal 'This Is Queen'   159
//     2. 'Queen – Bohemian Rhapsody (...)'      canal 'Queen Official'  157
//
// 'This Is Queen' CONTEM "queen", entao levava os mesmos +40 do canal da
// banda; empatavam no canal e o TITULO EXATO do impostor decidia. O bonus
// sem fronteira nao so nao ajudou — ele PIOROU o resultado, porque antes o
// oficial ganhava.
//
// E exatamente o mesmo defeito do perfil '@bk21', que herdava a identidade do
// BK' por comecar com as mesmas letras. A licao e geral: casamento textual
// sem fronteira confunde "parecido com" com "e".

test("canal que apenas CITA o artista no meio do nome nao conta como o artista", () => {
  const escolhido = chooseYouTubeMatch(
    [
      { name: "Bohemian Rhapsody (Remastered 2011)", creator: "This Is Queen" },
      { name: "Queen – Bohemian Rhapsody (Official Video Remastered)", creator: "Queen Official" }
    ],
    { title: "Bohemian Rhapsody", artist: "Queen" }
  );
  assert.equal(escolhido.creator, "Queen Official", "'This Is Queen' nao e a banda Queen");
});

test("a comparacao do canal usa o ARTISTA INTEIRO, nao cada palavra", () => {
  // Este e o defeito que eu introduzi ao consertar o anterior. Comparando
  // token por token, o canal de VEVO era REJEITADO:
  //
  //     artista "the weeknd" -> tokens ["the", "weeknd"]
  //     canal   "TheWeekndVEVO" -> comparable "theweekndvevo"
  //     token 'the'    comeca o canal? NAO (o canal comeca com "theweeknd")
  //     token 'weeknd' comeca o canal? NAO
  //     -> nenhum token casa, e o canal oficial perde o bonus
  //
  // A PRIMEIRA VERSAO DESTE TESTE NAO GUARDAVA NADA, e eu so descobri
  // desligando o mecanismo: ela aceitava `escolhido.creator === "TheWeekndVEVO"
  // || escolhido.creator === "The Weeknd"`. Com os dois canais sendo do
  // artista, a versao quebrada removia o bonus de AMBOS, o empate continuava
  // empate, e o titulo decidia — mas qualquer que fosse o vencedor, a
  // assertiva aceitava. Uma assertiva que aceita os dois lados de um empate
  // nao mede o mecanismo; mede que o empate continua empatado.
  //
  // A correcao do teste e dar ao ADVERSARIO um titulo melhor, para que o
  // canal oficial so possa vencer se o bonus de canal realmente existir.
  // Sem ele, "Blinding Lights" exato ganha de "Blinding Lights (Official Audio)".
  const escolhido = chooseYouTubeMatch(
    [
      { name: "Blinding Lights", creator: "Charts Brasil" },
      { name: "Blinding Lights (Official Audio)", creator: "TheWeekndVEVO" }
    ],
    { title: "Blinding Lights", artist: "The Weeknd" }
  );
  assert.equal(
    escolhido.creator,
    "TheWeekndVEVO",
    "'The Weeknd' e duas palavras: o canal colado 'TheWeekndVEVO' so casa se o artista INTEIRO for comparado"
  );
});

test("titulo sozinho nao autoriza selecionar uploader sem evidencia do artista", () => {
  // O contrato anterior aceitava qualquer uploader pelo titulo sozinho.
  // A selecao automatica agora exige evidencia textual tambem do artista.
  const escolhido = chooseYouTubeMatch(
    [
      { name: "Blinding Lights (Karaoke Version)", creator: "Karaoke Pro" },
      { name: "Blinding Lights", creator: "Music Mashup" }
    ],
    { title: "Blinding Lights", artist: "The Weeknd" }
  );
  // Contrato corrigido: a fixture antiga fazia um titulo homonimo provar
  // artista. Sem credito nem artista no titulo, o resolvedor deve recusar.
  assert.equal(escolhido, null, "titulo exato nao prova o artista solicitado");
});
