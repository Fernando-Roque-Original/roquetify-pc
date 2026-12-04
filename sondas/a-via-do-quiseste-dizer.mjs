/**
 * A VIA DO «QUISESTE DIZER» — o catalogo como dicionario.
 *
 * ***A distancia de edicao foi RECUSADA pela medicao:*** *o `floid`/`floyd`
 * (que tem de casar) e mais distante que o `beatles`/`beetles` (que nao pode).
 *
 * > ***"Uma tolerancia por distancia aceita o inseto e recusa o erro do operador."***
 *
 * ---------------------------------------------------------------------------
 * E A SEGUNDA VIA USA UMA COISA QUE SO O CATALOGO TEM
 * ---------------------------------------------------------------------------
 * ***Se o utilizador escreveu `floid` e o catalogo tem `floyd`, a palavra
 * `floid` NAO EXISTE EM LADO NENHUM.*** *E isso e um sinal — *e nao um erro de
 * grafia a adivinhar.*
 *
 * ***Entao a regra e:*** *uma palavra da consulta que **nao existe no catalogo**
 * e candidata a correccao, e o catalogo diz qual e a certa.*
 *
 * > ***"Nao se adivinha a grafia: pergunta-se ao catalogo."***
 *
 * ***Esta sonda mede as tres consultas do objectivo, e ve o que a regra faz.***
 */

import { normalizar } from "../src/rank.mjs?v=2";

// =========================================================================
// O CATALOGO — os titulos que o operador espera encontrar
// =========================================================================
const CATALOGO = [
  { name: "Shine On You Crazy Diamond (Pts. 1-5)", creator: "Pink Floyd" },
  { name: "Shine On You Crazy Diamond (Pts. 6-9)", creator: "Pink Floyd" },
  { name: "Wish You Were Here", creator: "Pink Floyd" },
  { name: "Comfortably Numb", creator: "Pink Floyd" },
  { name: "Another Brick in the Wall, Pt. 2", creator: "Pink Floyd" },
  { name: "Time", creator: "Pink Floyd" },
  { name: "Hey You", creator: "Pink Floyd" },
  { name: "Breathe (In the Air)", creator: "Pink Floyd" },
  { name: "Crazy", creator: "Gnarls Barkley" },
  { name: "Diamond Eyes", creator: "Deftones" },
];

// **O vocabulario: todas as palavras do catalogo, normalizadas.**
const VOCABULARIO = new Set();
for (const item of CATALOGO) {
  for (const p of normalizar(item.name).split(" ")) if (p) VOCABULARIO.add(p);
  for (const p of normalizar(item.creator).split(" ")) if (p) VOCABULARIO.add(p);
}
// **E tira o que e ruido de edicao:** *`pts`, `1`, `5`...*
const RUIDO = new Set(["pts", "pt", "feat", "remaster", "remastered", "live", "ao", "vivo"]);

// =========================================================================
// A DISTANCIA — e agora ela serve para ORDENAR CANDIDATOS, e nao para decidir
// =========================================================================
function distancia(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let anterior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const atual = [i];
    for (let j = 1; j <= b.length; j++) {
      const custo = a[i - 1] === b[j - 1] ? 0 : 1;
      atual[j] = Math.min(atual[j - 1] + 1, anterior[j] + 1, anterior[j - 1] + custo);
    }
    anterior = atual;
  }
  return anterior[b.length];
}

/**
 * **As palavras da consulta que NAO existem no catalogo.**
 *
 * *Devolve cada uma com os candidatos do vocabulario, do mais perto ao mais longe.*
 */
function palavrasDesconhecidas(consulta) {
  const fora = [];
  for (const p of normalizar(consulta).split(" ")) {
    if (!p || RUIDO.has(p) || p.length < 3) continue;
    if (VOCABULARIO.has(p)) continue;
    // **Nao esta no vocabulario: procura os candidatos.**
    const candidatos = [...VOCABULARIO]
      .map((v) => ({ v, d: distancia(p, v) }))
      // **E so aceita quem esteja PERTO** - *o `floid` esta a `1` do `floyd`.*
      .filter((c) => c.d <= Math.max(1, Math.floor(p.length / 4)))
      .sort((a, b) => a.d - b.d || a.v.localeCompare(b.v))
      .slice(0, 3);
    fora.push({ palavra: p, candidatos });
  }
  return fora;
}

// =========================================================================
// AS TRES CONSULTAS DO OBJECTIVO
// =========================================================================
const CONSULTAS = [
  "shine on you crazy diamond",
  "crazy diamon",
  "crazy diamond pink floid",
  "crazy diamond pink floyd",
  "shine on you crazy diamonds",
];

console.log("=".repeat(96));
console.log("  AS PALAVRAS QUE NAO EXISTEM NO CATALOGO");
console.log("=".repeat(96));
console.log();
console.log(`  o vocabulario tem ${VOCABULARIO.size} palavras`);

for (const consulta of CONSULTAS) {
  console.log();
  console.log(`  CONSULTA: "${consulta}"`);
  const fora = palavrasDesconhecidas(consulta);
  if (!fora.length) {
    console.log("    todas as palavras existem no catalogo — nada a corrigir");
    continue;
  }
  for (const { palavra, candidatos } of fora) {
    console.log(`    ** "${palavra}" NAO esta no catalogo`);
    if (!candidatos.length) {
      console.log("       e nao ha candidato perto -> e uma palavra NOVA, e nao um erro");
    } else {
      for (const c of candidatos) {
        console.log(`       -> "${c.v}"  (distancia ${c.d})`);
      }
    }
  }
}

// =========================================================================
// E O MOMENTO DE MOSTRAR A SUGESTAO
// =========================================================================
console.log();
console.log("=".repeat(96));
console.log("  E A REGRA QUE DECIDE SE VALE A PENA SUGERIR");
console.log("=".repeat(96));
console.log();
console.log("  1. a busca volta VAZIA (ou so com ruido)");
console.log("  2. E ha uma palavra que nao existe no catalogo");
console.log("  3. E o candidato mais perto esta a distancia 1");
console.log();
console.log("  -> entao o app mostra: «Quiseste dizer \"...\"?»");
console.log();
console.log("  --- POR QUE ISTO E MELHOR QUE A TOLERANCIA CEGA ---");
console.log("    - o `beatles`/`beetles` NAO e afectado: as duas palavras existem no catalogo");
console.log("      (se a banda estiver la), e o app nao adivinha nada");
console.log("    - a correccao e CONFIRMADA pelo utilizador, e nao aplicada em silencio");
console.log("    - e uma palavra NOVA (que nao existe) nao vira outra coisa");
console.log();
console.log("  --- PROVA NEGATIVA ---");
console.log("    - o vocabulario vai so ate ao catalogo CARREGADO: numa busca remota,");
console.log("      ele so tem o que ja voltou — e a primeira busca fica sem dicionario");
console.log("    - nao medi o custo: montar o vocabulario percorre o catalogo inteiro");
console.log("    - e nao testei com um catalogo real de milhares de faixas");
