/**
 * POR QUE "adele hello" AINDA FALHA — e o numero que resolve
 *
 * A medicao mostrou:
 *
 *     1. [audius] id=470   Adele - Hello    — komara
 *     2. [audius] id=470   Adele_Hello      — Opemiposi
 *     3. [audius] id=470   Adele - Hello    — Atul Tripathi
 *     ...
 *     9. [deezer] id=355   Hello            — Adele   <<< OFICIAL
 *
 * Cinco uploads de TERCEIROS empatam em 470 com a gravacao oficial, porque
 * o nome deles e literalmente "Adele - Hello" e o artista e quem subiu.
 * O meu scorer compara TEXTO, e nesse texto os cinco sao identicos ao certo.
 *
 * O sinal que falta nao e textual — e o ISRC. A gravacao oficial tem ISRC
 * (identificador de gravacao, atribuido pela gravadora); um upload de
 * terceiro no Audius nao tem. Hoje o ISRC vale +25, o que e pouco para
 * separar um empate de 470.
 *
 * Este script mede exatamente quanto vale o ISRC nesses casos, para eu
 * escolher o peso com numero em vez de intuicao.
 */
import { pontuarIdentidade } from "../src/rank.mjs";

const O = (n, c, e = {}) => ({ name: n, creator: c, durationSeconds: 200, ...e });

console.log("=== cenario real de 'adele hello' ===");
const oficial = O("Hello", "Adele", { isrc: "GBBKS1500214" });
const upload = O("Adele - Hello", "komara");
const upload2 = O("Adele_Hello", "Opemiposi");

for (const [rotulo, item] of [["OFICIAL", oficial], ["upload komara", upload], ["upload Opemiposi", upload2]]) {
  const p = pontuarIdentidade("adele hello", item);
  console.log(`   ${rotulo.padEnd(16)} id=${String(p.identidade).padStart(3)} bonus=${String(p.bonus).padStart(3)} total=${String(p.total).padStart(3)} variante=${p.variante}`);
}

const pOf = pontuarIdentidade("adele hello", oficial);
const pUp = pontuarIdentidade("adele hello", upload);
console.log("");
console.log(`   diferenca atual: ${pOf.total - pUp.total}`);
console.log(`   o upload vence? ${pUp.total >= pOf.total ? "SIM" : "NAO"}`);

console.log("");
console.log("=== a estrutura do empate ===");
console.log("   O upload escreve 'Adele - Hello' como NOME. Logo:");
console.log("     - o nome do item ('adele hello') esta CONTIDO na consulta -> bonus");
console.log("     - a cobertura do nome e 2/2 palavras -> maximo");
console.log("     - o nome normalizado E igual a consulta -> +120");
console.log("   Ou seja: o texto do upload e PERFEITO. Nenhuma regra textual");
console.log("   pode distingui-lo. O unico sinal e o ISRC (ou o album).");

console.log("");
console.log("=== quanto o ISRC precisaria valer? ===");
console.log(`   identidade textual do upload: ${pUp.identidade}`);
console.log(`   identidade textual do oficial: ${pOf.identidade} (sem bonus)`);
console.log(`   para o oficial vencer, o bonus tem de passar de: ${pUp.identidade - (pOf.identidade - pOf.bonus)}`);
console.log("");
console.log("   MEDICAO IMPORTANTE: o oficial tem MENOS identidade textual que o");
console.log("   upload (355 vs 470) porque 'Hello' e uma palavra so, enquanto");
console.log("   'Adele - Hello' cobre a consulta inteira. O upload e 'mais");
console.log("   parecido' com o que foi digitado — e por isso parece certo.");
console.log("");
console.log("   Isso significa que aumentar o ISRC resolve ESTE caso, mas eu");
console.log("   preciso saber se ele resolve sem quebrar os outros. Medir antes.");
