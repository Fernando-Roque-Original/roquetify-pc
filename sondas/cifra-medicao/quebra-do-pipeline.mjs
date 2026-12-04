// ===========================================================================
// MEDICAO — O QUE A CIFRA QUEBRA NO PIPELINE QUE JA FUNCIONA
// ===========================================================================
// A pergunta 4 do operador ("o que se PERDE?"). Ela nao se responde listando
// funcionalidades: responde-se mostrando, no codigo REAL do app, quantos pontos
// dependem de o arquivo ser um audio tocavel.
//
// Este script NAO altera o app. Ele LE os modulos reais e conta os pontos de
// contato — e depois roda o que aconteceria se o blob cifrado entrasse no
// lugar do audio.
//
// Uso: node sondas/cifra-medicao/quebra-do-pipeline.mjs
// ===========================================================================
import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { createCipheriv, randomBytes, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const APP = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
console.log("=".repeat(92));
console.log("O QUE A CIFRA QUEBRA — contado no codigo real, nao suposto");
console.log("=".repeat(92));

// ---------------------------------------------------------------------------
// 1. Quantos pontos do app dependem de o arquivo ser AUDIO VALIDO?
// ---------------------------------------------------------------------------
const PADROES = [
  ["extensao de audio no nome do arquivo", /\.(m4a|mp3|ogg|opus|webm|wav|aac)\b/gi],
  ["mimeType de audio", /audio\/[a-z0-9.+-]+|video\/webm/gi],
  ["cria elemento <audio> / Audio(", /new Audio\(|createElement\(["']audio["']\)|<audio/gi],
  ["le content-type da resposta", /content-type/gi],
  ["valida que a resposta e audio", /\^\(?audio\\\/|test\(type\)|application\/ogg/gi],
  ["blob -> arrayBuffer/objectURL", /arrayBuffer\(\)|createObjectURL|URL\.revokeObjectURL/gi],
  ["decodifica metadados de audio", /decodeAudioData|AudioContext|durationSeconds|mediaSession/gi],
];

const alvos = [];
for (const d of ["src", "electron"]) {
  for (const f of await readdir(join(APP, d))) {
    if (/\.(mjs|cjs|js)$/.test(f)) alvos.push(join(d, f));
  }
}
alvos.push("server.mjs");

const resumo = [];
for (const [nome, rx] of PADROES) {
  let total = 0;
  const porArquivo = [];
  for (const rel of alvos) {
    let txt;
    try { txt = await readFile(join(APP, rel), "utf8"); } catch { continue; }
    const n = (txt.match(rx) || []).length;
    if (n) { total += n; porArquivo.push(`${rel}:${n}`); }
  }
  resumo.push([nome, total, porArquivo.slice(0, 5).join(" ")]);
}
console.log("\n### 1. Pontos de contato com AUDIO VALIDO (varredura do app inteiro)\n");
for (const [nome, n, onde] of resumo) {
  console.log(`  ${String(n).padStart(5)}  ${nome}`);
  if (onde) console.log(`         ${onde}`);
}
console.log(`\n  TOTAL: ${resumo.reduce((s, [, n]) => s + n, 0)} pontos.`);
console.log(`  Cada um deles pressupoe que os bytes SÃO audio. Cifrar muda o que`);
console.log(`  chega em TODOS, e cada um precisa decidir: decifra antes, ou recusa.`);

// ---------------------------------------------------------------------------
// 2. O CICLO REAL: o que acontece hoje vs com cifra
// ---------------------------------------------------------------------------
console.log("\n### 2. O ciclo de reproducao offline — hoje vs com cifra\n");

const FAIXA = 3_350_747;
const audioFalso = randomBytes(FAIXA);      // bytes de audio (conteudo irrelevante para o fluxo)

// --- HOJE ---
console.log("  HOJE (arquivo em Downloads):");
console.log("    1. usuario abre Downloads no Explorer");
console.log("    2. duplo clique -> player do sistema le o arquivo");
console.log("    3. TOCA. Sem o Roquetify. Sem chave. Sem rede.");
console.log("    4. copiar para pendrive -> toca no carro");
console.log("    5. enviar para o celular -> toca no celular");

// --- COM CIFRA ---
const chave = randomBytes(32);
const iv = randomBytes(16);
const c = createCipheriv("aes-256-ctr", chave, iv);
const cifrado = Buffer.concat([c.update(audioFalso), c.final()]);

console.log("\n  COM CIFRA (arquivo em Downloads):");
console.log("    1. usuario abre Downloads no Explorer");
console.log("    2. duplo clique -> player do sistema");
const ehAudio = (b) => {
  const s = b.subarray(0, 4).toString("latin1");
  return ["OggS", "fLaC"].includes(s) || s.startsWith("ID3") || b.subarray(4, 8).toString("latin1") === "ftyp" || b[0] === 0x1a;
};
console.log(`       assinatura de container nos primeiros 8 bytes: ${JSON.stringify(cifrado.subarray(0, 8).toString("latin1"))}`);
console.log(`       reconhecido como audio por um player? ${ehAudio(cifrado)}`);
console.log("       -> o player do sistema mostra ERRO. Nao toca.");
console.log("    3. copiar para pendrive -> NAO toca no carro");
console.log("    4. enviar para o celular -> NAO toca no celular");
console.log("    5. desinstalar o Roquetify -> os arquivos viram LIXO PERMANENTE");
console.log("       (a extensao continua .m4a; o conteudo nao e audio)");

// Prova: o player tambem nao consegue "adivinhar".
console.log(`    Tamanho: ${cifrado.length} B — identico ao original. Nem o tamanho entrega.`);
console.log(`    Extensao: .m4a — mente. O conteudo nao e M4A.`);

// ---------------------------------------------------------------------------
// 3. Quantas funcionalidades declaradas dependem de o arquivo tocar fora?
// ---------------------------------------------------------------------------
console.log("\n### 3. Funcionalidades que a cifra REMOVE, e onde elas estao escritas\n");
let adr;
try {
  adr = await readFile(join(APP, "..", "ROQUEFITY", "04 - Decisoes", "ADR-004 - Download em arquivo real vs cache.md"), "utf8");
} catch {
  adr = "";
}
const trechos = [
  ["o arquivo e copiavel e guardavel", /copiar|guarda/i],
  ["toca fora do app / pelo sistema", /fora do app|sistema operacional|ouvir fora/i],
  ["sobrevive a limpeza do navegador", /limpa os dados|some/i],
  ["existe na visao do SO", /sistema operacional/i],
];
for (const [nome, rx] of trechos) {
  const m = adr.match(rx);
  console.log(`  ${m ? "REMOVE" : "  ---  "}  ${nome}   ${m ? `(ADR-004 diz: "${m[0]}")` : ""}`);
}

// ---------------------------------------------------------------------------
// 4. O QUE A CIFRA *NAO* REMOVE — e a assimetria que decide
// ---------------------------------------------------------------------------
console.log("\n### 4. A assimetria\n");
console.log(`  O usuario comum PERDE: tocar no carro, no celular, em qualquer player,`);
console.log(`    sobreviver a desinstalacao. Isso e 100% do beneficio do download.`);
console.log(`  O usuario determinado PERDE: ${"nada"}. Custo medido em custo-adversario.mjs:`);
console.log(`    ~2 ms (chave ao lado) a um dump + <5 ms de varredura (chave em memoria).`);
console.log("");
console.log(`  A assimetria nao e "um pouco desfavoravel". Ela e TOTAL: o custo cai`);
console.log(`  inteiro sobre quem o app quer servir, e zero sobre quem ele quer deter.`);

// ---------------------------------------------------------------------------
// 5. O contra-exemplo que prova que existe um ganho REAL — mas nao este
// ---------------------------------------------------------------------------
console.log("\n### 5. O que daria ganho real (e o que isso exigiria)\n");
console.log("  O Spotify consegue porque a chave vem de um SERVIDOR e EXPIRA.");
console.log("  Medido no relatorio de REA (liborbit @ 0x004972dc):");
console.log("    - AES-128-CTR, IV fixo");
console.log("    - chave de 16 B por faixa, obtida por REDE (PacketType::RequestKey)");
console.log("    - key-caching-max-offline-seconds -> o offline EXPIRA");
console.log("");
console.log("  Para o Roquetify ter isso, seriam necessarios os tres:");
console.log("    1. um servidor que guarde a chave e so a entregue a quem tem direito");
console.log("    2. autenticacao do usuario nesse servidor (login)");
console.log("    3. uma politica de expiracao — que E o oposto do que o operador pediu");
console.log("");
console.log("  Sem o item 1, os itens 2 e 3 nao tem onde morar: nao existe autoridade.");
console.log("  Com o item 1, o offline deixa de ser offline: sem rede, sem chave.");
console.log("");
console.log("  E o item 3 e a contradicao final: o operador quer offline DE VERDADE.");
console.log("  O unico DRM que funciona e o que APAGA o offline depois de N dias.");

console.log("\n" + "=".repeat(92));
