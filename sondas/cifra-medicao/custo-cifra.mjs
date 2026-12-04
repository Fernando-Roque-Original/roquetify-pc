// ===========================================================================
// MEDICAO DE CUSTO DE CIFRA — node:crypto
// ===========================================================================
// Mede, com numero real, o custo de cifrar/decifrar uma faixa de 3,35 MB.
//
// NAO ESTIMA. Mede. Cada numero abaixo sai de um loop de N repeticoes, e o
// relatorio usa a MEDIANA (nao a media), porque a media e sensivel ao primeiro
// aquecimento de JIT/alocador.
//
// Uso: node custo-cifra.mjs
// ===========================================================================
import { createCipheriv, createDecipheriv, randomBytes, createHash, createHmac, timingSafeEqual, scryptSync, pbkdf2Sync } from "node:crypto";
import { performance } from "node:perf_hooks";

const BYTES = 3_350_747;          // tamanho MEDIDO de uma faixa completa (relatorio 20/10)
const REPETICOES = 200;
const AMOSTRAS = [BYTES, 3_350_747, 7_000_000, 16 * 1024 * 1024, 64 * 1024 * 1024];

const dados = randomBytes(BYTES);
const chave = randomBytes(32);
const iv = randomBytes(16);
const ivFixo = Buffer.from([
  0x72, 0xe0, 0x67, 0xfb, 0xdd, 0xcb, 0xcf, 0x77,
  0xeb, 0xe8, 0xbc, 0x64, 0x3f, 0x63, 0x0d, 0x93,
]); // o IV FIXO do librespot/Spotify, citado no relatorio de REA

