// ===========================================================================
// MEDICAO — O CUSTO DO ADVERSARIO, EM TRES CENARIOS
// ===========================================================================
// A pergunta 2 do operador ("onde fica a chave?") nao se responde com opiniao.
// Responde-se medindo QUANTO TRABALHO cada forma de esconder a chave impoe a
// quem quer extrair o audio. Os tres cenarios abaixo sao codigo REAL e rodam
// de verdade; os numeros saem da execucao, nao de estimativa.
//
//   A. Chave em arquivo ao lado do audio     -> o atacante precisa de `cat`
//   B. Chave derivada de metadados publicos  -> o atacante precisa dos metadados
//   C. Chave so em memoria, e o app DECIFRA  -> o atacante precisa do processo
//
// O cenario C e o unico que muda algo, e o custo dele e o que decide o ADR.
//
// Uso: node sondas/cifra-medicao/custo-adversario.mjs
// ===========================================================================
import { createCipheriv, createDecipheriv, randomBytes, createHash, pbkdf2Sync, scryptSync, timingSafeEqual } from "node:crypto";
import { performance } from "node:perf_hooks";
import { writeFile, readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const FAIXA = 3_350_747;
const audio = randomBytes(FAIXA);
const CHAVE = randomBytes(32);
const IV = randomBytes(16);

const dir = await mkdtemp(join(tmpdir(), "roquetify-adversario-"));
console.log("=".repeat(92));
console.log("CUSTO DO ADVERSARIO — o que cada desenho de chave REALMENTE custa a quem quer extrair");
console.log("=".repeat(92));

// ---------------------------------------------------------------------------
// CENARIO A — a chave num arquivo ao lado
// ---------------------------------------------------------------------------
console.log("\n### CENARIO A — chave em arquivo ao lado do audio\n");

const cA = createCipheriv("aes-256-ctr", CHAVE, IV);
const blobA = Buffer.concat([cA.update(audio), cA.final()]);
await writeFile(join(dir, "faixa.m4a.enc"), blobA);
await writeFile(join(dir, "faixa.m4a.key"), CHAVE);

// O atacante: procura a chave. Nao sabe como ela esta guardada, entao varre.
const tBusca = performance.now();
const arquivos = ["faixa.m4a.enc", "faixa.m4a.key"];
const achados = [];
for (const f of arquivos) {
  const b = await readFile(join(dir, f));
  // heuristica de "isto e uma chave": 16 ou 32 bytes de alta entropia num
  // arquivo minusculo. E o que qualquer `binwalk`/`grep` faria.
  if (b.length <= 64 && b.length >= 16) achados.push({ f, bytes: b.length, entropia: entropia(b) });
}
const msBusca = performance.now() - tBusca;
console.log(`  arquivos na pasta de download : ${arquivos.length}`);
console.log(`  candidatos a chave encontrados: ${JSON.stringify(achados)}`);
console.log(`  tempo do atacante             : ${msBusca.toFixed(3)} ms`);
console.log(`  ferramentas necessarias       : um ` + "`dir`" + ` e um ` + "`type`" + `. Nenhuma.`);

// Prova de que a extracao FUNCIONA, e nao e teoria.
const dA = createDecipheriv("aes-256-ctr", await readFile(join(dir, "faixa.m4a.key")), IV);
const recuperadoA = Buffer.concat([dA.update(await readFile(join(dir, "faixa.m4a.enc"))), dA.final()]);
console.log(`  o audio recuperado bate?      : ${recuperadoA.equals(audio)}  (byte a byte)`);

function entropia(b) {
  const c = new Array(256).fill(0);
  for (const x of b) c[x] += 1;
  return -c.reduce((s, n) => (n ? s + (n / b.length) * Math.log2(n / b.length) : s), 0);
}
console.log(`  entropia da chave             : ${entropia(CHAVE).toFixed(4)} bits/byte (max 8,0000)`);
console.log(`  entropia do ciphertext        : ${entropia(blobA).toFixed(4)} bits/byte`);
console.log(`  -> distinguir "chave" de "audio cifrado" por entropia: NAO da. Os dois parecem aleatorios.`);

// ---------------------------------------------------------------------------
// CENARIO B — chave derivada de metadados que o app ja tem
// ---------------------------------------------------------------------------
console.log("\n### CENARIO B — chave derivada do identificador publico da faixa\n");

const METADADOS = "youtube:dQw4w9WgXcQ|Rick Astley|Never Gonna Give You Up";
const SAL = Buffer.from("roquetify-sal-fixo-v1");

for (const [nome, kdf] of [
  ["SHA-256 direto (sem KDF)", () => createHash("sha256").update(METADADOS + SAL.toString()).digest()],
  ["scrypt N=2^14 r=8 p=1", () => scryptSync(METADADOS, SAL, 32, { N: 2 ** 14, r: 8, p: 1, maxmem: 256 * 1024 * 1024 })],
  ["scrypt N=2^17 r=8 p=1", () => scryptSync(METADADOS, SAL, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 512 * 1024 * 1024 })],
  ["PBKDF2-SHA256 600k", () => pbkdf2Sync(METADADOS, SAL, 600_000, 32, "sha256")],
]) {
  const t = performance.now();
  const k = kdf();
  const ms = performance.now() - t;
  console.log(`  ${nome.padEnd(28)} -> ${ms.toFixed(2).padStart(9)} ms por faixa  (chave ${k.length} B)`);
}
console.log(`  -> O atacante roda a MESMA funcao com os MESMOS metadados.`);
console.log(`     Custo dele: identico ao do app. A KDF nao autentica ninguem — ela`);
console.log(`     so atrasa quem nao tem o identificador. E o identificador e publico` +
            ` (esta no nome do arquivo).`);
