/**
 * POR QUE AS 3 MUTACOES RESTANTES SOBREVIVEM
 *
 * Nao vou ajustar o teste antes de saber a resposta. As tres hipoteses:
 *
 *  A) A mutacao e EQUIVALENTE — nao muda nenhum resultado possivel, entao
 *     nenhum teste pode pega-la, e o certo e remover o codigo ou descobrir
 *     qual outra coisa ja garante a propriedade.
 *  B) A mutacao muda o resultado, mas so em cenarios que meus testes nao
 *     montam — e ai o buraco e real e o teste tem de ser escrito.
 *  C) A mutacao nao esta sendo aplicada de verdade.
 *
 * Cada bloco abaixo distingue as tres com medicao.
 */
import { readFileSync, writeFileSync, copyFileSync, unlinkSync } from "node:fs";
import { execSync } from "node:child_process";

const ALVO = "src/rank.mjs";
const BACKUP = `${ALVO}.bak`;
const original = readFileSync(ALVO, "utf8");
copyFileSync(ALVO, BACKUP);

/**
 * Roda UMA mutacao e SEMPRE restaura o alvo.
 *
 * ===========================================================================
 * O `finally` NAO E ESTILO — E A CORRECAO DE UM DEFEITO QUE ACONTECEU
 * ===========================================================================
 * A versao anterior restaurava DEPOIS do bloco de teste:
 *
 *     writeFileSync(ALVO, mutado);
 *     ...roda o teste, que LANCA de proposito...
 *     writeFileSync(ALVO, original);     // <<< nunca chegava aqui
 *
 * Em 20/10 esta sonda foi interrompida no meio e deixou `src/rank.mjs`
 * **MUTADO** — sem a penalidade de variante, o que faz um `cover` ganhar de
 * uma versao `(Live)`. O codigo mutado ficou em producao ate um teste
 * vermelho na suite apontar.
 *
 * **As sondas de mutacao sao justamente as que esperam excecao.** Restaurar
 * "depois" sem `finally` falha exatamente no caso normal de uso.
 *
 * O `restaurar()` tambem roda no `process.on("exit")`, porque uma sonda
 * interrompida por Ctrl+C ou por timeout mataria o processo antes do `finally`
 * do laco terminar.
 */
function restaurar() {
  try {
    writeFileSync(ALVO, original);
  } catch (e) {
    console.error(`FALHA AO RESTAURAR ${ALVO}: ${e?.message ?? e}`);
  }
}
process.on("exit", restaurar);
process.on("SIGINT", () => { restaurar(); process.exit(130); });
process.on("SIGTERM", () => { restaurar(); process.exit(143); });

function comMutacao(nome, mutar, sonda) {
  const mutado = mutar(original);
  if (mutado === original) {
    console.log(`\n### ${nome}\n   NAO CASOU — a mutacao nem foi aplicada`);
    return;
  }
  writeFileSync(ALVO, mutado);
  try {
    let caiu = false;
    try {
      execSync("node --test test/relevancia.test.js", { stdio: "pipe" });
    } catch {
      caiu = true;
    }
    console.log(`\n### ${nome}`);
    console.log(`   suite caiu? ${caiu ? "SIM" : "NAO"}`);
    writeFileSync("_sonda.mjs", sonda);
    try {
      const saida = execSync("node _sonda.mjs", { encoding: "utf8" }).trim();
      console.log(saida.split("\n").map((l) => `   ${l}`).join("\n"));
    } catch (e) {
      console.log(`   sonda falhou: ${String(e.stderr ?? e).split("\n").slice(0, 3).join(" ")}`);
    }
  } finally {
    // O ALVO VOLTA AQUI, aconteca o que acontecer.
    writeFileSync(ALVO, original);
    try { unlinkSync("_sonda.mjs"); } catch {}
  }
}

// ---------------------------------------------------------------------------
// MUTACAO 1: sem penalidade de variante
// ---------------------------------------------------------------------------
comMutacao(
  "MUTACAO 1: sem penalidade de variante (`identidade + bonus`)",
  (t) => t.replace("identidade - penalidade + bonus", "identidade + bonus"),
  `
import { pontuarIdentidade, ordenarPorIdentidade } from "../src/rank.mjs";
const E = new Map([["audius",{audioScope:"full",seekable:true,truncatedAt:0}]]);
// O pior caso: MESMO nome, MESMO artista, so o sufixo "Cover" difere.
const limpo = { name:"Blinding Lights", creator:"The Weeknd", source:"audius" };
const cover = { name:"Blinding Lights Cover", creator:"The Weeknd", source:"audius" };
const pl = pontuarIdentidade("blinding lights", limpo);
const pc = pontuarIdentidade("blinding lights", cover);
console.log("limpo=" + pl.total + " (id=" + pl.identidade + " pen=" + pl.penalidade + ")");
console.log("cover=" + pc.total + " (id=" + pc.identidade + " pen=" + pc.penalidade + ")");
console.log("diferenca=" + (pl.total - pc.total));
console.log("a IDENTIDADE sozinha ja separa? " + (pl.identidade > pc.identidade ? "SIM" : "NAO"));
`
);

// ---------------------------------------------------------------------------
// MUTACAO 2: sort instavel
// ---------------------------------------------------------------------------
comMutacao(
  "MUTACAO 2: sort sem o desempate por indice",
  (t) => t.replace(
    "(b.reproducao - a.reproducao) ||\n      (a.indice - b.indice)",
    "(b.reproducao - a.reproducao)"
  ),
  `
import { ordenarPorIdentidade } from "../src/rank.mjs";
const E = new Map([["audius",{audioScope:"full",seekable:true,truncatedAt:0}]]);
const dez = Array.from({length:10},(_,i)=>({id:"n"+i,name:"X",creator:"Y",source:"audius"}));
const o = ordenarPorIdentidade("x y", dez, E).map(i=>i.id).join(",");
console.log("entrada: " + dez.map(i=>i.id).join(","));
console.log("saida  : " + o);
console.log("preservou? " + (o === dez.map(i=>i.id).join(",") ? "SIM" : "NAO"));
console.log("-> o Array.sort do V8 e ESTAVEL por especificacao desde ES2019.");
`
);

// ---------------------------------------------------------------------------
// MUTACAO 3: nome IGUAL a consulta
// ---------------------------------------------------------------------------
comMutacao(
  "MUTACAO 3: sem o bonus de nome IGUAL a consulta",
  (t) => t.replace("if (nome === consulta) identidade += 120;", ""),
  `
import { pontuarIdentidade, ordenarPorIdentidade } from "../src/rank.mjs";
const E = new Map([["audius",{audioScope:"full",seekable:true,truncatedAt:0}]]);
// O caso: consulta de UMA palavra. "envolver": nome igual vs nome com sobra.
const igual   = { name:"Envolver", creator:"Anitta", source:"audius" };
const comSobra= { name:"Envolver Ao Vivo", creator:"Anitta", source:"audius" };
const pi = pontuarIdentidade("envolver", igual);
const ps = pontuarIdentidade("envolver", comSobra);
console.log("igual   =" + pi.total + " (id=" + pi.identidade + " pen=" + pi.penalidade + ")");
console.log("comSobra=" + ps.total + " (id=" + ps.identidade + " pen=" + ps.penalidade + ")");
console.log("diferenca=" + (pi.total - ps.total));
const o = ordenarPorIdentidade("envolver",[comSobra,igual],E);
console.log("heroi: " + o[0].name + "  -> o correto venceu? " + (o[0].name==="Envolver"?"SIM":"NAO"));
`
);

unlinkSync(BACKUP);
console.log("\n=== arquivo restaurado ===");