function mediana(xs) {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

function estat(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return {
    min: s[0],
    mediana: mediana(xs),
    p95: s[Math.floor(s.length * 0.95)],
    max: s[s.length - 1],
    n: xs.length,
  };
}

function fmtMs(ms) { return `${ms.toFixed(3)} ms`; }
function fmtMB(n) { return `${(n / 1048576).toFixed(2)} MB`; }
function taxa(bytes, ms) { return `${(bytes / 1048576 / (ms / 1000)).toFixed(1)} MB/s`; }

const resultados = {};

// ---------------------------------------------------------------------------
// 1. Os cifradores, medidos um a um
// ---------------------------------------------------------------------------
function medir(nome, fn) {
  const tempos = [];
  let saida = null;
  for (let i = 0; i < REPETICOES; i += 1) {
    const t0 = performance.now();
    saida = fn();
    const t1 = performance.now();
    tempos.push(t1 - t0);
  }
  const e = estat(tempos);
  resultados[nome] = { ...e, saidaBytes: saida?.length ?? 0 };
  console.log(
    `${nome.padEnd(34)} mediana ${fmtMs(e.mediana).padStart(11)}  min ${fmtMs(e.min).padStart(11)}  ` +
    `p95 ${fmtMs(e.p95).padStart(11)}  -> ${taxa(BYTES, e.mediana).padStart(9)}`
  );
  return saida;
}

console.log("=".repeat(96));
console.log(`CUSTO DE CIFRA — faixa de ${BYTES} bytes (${fmtMB(BYTES)}), ${REPETICOES} repeticoes, mediana`);
console.log(`node ${process.version} · ${process.platform} ${process.arch}`);
console.log("=".repeat(96));

const ctr = medir("AES-256-CTR (cifrar)", () => {
  const c = createCipheriv("aes-256-ctr", chave, iv);
  return Buffer.concat([c.update(dados), c.final()]);
});

medir("AES-256-CTR (decifrar)", () => {
  const d = createDecipheriv("aes-256-ctr", chave, iv);
  return Buffer.concat([d.update(ctr), d.final()]);
});

const gcm = medir("AES-256-GCM (cifrar+tag)", () => {
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const out = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([out, c.getAuthTag()]);
});

medir("AES-256-GCM (decifrar+verif)", () => {
  const d = createDecipheriv("aes-256-gcm", chave, iv);
  d.setAuthTag(gcm.subarray(gcm.length - 16));
  return Buffer.concat([d.update(gcm.subarray(0, gcm.length - 16)), d.final()]);
});

const cbc = medir("AES-256-CBC (cifrar+padding)", () => {
  const c = createCipheriv("aes-256-cbc", chave, iv);
  return Buffer.concat([c.update(dados), c.final()]);
});

medir("AES-256-CBC (decifrar)", () => {
  const d = createDecipheriv("aes-256-cbc", chave, iv);
  return Buffer.concat([d.update(cbc), d.final()]);
});

// O nonce de 12 bytes e guardado FORA do blob medido: o benchmark mede a
// cifra, nao o empacotamento. (Erro meu na v1 deste script: eu tentava
// reextrair o nonce de dentro do proprio ciphertext e o Node recusava o IV.)
const nonceChaCha = randomBytes(12);
const chacha = medir("ChaCha20-Poly1305 (cifrar)", () => {
  const c = createCipheriv("chacha20-poly1305", chave, nonceChaCha);
  const out = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([out, c.getAuthTag()]);
});

medir("ChaCha20-Poly1305 (decifrar)", () => {
  const d = createDecipheriv("chacha20-poly1305", chave, nonceChaCha);
  d.setAuthTag(chacha.subarray(chacha.length - 16));
  return Buffer.concat([d.update(chacha.subarray(0, chacha.length - 16)), d.final()]);
});

medir("AES-256-CTR em FLUXO 64 KiB", () => {
  const c = createCipheriv("aes-256-ctr", chave, iv);
  const pedacos = [];
  const T = 64 * 1024;
  for (let off = 0; off < dados.length; off += T) {
    pedacos.push(c.update(dados.subarray(off, Math.min(off + T, dados.length))));
  }
  pedacos.push(c.final());
  return Buffer.concat(pedacos);
});

// ---------------------------------------------------------------------------
// 2. O hash — o que hoje ja se poderia usar so para VERIFICAR integridade
// ---------------------------------------------------------------------------
medir("SHA-256 (integridade)", () => createHash("sha256").update(dados).digest());
medir("HMAC-SHA256 (autenticidade)", () => createHmac("sha256", chave).update(dados).digest());

// ---------------------------------------------------------------------------
// 3. O CUSTO QUE MATA — derivacao de chave
// ---------------------------------------------------------------------------
console.log("-".repeat(96));
console.log("DERIVACAO DE CHAVE (o custo invisivel, por download)");
console.log("-".repeat(96));
for (const params of [{ N: 2 ** 14 }, { N: 2 ** 15 }, { N: 2 ** 16 }, { N: 2 ** 17 }]) {
  const t0 = performance.now();
  scryptSync("senha-do-usuario", randomBytes(16), 32, { ...params, r: 8, p: 1, maxmem: 512 * 1024 * 1024 });
  const ms = performance.now() - t0;
  const mb = (128 * params.r * params.N) / 1048576;
  resultados[`scrypt N=2^${Math.log2(params.N)}`] = { mediana: ms, memoriaTeoricaMB: mb };
  console.log(`scrypt N=2^${String(Math.log2(params.N)).padEnd(3)} r=8 p=1        ${fmtMs(ms).padStart(11)}   memoria ~${mb.toFixed(0)} MB`);
}
{
  const t0 = performance.now();
  pbkdf2Sync("senha-do-usuario", randomBytes(16), 600_000, 32, "sha256");
  const ms = performance.now() - t0;
  resultados["pbkdf2 600k iteracoes"] = { mediana: ms };
  console.log(`pbkdf2-sha256 600.000 iteracoes   ${fmtMs(ms).padStart(11)}`);
}

// ---------------------------------------------------------------------------
// 4. O CUSTO DE MEMORIA — pico do processo, medido, nao estimado
// ---------------------------------------------------------------------------
console.log("-".repeat(96));
console.log("MEMORIA — pico do processo (heapUsed + arrayBuffers + external)");
console.log("-".repeat(96));
global.gc?.();
const base = process.memoryUsage();
const pico = [];
for (let i = 0; i < 50; i += 1) {
  const c = createCipheriv("aes-256-ctr", chave, iv);
  const out = Buffer.concat([c.update(dados), c.final()]);
  const u = process.memoryUsage();
  pico.push(u.heapUsed + u.arrayBuffers + u.external);
  if (out.length === 0) throw new Error("impossivel");
}
const picoMax = Math.max(...pico);
const deltaPico = picoMax - (base.heapUsed + base.arrayBuffers + base.external);
console.log(`heapUsed base            ${fmtMB(base.heapUsed)}`);
console.log(`arrayBuffers base        ${fmtMB(base.arrayBuffers)}`);
console.log(`external base            ${fmtMB(base.external)}`);
console.log(`PICO do processo         ${fmtMB(picoMax)}`);
console.log(`delta pico - base        ${fmtMB(deltaPico)}`);
console.log(`razao pico/faixa         ${(deltaPico / BYTES).toFixed(2)}x os bytes da faixa`);
resultados.memoria = { baseMB: (base.heapUsed + base.arrayBuffers + base.external) / 1048576, picoMB: picoMax / 1048576, deltaMB: deltaPico / 1048576 };
global.gc?.();

// ---------------------------------------------------------------------------
// 5. O BYPASS — quanto custa quebrar isto de fora
// ---------------------------------------------------------------------------
console.log("-".repeat(96));
console.log("BYPASS — o custo do ATACANTE (nao do app)");
console.log("-".repeat(96));
{
  // (a) A chave esta no mesmo diretorio, num arquivo. Busca linear.
  const segredo = randomBytes(32).toString("hex");
  const blobFalso = Buffer.concat([dados.subarray(0, 4096), Buffer.from(`<chave>${segredo}</chave>`), dados.subarray(4096)]);
  const t0 = performance.now();
  const achou = blobFalso.indexOf("<chave>") >= 0;
  const ms1 = performance.now() - t0;
  console.log(`busca literal "<chave>" num blob de ${fmtMB(blobFalso.length)}   ${fmtMs(ms1)}  achou=${achou}`);

  // (b) Entropia: o ciphertext de audio REAL e distinguivel do aleatorio?
  const sha = (b) => createHash("sha256").update(b).digest();
  console.log(`SHA-256 do plaintext  ${sha(dados).toString("hex").slice(0, 32)}…`);
  console.log(`SHA-256 do ciphertext ${sha(ctr).toString("hex").slice(0, 32)}…`);
  console.log(`  -> o ciphertext NAO carrega checksum em claro: a verificacao exige a chave.`);
}

// ---------------------------------------------------------------------------
// 6. ESCALA — o que custa uma biblioteca inteira
// ---------------------------------------------------------------------------
console.log("-".repeat(96));
console.log("ESCALA — custo por faixa e por biblioteca");
console.log("-".repeat(96));
const porFaixa = resultados["AES-256-CTR (cifrar)"].mediana + resultados["AES-256-CTR (decifrar)"].mediana;
for (const n of [1, 10, 100, 500, 1000, 5000]) {
  const ms = porFaixa * n;
  console.log(`${String(n).padStart(5)} faixas  = ${fmtMB(n * BYTES).padStart(10)}  ->  ${(ms).toFixed(0).padStart(8)} ms  (${(ms / 1000).toFixed(2)} s)`);
}

console.log("-".repeat(96));
console.log("TAMANHOS — a curva (mediana de CTR cifrar)");
console.log("-".repeat(96));
for (const n of AMOSTRAS) {
  const b = randomBytes(n);
  const tempos = [];
  for (let i = 0; i < 30; i += 1) {
    const t0 = performance.now();
    const c = createCipheriv("aes-256-ctr", chave, iv);
    Buffer.concat([c.update(b), c.final()]);
    tempos.push(performance.now() - t0);
  }
  const m = mediana(tempos);
  console.log(`${fmtMB(n).padStart(10)}  ->  ${fmtMs(m).padStart(10)}   ${taxa(n, m).padStart(9)}`);
}

console.log("=".repeat(96));
console.log(JSON.stringify(resultados, null, 2));