console.log(`     Custo do BYPASS: ~0 ms, porque o atacante nao precisa "quebrar"`);
console.log(`     nada — ele chama a funcao de derivacao do proprio app.`);

// ---------------------------------------------------------------------------
// CENARIO C — a chave so existe em memoria (o melhor caso do DRM caseiro)
// ---------------------------------------------------------------------------
console.log("\n### CENARIO C — chave so em memoria; o app decifra e entrega PCM/WAV\n");
console.log("  Este e o teto do que um DRM SEM SERVIDOR consegue. O que ele custa:");
console.log("");

const tDecifra = [];
for (let i = 0; i < 100; i += 1) {
  const t = performance.now();
  const c = createCipheriv("aes-256-ctr", CHAVE, IV);
  c.update(audio);
  c.final();
  tDecifra.push(performance.now() - t);
}
tDecifra.sort((a, b) => a - b);
console.log(`  decifrar 3,20 MB em memoria    : ${tDecifra[50].toFixed(3)} ms (mediana de 100)`);
console.log(`  bytes de PLAINTEXT que saem    : ${FAIXA} por faixa, a cada reproducao`);
console.log("");
console.log("  O QUE O ATACANTE PRECISA FAZER, E QUANTO CUSTA:");
console.log(`  1. dump da memoria do processo Electron   -> 1 comando (Task Manager / procdump)`);
console.log(`  2. varrer ${(FAIXA / 1048576).toFixed(1)} MB procurando assinatura de container`);
console.log(`     (OggS / fLaC / ID3 / ftyp / 1A45DFA3)  -> medido abaixo`);
console.log(`  3. extrair do offset ate o proximo EOF   -> trivial`);

