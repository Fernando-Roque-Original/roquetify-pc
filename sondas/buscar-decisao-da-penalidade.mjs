/**
 * A PENALIDADE DE VARIANTE E A ESTABILIDADE DECIDEM ALGUMA COISA?
 *
 * O diagnostico anterior mostrou que tres mutacoes sobrevivem porque sao
 * EQUIVALENTES nos cenarios que testei. Mas "equivalente no que testei" nao
 * e "equivalente". Preciso saber se existe ALGUM caso onde cada mecanismo e
 * a unica coisa que decide. Se nao existir, e codigo morto e sai.
 *
 * Este arquivo PROCURA esse caso por forca bruta em vez de argumentar.
 */
import { pontuarIdentidade, ordenarPorIdentidade } from "../src/rank.mjs";

const E = new Map([["audius", { audioScope: "full", seekable: true, truncatedAt: 0 }]]);

// ---------------------------------------------------------------------------
// 1. A penalidade de variante consegue inverter alguma ordem?
//
// Para isso preciso de dois itens com a MESMA identidade textual e variantes
// diferentes. Se a identidade ja difere, ela decide sozinha e a penalidade
// e irrelevante. Procuro exaustivamente.
// ---------------------------------------------------------------------------
console.log("=== 1. Existe par onde SO a penalidade de variante decide? ===");

const TITULOS = [
  "Song", "Song Live", "Song (Live)", "Song Cover", "Song Remix",
  "Song Instrumental", "Song (Ao Vivo)", "Song Karaoke", "Song Version",
  "Live Song", "Cover Song", "Song Mix"
];
const CONSULTAS = ["song", "song live", "song cover", "song remix", "live song"];

let decisivos = 0;
for (const q of CONSULTAS) {
  for (const nomeA of TITULOS) {
    for (const nomeB of TITULOS) {
      if (nomeA === nomeB) continue;
      const a = { name: nomeA, creator: "Artista", source: "audius" };
      const b = { name: nomeB, creator: "Artista", source: "audius" };
      const pa = pontuarIdentidade(q, a);
      const pb = pontuarIdentidade(q, b);
      if (pa.variante === pb.variante) continue;
      // A identidade pura ja ordena?
      const semPenalidade = pa.identidade - pb.identidade;
      const comPenalidade = pa.total - pb.total;
      // Decisivo = a penalidade INVERTE o sinal da identidade pura.
      if (Math.sign(semPenalidade) !== Math.sign(comPenalidade) && semPenalidade !== 0) {
        console.log(`   DECISIVO: q="${q}"  "${nomeA}" (${pa.variante}) vs "${nomeB}" (${pb.variante})`);
        console.log(`      identidade pura: ${pa.identidade} vs ${pb.identidade} (sinal ${Math.sign(semPenalidade)})`);
        console.log(`      com penalidade : ${pa.total} vs ${pb.total} (sinal ${Math.sign(comPenalidade)})`);
        decisivos += 1;
      }
    }
  }
}
console.log(`   total de pares onde a penalidade INVERTE a ordem: ${decisivos}`);
if (!decisivos) {
  console.log("   -> a penalidade nunca inverte; ela so AMPLIA uma diferenca que a");
  console.log("      identidade textual ja criava. Nos cenarios varridos.");
}

// ---------------------------------------------------------------------------
// 2. A penalidade muda a POSICAO em uma lista realista, sem inverter par?
//    Ampliar diferenca pode ser suficiente para o desempate de reproducao
//    dar outro vencedor — e ai ela importa mesmo sem inverter.
// ---------------------------------------------------------------------------
console.log("");
console.log("=== 2. A penalidade muda o VENCEDOR por causa do desempate? ===");
let vitimas = 0;
for (const q of CONSULTAS) {
  for (const nomeA of TITULOS) {
    for (const nomeB of TITULOS) {
      if (nomeA === nomeB) continue;
      const pa = pontuarIdentidade(q, { name: nomeA, creator: "Artista" });
      const pb = pontuarIdentidade(q, { name: nomeB, creator: "Artista" });
      if (pa.variante === pb.variante) continue;
      // Ambos completos: o desempate de reproducao empata, entao a ordem
      // depende so do total. Ja coberto pelo bloco 1.
      // Agora: A completo vs B com escopo pior (amostra).
      const aCompleto = { name: nomeA, creator: "Artista", source: "audius" };
      const bAmostra = { name: nomeB, creator: "Artista", source: "deezer" };
      const EA = new Map([
        ["audius", { audioScope: "full", seekable: true, truncatedAt: 0 }],
        ["deezer", { audioScope: "preview", seekable: false, truncatedAt: 0 }]
      ]);
      const com = ordenarPorIdentidade(q, [aCompleto, bAmostra], EA)[0].name;
      const sem = (() => {
        // simula sem penalidade: recalcula os totais
        const ta = pa.identidade + pa.bonus;
        const tb = pb.identidade + pb.bonus;
        if (ta !== tb) return ta > tb ? nomeA : nomeB;
        return nomeA; // audius (full) ganha o desempate
      })();
      if (com !== sem) {
        if (vitimas < 5) {
          console.log(`   q="${q}"  "${nomeA}"(${pa.variante}) vs "${nomeB}"(${pb.variante})`);
          console.log(`      com penalidade: ${com}   |   sem: ${sem}`);
        }
        vitimas += 1;
      }
    }
  }
}
console.log(`   casos onde a penalidade muda o vencedor: ${vitimas}`);

// ---------------------------------------------------------------------------
// 3. A estabilidade do sort: o V8 e estavel. Existe ambiente onde nao e?
// ---------------------------------------------------------------------------
console.log("");
console.log("=== 3. A estabilidade do Array.sort ===");
const itens = Array.from({ length: 30 }, (_, i) => ({
  id: `n${String(i).padStart(2, "0")}`, name: "X", creator: "Y", source: "audius"
}));
// Ordenacao com comparador que sempre devolve 0: se o sort for estavel,
// a ordem de entrada sobrevive intacta.
const embaralhado = [...itens].sort(() => 0);
const preservou = embaralhado.map((i) => i.id).join(",") === itens.map((i) => i.id).join(",");
console.log(`   sort com comparador sempre-0 preserva a ordem? ${preservou ? "SIM" : "NAO"}`);
console.log(`   node ${process.version} — Array.prototype.sort e estavel por especificacao (ES2019+)`);
console.log(`   -> o desempate por indice em `+"`ordenarPorIdentidade`"+` e REDUNDANTE no Node.`);
console.log(`      Fica como documentacao da INTENCAO, mas nao protege nada.`);
