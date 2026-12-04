/**
 * A TOLERANCIA A ERRO PARCIAL — o limiar, medido antes de mexer no `rank.mjs`.
 *
 * ***A peca que falta:*** *o `cobertura` faz `conjunto.has(p)`, e `diamon` nao
 * casa com `diamond`.*
 *
 * ***Mas a tolerancia tem de ser CONSERVADORA.*** *Se `crazy` casar com `crazy`,
 * tudo bem; se `pink` casar com `punk`, a busca piora.*
 *
 * > ***"Uma tolerancia que aceita tudo nao e tolerancia: e ruido."***
 *
 * ***Esta sonda mede a distancia de edicao entre pares REAIS, e propoe um limiar
 * com a prova em cima da mesa.***
 */

// =========================================================================
// A DISTANCIA DE EDICAO — Levenshtein, e sem dependencias
// =========================================================================
// ***Nao trago biblioteca:*** *sao 12 linhas, e assim o limiar fica visivel.*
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

/** *A razao entre a distancia e o comprimento da maior palavra.* */
function proximidade(a, b) {
  const maior = Math.max(a.length, b.length);
  if (!maior) return 1;
  return 1 - distancia(a, b) / maior;
}

// =========================================================================
// OS PARES — e cada um tem uma RESPOSTA CERTA
// =========================================================================
// **`DEVE` = tem de casar. `NAO` = nao pode casar.**
const PARES = [
  // --- os que o operador pediu: uma letra a menos, ou uma a mais ---
  ["diamon", "diamond", "DEVE", "o caso do operador: uma letra a menos"],
  ["floid", "floyd", "DEVE", "o caso do operador: i por y"],
  ["shine", "shine", "DEVE", "igual"],
  ["crazy", "crazy", "DEVE", "igual"],
  ["beatles", "beatles", "DEVE", "igual"],
  ["diamonds", "diamond", "DEVE", "um `s` a mais"],
  ["floyd", "floyds", "DEVE", "um `s` a mais"],
  ["colour", "color", "DEVE", "o `u` britanico"],
  ["kanye", "kanyes", "DEVE", "um `s`"],
  ["weeknd", "weekend", "DEVE", "a vogal que falta"],
  // --- e os que NAO podem casar ---
  ["pink", "punk", "NAO", "uma letra, e outra palavra"],
  ["crazy", "lazy", "NAO", "uma letra, e outra palavra"],
  ["time", "tame", "NAO", "uma letra, e outra palavra"],
  ["dark", "dank", "NAO", "uma letra"],
  ["shine", "shone", "NAO", "uma letra, e outra palavra"],
  ["diamond", "diamante", "NAO", "outra lingua"],
  ["beatles", "beetles", "NAO", "o inseto, e nao a banda"],
  ["hello", "hell", "NAO", "um e palavra do outro, mas o sentido muda"],
  ["you", "your", "NAO", "o `r` muda a palavra"],
  ["love", "lover", "NAO", "o `r` muda a palavra"],
];

// =========================================================================
// E O LIMIAR, testado contra os vinte pares
// =========================================================================
console.log("=".repeat(96));
console.log("  A PROXIMIDADE ENTRE PARES QUE DEVEM CASAR — e os que nao");
console.log("=".repeat(96));
console.log();
console.log("  a palavra     a outra      dist  maior  proxim   deve    resposta");
console.log("  ------------  -----------  ----  -----  ------  ------  " + "-".repeat(22));

const deve = [];
const naoDeve = [];
for (const [a, b, esperado, nota] of PARES) {
  const d = distancia(a, b);
  const maior = Math.max(a.length, b.length);
  const prox = proximidade(a, b);
  console.log(
    "  " + a.padEnd(12) + "  " + b.padEnd(11) + "  " +
    String(d).padStart(4) + "  " + String(maior).padStart(5) + "  " +
    prox.toFixed(3).padStart(6) + "  " + esperado.padEnd(6) + "  " + nota
  );
  (esperado === "DEVE" ? deve : naoDeve).push({ a, b, prox, d, maior });
}

// =========================================================================
// O LIMIAR — o mais alto que ainda aceita todos os `DEVE`, medido
// =========================================================================
console.log();
console.log("=".repeat(96));
console.log("  O LIMIAR");
console.log("=".repeat(96));
console.log();

const piorDeve = deve.reduce((m, x) => (x.prox < m.prox ? x : m));
const melhorNao = naoDeve.reduce((m, x) => (x.prox > m.prox ? x : m));

console.log(`  o MENOR dos que DEVEM casar ....... "${piorDeve.a}"/"${piorDeve.b}"  proximidade=${piorDeve.prox.toFixed(3)}`);
console.log(`  o MAIOR dos que NAO devem casar ... "${melhorNao.a}"/"${melhorNao.b}"  proximidade=${melhorNao.prox.toFixed(3)}`);
console.log();

if (piorDeve.prox > melhorNao.prox) {
  const meio = (piorDeve.prox + melhorNao.prox) / 2;
  console.log(`  ** HA ESPACO PARA UM LIMIAR **`);
  console.log(`     entre ${melhorNao.prox.toFixed(3)} (o maior que nao pode) e ${piorDeve.prox.toFixed(3)} (o menor que deve)`);
  console.log(`     o MEIO e ${meio.toFixed(3)} — e e ele que eu vou usar`);
} else {
  console.log("  ** NAO HA ESPACO: os conjuntos sobrepoem-se, e um limiar unico nao serve");
  console.log(`     "${piorDeve.a}"/"${piorDeve.b}" (${piorDeve.prox.toFixed(3)}) e mais longe do que`);
  console.log(`     "${melhorNao.a}"/"${melhorNao.b}" (${melhorNao.prox.toFixed(3)})`);
}

console.log();
console.log("  --- PROVA NEGATIVA ---");
console.log("    - vinte pares escolhidos por MIM: nao sao uma amostra do catalogo real");
console.log("    - a distancia de Levenshtein trata transposicao como 2 edicoes (`shnie` -> `shine`)");
console.log("    - e nao medi o custo: cada par de palavras na busca passa a fazer esta conta");