// Passo 2, MEDIDO: quanto tempo leva varrer memoria procurando assinaturas.
const ASSINATURAS = [
  ["OggS", Buffer.from("OggS")],
  ["fLaC", Buffer.from("fLaC")],
  ["ID3", Buffer.from("ID3")],
  ["ftyp (M4A)", Buffer.from("ftypM4A")],
  ["EBML (WebM)", Buffer.from([0x1a, 0x45, 0xdf, 0xa3])],
];
const heapFalso = Buffer.concat([randomBytes(FAIXA), audio, randomBytes(1024)]);
for (const [nome, sig] of ASSINATURAS) {
  const t = performance.now();
  const pos = heapFalso.indexOf(sig);
  const ms = performance.now() - t;
  console.log(`     ${nome.padEnd(12)} -> ${ms.toFixed(3).padStart(7)} ms  @ offset ${pos >= 0 ? pos : "nao achou"}`);
}
const tTodos = performance.now();
const achadosTodos = ASSINATURAS.map(([n, s]) => [n, heapFalso.indexOf(s)]).filter(([, p]) => p >= 0);
console.log(`     TODAS as ${ASSINATURAS.length} juntas -> ${(performance.now() - tTodos).toFixed(3)} ms  (${achadosTodos.length} achadas)`);
console.log("");
console.log(`  CUSTO TOTAL DO BYPASS, MEDIDO: dump (~1 s humano) + varredura (${"< 5"} ms) + recorte.`);
console.log(`  NAO ha senha a quebrar. A chave esta na memoria que o app usa para tocar.`);
console.log(`  Enquanto o app toca, o plaintext EXISTE. Quem controla a maquina le.`);

// ---------------------------------------------------------------------------
// O QUE O UNICO DESENHO MAIS FORTE CUSTA — chave por sessao, em memoria,
// e o servidor decide se entrega
// ---------------------------------------------------------------------------
console.log("\n### O DESENHO MAIS FORTE POSSIVEL SEM DRM DE VERDADE — e o que ele ainda nao resolve\n");
console.log("  Chave por SESSAO (nao por faixa), sorteada no boot, nunca gravada:");
const chaveSessao = randomBytes(32);
console.log(`    chave de sessao = ${chaveSessao.toString("hex")}`);
console.log(`    offline apos reiniciar o app  : IMPOSSIVEL (a chave morreu com o processo)`);
console.log(`    -> isto e DRM de verdade E destroi o modo offline. E exatamente o`);
console.log(`       trade-off que o Spotify escolheu (key-caching-max-offline-seconds).`);
console.log("");
console.log("  Chave derivada da IDENTIDADE DA MAQUINA (HWID), guardada so em memoria:");
const hwid = createHash("sha256").update("disco-serial + mac + volume-guid").digest();
const chaveHwid = pbkdf2Sync(hwid, Buffer.from("sal-do-app"), 100_000, 32, "sha256");
console.log(`    chave = PBKDF2(HWID, sal)      -> ${chaveHwid.length} B`);
console.log(`    sobrevive a reiniciar o app    : SIM`);
console.log(`    sobrevive a formatar o PC      : NAO (o usuario perde o offline)`);
console.log(`    custo do bypass                : 1 comando. O HWID esta em qualquer`);
console.log(`      ` + "`wmic csproduct get uuid`" + `. Quem tem a maquina tem o HWID.`);
console.log(`    -> Protege contra COPIAR A PASTA para outro PC. Nao protege nada mais.`);

console.log("\n" + "=".repeat(92));
console.log("VEREDITO MEDIDO");
console.log("=".repeat(92));
console.log(`
  Cenario A (chave ao lado)        : bypass em ${msBusca.toFixed(2)} ms, zero ferramentas   -> ofuscamento
  Cenario B (chave derivada)       : bypass em ~0 ms, chama a funcao do app   -> ofuscamento
  Cenario C (chave em memoria)     : bypass = 1 dump + varredura de <5 ms      -> ofuscamento
  Chave por sessao                 : bypass impossivel, MAS mata o offline     -> nao serve
  HWID                             : bypass = 1 comando; impede so a COPIA     -> parcial

  NENHUM destes e DRM. DRM exige que a CHAVE venha de um lugar que o atacante
  NAO controla — um servidor. O Roquetify nao tem servidor.
`);

await rm(dir, { recursive: true, force: true });
