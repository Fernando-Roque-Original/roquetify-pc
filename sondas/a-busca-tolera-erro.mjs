/**
 * A BUSCA TOLERA ERRO PARCIAL? — medido com a pontuacao real.
 *
 * ***O operador disse o defeito com precisao:***
 *
 *   "ALGUMAS MUSICAS FAMOSAS TAMBEM POR TEREM ALGUM ERRO DE SEARCH NO NOME NAO
 *    APARECEM exemplo crazy diamond do pink floyd se colocar alguma parte do
 *    titulo da musica errada aparecem outras"
 *
 * ***E o `rank.mjs` e PURO*** — *logo mede-se em `node`, sem browser e sem rede.*
 *
 * > ***"Uma funcao pura mede-se sozinha: nao precisa do app a correr."***
 */

import { pontuarIdentidade, normalizar, ordenarPorIdentidade, ranquear } from "../src/rank.mjs?v=2";

// =========================================================================
// OS TITULOS QUE O OPERADOR ESPERA ENCONTRAR
// =========================================================================
const CATALOGO = [
  { name: "Shine On You Crazy Diamond (Pts. 1-5)", creator: "Pink Floyd", duration: 816 },
  { name: "Shine On You Crazy Diamond (Pts. 6-9)", creator: "Pink Floyd", duration: 736 },
  { name: "Wish You Were Here", creator: "Pink Floyd", duration: 334 },
  { name: "Comfortably Numb", creator: "Pink Floyd", duration: 382 },
  { name: "Another Brick in the Wall, Pt. 2", creator: "Pink Floyd", duration: 239 },
  { name: "Time", creator: "Pink Floyd", duration: 413 },
  { name: "Crazy Diamond", creator: "Some Other Band", duration: 210 },
  { name: "Crazy", creator: "Gnarls Barkley", duration: 178 },
  { name: "Diamond Eyes", creator: "Deftones", duration: 188 },
  { name: "Pink + White", creator: "Frank Ocean", duration: 184 },
];

// =========================================================================
// AS CONSULTAS — as do objectivo, mais as que o operador escreveu
// =========================================================================
const CONSULTAS = [
  "shine on you crazy diamond",
  "crazy diamond",              // <<< o titulo COMPLETO e certo
  "crazy diamon",               // <<< com uma letra a menos
  "crazy diamond pink floid",   // <<< com ERRO proposital em "floyd"
  "crazy diamond pink floyd",   // <<< sem erro
  "shine on you crazy diamon",
];

console.log("=".repeat(96));
console.log("  A PONTUACAO DE IDENTIDADE, por consulta");
console.log("=".repeat(96));

for (const consulta of CONSULTAS) {
  console.log();
  console.log(`  CONSULTA: "${consulta}"`);
  console.log(`    normalizada: "${normalizar(consulta)}"`);
  console.log();

  const pontuados = CATALOGO.map((item) => ({
    item,
    p: pontuarIdentidade(consulta, item),
  })).sort((a, b) => b.p.total - a.p.total);

  console.log("      pontuacao   identidade   o titulo");
  console.log("      ---------   ----------   " + "-".repeat(48));
  for (const { item, p } of pontuados.slice(0, 5)) {
    const marca = /crazy diamond/i.test(item.name) ? " <<< O QUE ELE QUER" : "";
    console.log(
      "      " + String(p.total).padStart(6) + "      " +
      String(p.identidade).padStart(6) + "      " +
      item.name.slice(0, 40) + marca
    );
  }

  // **E a pergunta que decide:** *o resultado que ele quer esta em PRIMEIRO?*
  const primeiro = pontuados[0];
  const quer = /crazy diamond/i.test(primeiro.item.name);
  console.log();
  console.log(`    -> o 1.o lugar e "${primeiro.item.name.slice(0, 40)}"`);
  console.log(`       ${quer ? "OK: e o que ele procura" : "** NAO e o que ele procura"}`);
}

// =========================================================================
// E O CASO QUE IMPORTA: A CONSULTA COM ERRO
// =========================================================================
console.log();
console.log("=".repeat(96));
console.log("  E O CASO DO OPERADOR: a consulta com a palavra ERRADA");
console.log("=".repeat(96));
console.log();

const comErro = "crazy diamond pink floid";
const semErro = "crazy diamond pink floyd";

for (const q of [semErro, comErro]) {
  const alvo = CATALOGO.find((c) => c.name.startsWith("Shine On You Crazy Diamond (Pts. 1"));
  const p = pontuarIdentidade(q, alvo);
  const ruido = CATALOGO.filter((c) => !/crazy diamond/i.test(c.name))
    .map((c) => ({ c, p: pontuarIdentidade(q, c) }));
  const maiorRuido = ruido.sort((a, b) => b.p.total - a.p.total)[0];
  console.log(`  "${q}"`);
  console.log(`    contra "Shine On You Crazy Diamond" ... total=${p.total}  identidade=${p.identidade}`);
  console.log(`    contra o MAIOR ruido "${maiorRuido.c.name}" ... total=${maiorRuido.p.total}`);
  console.log(`    ${p.total > maiorRuido.p.total ? "OK: o alvo ganha" : "** O RUÍDO GANHA"}`);
  console.log();
}
