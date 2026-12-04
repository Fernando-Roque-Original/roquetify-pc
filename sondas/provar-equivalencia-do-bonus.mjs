/**
 * O BONUS DE NOME IGUAL E DECISIVO PARA ALGUM ITEM?
 *
 * A mutacao "nome IGUAL a consulta deixa de valer" sobrevive a suite. Em vez
 * de escrever um teste que a pegue a qualquer custo, vou determinar se ela e
 * EQUIVALENTE — isto e, se nao existe NENHUM par de itens cuja ordem muda.
 *
 * O metodo e por forca bruta no espaco de nomes e consultas, e a verificacao
 * e direta: para cada consulta, calculo o score de todo nome candidato COM e
 * SEM o bonus, e vejo se a ordem relativa entre quaisquer dois muda. Se
 * mudar, existe um teste possivel e eu escrevo. Se nao mudar em nenhum par,
 * a mutacao e equivalente NESTE ESPACO e o certo e declarar isso.
 *
 * O espaco nao e infinito, entao "equivalente" aqui significa "equivalente
 * no espaco varrido" — e eu digo isso em vez de afirmar mais do que medi.
 */
import { pontuarIdentidade } from "../src/rank.mjs";

const O = (n, c) => ({ name: n, creator: c, source: "audius", durationSeconds: 200 });

// Sem o bonus: recalculamos descontando o que a regra adiciona.
// A regra e `if (nome === consulta) identidade += 120;`, entao o score sem
// o bonus e simplesmente `identidade - 120` QUANDO o nome e igual.
function semBonus(p, nome, consulta) {
  const igual = nome.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim()
    === consulta.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]+/g, " ").trim();
  return igual ? p.identidade - 120 : p.identidade;
}

const CONSULTAS = ["envolver", "hello", "song", "blinding lights", "adele hello", "tempo perdido", "a", "ab"];

// Gerador de nomes: variacoes em torno das palavras das consultas, mais
// ruido, para cobrir a faixa de scores em volta do bonus.
function nomesCandidatos() {
  const set = new Set();
  const alfabeto = "abcdefghijklmnopqrstuvwxyz";
  for (const q of CONSULTAS) {
    const ps = q.split(" ");
    set.add(q);
    for (const p of ps) {
      set.add(p);
      set.add(p.toUpperCase());
      set.add(`${p} `);
      set.add(` ${p}`);
      for (const suf of ["r", "s", "a", "x", "z", "e", "o", "y"]) set.add(p + suf);
      for (const pre of ["x", "z", "a", "b"]) set.add(pre + p);
      set.add(`${p} ${p}`);
      set.add(p.slice(0, Math.max(1, p.length - 1)));
      set.add(p.slice(0, Math.max(1, p.length - 2)));
      set.add(p.slice(0, Math.max(1, p.length - 3)));
    }
    set.add(q.split(" ").reverse().join(" "));
    set.add(q.replace(" ", ""));
    set.add(q.replace(" ", " x "));
  }
  for (const a of alfabeto.slice(0, 6)) for (const b of alfabeto.slice(0, 6)) set.add(a + b);
  return [...set].filter((n) => n.trim().length > 0);
}

const ARTISTAS = ["Zzz", "The Weeknd", "Adele", "Anitta", "", "X Y"];
const NOMES = nomesCandidatos();

let inversoes = 0;
const exemplos = [];

for (const q of CONSULTAS) {
  for (const artista of ARTISTAS) {
    // Score de cada nome, com e sem o bonus.
    const com = NOMES.map((n) => ({ n, s: pontuarIdentidade(q, O(n, artista)).identidade }));
    const sem = NOMES.map((n) => ({ n, s: semBonus(pontuarIdentidade(q, O(n, artista)), n, q) }));

    // Algum par inverte a ordem relativa?
    for (let i = 0; i < NOMES.length; i += 1) {
      for (let j = i + 1; j < NOMES.length; j += 1) {
        const dCom = Math.sign(com[i].s - com[j].s);
        const dSem = Math.sign(sem[i].s - sem[j].s);
        if (dCom !== dSem) {
          inversoes += 1;
          if (exemplos.length < 6) {
            exemplos.push({ q, artista, a: NOMES[i], b: NOMES[j], comA: com[i].s, comB: com[j].s, semA: sem[i].s, semB: sem[j].s });
          }
        }
      }
    }
  }
}

console.log(`consultas: ${CONSULTAS.length}   nomes: ${NOMES.length}   artistas: ${ARTISTAS.length}`);
console.log(`pares comparados: ${CONSULTAS.length * ARTISTAS.length * (NOMES.length * (NOMES.length - 1)) / 2}`);
console.log("");
console.log(`INVERSOES DE ORDEM causadas pelo bonus de nome igual: ${inversoes}`);
if (exemplos.length) {
  console.log("");
  console.log("exemplos (existe teste possivel!):");
  for (const e of exemplos) {
    console.log(`   q="${e.q}" artista="${e.artista}"`);
    console.log(`      "${e.a}" vs "${e.b}"`);
    console.log(`      COM bonus: ${e.comA} vs ${e.comB} (sinal ${Math.sign(e.comA - e.comB)})`);
    console.log(`      SEM bonus: ${e.semA} vs ${e.semB} (sinal ${Math.sign(e.semA - e.semB)})`);
  }
} else {
  console.log("");
  console.log("NENHUMA inversao. Neste espaco varrido, o bonus de nome igual");
  console.log("nunca muda a ordem relativa de dois itens — ele so AMPLIA a");
  console.log("vantagem de quem ja ganhava. A mutacao e EQUIVALENTE aqui.");
  console.log("");
  console.log("POR QUE: quando o nome e igual a consulta, ele ja esta na faixa");
  console.log("mais alta de score (cobertura total + nome contido + nome igual).");
  console.log("Nao existe nome que fique ENTRE o score com e sem o bonus, porque");
  console.log("a queda de 120 ainda deixa o item acima de todo concorrente");
  console.log("possivel — a cobertura textual ja o colocava la.");
}
