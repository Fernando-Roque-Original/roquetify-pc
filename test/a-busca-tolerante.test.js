/**
 * AS PALAVRAS DESCONHECIDAS E O «QUISESTE DIZER?» — o teste.
 *
 * ***O defeito do operador, e os dois casos que a correccao NAO pode estragar:***
 *
 *   "crazy diamond pink floid"   -> tem de sugerir "floyd"
 *   "beatles" com "beetles" no catalogo -> NAO pode sugerir nada
 *   uma palavra nova              -> NAO pode sugerir nada
 *
 * > ***"A tolerancia nao pode aceitar o inseto quando recusa o erro do operador."***
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import {
  distanciaDeEdicao,
  palavrasDesconhecidas,
  sugerirCorrecao,
  normalizar,
} from "../src/rank.mjs?v=2";

// =========================================================================
// O CATALOGO DOS TESTES
// =========================================================================
const CATALOGO = [
  { name: "Shine On You Crazy Diamond (Pts. 1-5)", creator: "Pink Floyd" },
  { name: "Shine On You Crazy Diamond (Pts. 6-9)", creator: "Pink Floyd" },
  { name: "Wish You Were Here", creator: "Pink Floyd" },
  { name: "Comfortably Numb", creator: "Pink Floyd" },
  { name: "Crazy", creator: "Gnarls Barkley" },
  { name: "Diamond Eyes", creator: "Deftones" },
  { name: "Beetles", creator: "The Insects" },
];

// =========================================================================
// A DISTANCIA DE EDICAO — a peca de baixo
// =========================================================================
test("a distancia de edicao conta as letras trocadas", () => {
  assert.equal(distanciaDeEdicao("floid", "floyd"), 1);
  assert.equal(distanciaDeEdicao("diamon", "diamond"), 1);
  assert.equal(distanciaDeEdicao("crazy", "crazy"), 0);
  assert.equal(distanciaDeEdicao("", "abc"), 3);
  assert.equal(distanciaDeEdicao("abc", ""), 3);
  // **E a transposicao conta como DUAS edicoes** - *esta documentado na prova negativa.*
  assert.equal(distanciaDeEdicao("shnie", "shine"), 2);
});

test("a distancia de edicao nao explode com palavras vazias", () => {
  assert.equal(distanciaDeEdicao(), 0);
  assert.equal(distanciaDeEdicao(null, null), 0);
  assert.equal(distanciaDeEdicao(undefined, "a"), 1);
});

// =========================================================================
// AS PALAVRAS DESCONHECIDAS — o sinal que so o catalogo da
// =========================================================================
test("uma palavra que nao existe no catalogo e assinalada", () => {
  const fora = palavrasDesconhecidas("crazy diamon", CATALOGO);
  assert.equal(fora.length, 1);
  assert.equal(fora[0].palavra, "diamon");
  assert.equal(fora[0].candidatos[0].palavra, "diamond");
  assert.equal(fora[0].candidatos[0].distancia, 1);
});

test("e uma consulta inteiramente conhecida nao assinala nada", () => {
  assert.deepEqual(palavrasDesconhecidas("shine on you crazy diamond", CATALOGO), []);
  assert.deepEqual(palavrasDesconhecidas("crazy diamond pink floyd", CATALOGO), []);
});

test("o `beatles` e o `beetles` nao se corrigem um ao outro", () => {
  // **As duas palavras EXISTEM no catalogo** - *e por isso nao ha sinal nenhum.*
  const catalogo = [
    { name: "Beatles", creator: "Mola" },
    { name: "Beetles", creator: "The Insects" },
  ];
  assert.deepEqual(palavrasDesconhecidas("beatles", catalogo), []);
  assert.deepEqual(palavrasDesconhecidas("beetles", catalogo), []);
  // **E o `sugerirCorrecao` tambem nao sugere nada.**
  assert.equal(sugerirCorrecao("beatles", catalogo), null);
  assert.equal(sugerirCorrecao("beetles", catalogo), null);
});

test("uma palavra NOVA nao vira outra coisa", () => {
  // **Nao existe, e nao ha candidato a distancia 1.**
  const fora = palavrasDesconhecidas("xyzzyqw", CATALOGO);
  assert.equal(fora.length, 1);
  assert.deepEqual(fora[0].candidatos, []);
  assert.equal(sugerirCorrecao("xyzzyqw", CATALOGO), null);
});

test("palavras curtas e numeros nao valem uma sugestao", () => {
  // **`os`, `de`, `1`** - *sugerir «quiseste dizer "o"?» seria pior do que nada.*
  const fora = palavrasDesconhecidas("os de 1 xyz", CATALOGO);
  const palavras = fora.map((f) => f.palavra);
  assert.ok(!palavras.includes("os"), "`os` nao pode entrar");
  assert.ok(!palavras.includes("de"), "`de` nao pode entrar");
  assert.ok(!palavras.includes("1"), "numeros nao podem entrar");
});

test("um catalogo vazio nao inventa sugestoes", () => {
  assert.deepEqual(palavrasDesconhecidas("crazy diamon", []), []);
  assert.equal(sugerirCorrecao("crazy diamon", []), null);
  assert.equal(sugerirCorrecao("crazy diamon", null), null);
});

// =========================================================================
// A SUGESTAO — e a regra dos tres degraus
// =========================================================================
test("a sugestao corrige UMA palavra e preserva o resto", () => {
  const s = sugerirCorrecao("crazy diamond pink floid", CATALOGO);
  assert.ok(s, "tem de sugerir");
  assert.equal(s.corrigida, "crazy diamond pink floyd");
  assert.equal(s.trocada.de, "floid");
  assert.equal(s.trocada.para, "floyd");
  assert.equal(s.original, "crazy diamond pink floid");
});

test("e ela preserva as MAIUSCULAS das palavras que nao trocou", () => {
  // **MEDIDO:** *o `substituirPalavra` compara normalizado, e escreve o
  // *candidato do catalogo — *as outras palavras ficam como o utilizador as escreveu.*
  const s = sugerirCorrecao("Crazy Diamond Pink Floid", CATALOGO);
  assert.ok(s);
  assert.equal(s.corrigida, "Crazy Diamond Pink floyd");
});

test("a sugestao so aparece quando o candidato esta a distancia 1", () => {
  // **`floid` -> `floyd` e distancia 1: sugere.**
  assert.ok(sugerirCorrecao("floid", CATALOGO));
  // **E uma palavra a distancia 2 nao sugere** - *ja seria um palpite.*
  const s = sugerirCorrecao("floidd", CATALOGO);
  assert.equal(s?.trocada?.para ?? null, null, "distancia 2 nao pode sugerir");
});

// =========================================================================
// E A PROVA NEGATIVA DO PROPRIO TESTE
// =========================================================================
test("o vocabulario vem SO do catalogo passado", () => {
  // **MEDIDO, e o primeiro teste que escrevi estava ERRADO:**
  // *eu dei um catalogo com `creator: "Pink Floyd"`, e o `floyd` **estava la** —
  // *porque o vocabulario le o **titulo E o artista**, e e isso que ele deve fazer.*
  //
  // > ***"O teste dizia «sem `floyd` no catalogo», e o `floyd` estava no
  // > ARTISTA. O instrumento estava errado, e nao a funcao."***
  //
  // **Entao o catalogo deste teste nao tem `floyd` em NENHUM dos dois campos.**
  const semFloyd = [{ name: "Wish You Were Here", creator: "Outra Banda" }];
  assert.equal(
    sugerirCorrecao("crazy diamond pink floid", semFloyd), null,
    "sem `floyd` em nenhum campo, nao ha sugestao"
  );

  // **E com o `floyd` no ARTISTA, ja ha** - *e o artista conta.*
  const floydNoArtista = [{ name: "Wish You Were Here", creator: "Pink Floyd" }];
  const s = sugerirCorrecao("crazy diamond pink floid", floydNoArtista);
  assert.ok(s, "o `floyd` do artista ja serve de dicionario");
  assert.equal(s.trocada.para, "floyd");

  // **E com o `floyd` no TITULO, tambem.**
  const floydNoTitulo = [{ name: "Pink Floyd Live", creator: "Outra Banda" }];
  assert.ok(sugerirCorrecao("crazy diamond pink floid", floydNoTitulo));
});

test("a normalizacao continua a ser a mesma que a pontuacao usa", () => {
  // **A guarda:** *se o `normalizar` mudar, a comparacao de palavras muda com ele.*
  assert.equal(normalizar("Floid"), "floid");
  assert.equal(normalizar("  Pink  Floyd  "), "pink floyd");
});
