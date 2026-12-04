#!/usr/bin/env node
// language: JavaScript
//
// O QUE PESA NO PACOTE — medido, nao estimado
// ===========================================================================
// MEDIDO em 20/10 no `dist-windows-v5.1`:
//
//     app.asar (o Roquetify inteiro)   1,1 MB   <- 2% do total
//     Electron e suas DLLs            54,5 MB   <- 98%
//     .exe portable                   95,8 MB
//
// Rode com:  node sondas/medir-tamanho-do-pacote.mjs [dist-windows-vX]
//
// ===========================================================================
// OS TRES ARQUIVOS QUE **NAO** PODEM SER CORTADOS
// ===========================================================================
//   LICENSES.chromium.html  — atribuicao exigida para redistribuir o Electron.
//                             Cortar seria violar a licenca do que o app usa.
//   icudtl.dat              — dados do ICU. O `app.js` chama
//                             `Intl.DateTimeFormat("pt-BR")` no historico; sem
//                             isso, a data cairia para o padrao do sistema.
//   ffmpeg.dll              — decodificador de audio do Electron.
//
// O QUE **PODE** SER CORTADO, e com risco zero:
//   locales/*.pak           — traduzem os MENUS do Chromium. O Roquetify nao
//                             expoe menu (`autoHideMenuBar: true`, sem `Menu`).
//                             Manter so `pt-BR` e `en-US` corta ~35 MB
//                             descompactado.
//
// O QUE NAO FOI MEDIDO, e por isso nao se recomenda cortar:
//   dxcompiler.dll, vk_swiftshader.dll, d3dcompiler_47.dll
//                             — GPU e fallback em software. O ganho seria
//                             ~34 MB; o risco e o app nao abrir em maquina
//                             sem GPU.

import { readdir, stat } from "node:fs/promises";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pasta = process.argv[2] ?? "dist-windows-v5.1";
const raiz = join(APP, pasta, "win-unpacked");

const NAO_CORTAVEIS = new Map([
  ["LICENSES.chromium.html", "atribuicao exigida para redistribuir o Electron"],
  ["icudtl.dat", "dados do ICU — o app usa Intl.DateTimeFormat('pt-BR')"],
  ["ffmpeg.dll", "decodificador de audio do Electron"],
]);

const CANDIDATOS_NAO_MEDIDOS = new Set([
  "dxcompiler.dll", "vk_swiftshader.dll", "d3dcompiler_47.dll",
]);

async function todosOsArquivos(dir, saida = []) {
  const nomes = await readdir(dir).catch(() => []);
  for (const nome of nomes) {
    const caminho = join(dir, nome);
    const s = await stat(caminho).catch(() => null);
    if (!s) continue;
    if (s.isDirectory()) await todosOsArquivos(caminho, saida);
    else saida.push({ caminho, nome, bytes: s.size });
  }
  return saida;
}

const arquivos = await todosOsArquivos(raiz);
if (!arquivos.length) {
  console.log(`Nada em ${pasta}/win-unpacked — rode o build primeiro.`);
  process.exit(0);
}

const total = arquivos.reduce((s, a) => s + a.bytes, 0);
const asar = arquivos.find((a) => a.nome === "app.asar")?.bytes ?? 0;

console.log("=".repeat(76));
console.log(`O QUE PESA EM ${pasta}`);
console.log("=".repeat(76));
console.log(`  arquivos : ${arquivos.length}`);
console.log(`  total    : ${(total / 1048576).toFixed(1)} MB (descompactado)`);
console.log(`  app.asar : ${(asar / 1048576).toFixed(1)} MB  <- o Roquetify`);
console.log(`  runtime  : ${((total - asar) / 1048576).toFixed(1)} MB  <- o Electron`);
console.log(`  proporcao: ${(asar / total * 100).toFixed(1)}% do pacote e o app`);
console.log();

console.log("--- 12 maiores ---");
const maiores = [...arquivos].sort((a, b) => b.bytes - a.bytes).slice(0, 12);
for (const a of maiores) {
  const rel = a.caminho.replace(raiz + "\\", "").replace(raiz + "/", "");
  const aviso = NAO_CORTAVEIS.has(a.nome) ? "  <<< NAO CORTAR" : "";
  console.log(`  ${(a.bytes / 1048576).toFixed(1).padStart(7)} MB  ${rel}${aviso}`);
}
console.log();

// ---------------------------------------------------------------------------
// O que da para cortar
// ---------------------------------------------------------------------------
const locales = arquivos.filter((a) => a.nome.endsWith(".pak") && /[\\/]locales[\\/]/.test(a.caminho));
const bytesLocales = locales.reduce((s, a) => s + a.bytes, 0);
const manter = new Set(["pt-BR.pak", "en-US.pak"]);
const cortaveis = locales.filter((a) => !manter.has(a.nome));
const bytesCortaveis = cortaveis.reduce((s, a) => s + a.bytes, 0);

console.log("--- LOCALES (o corte seguro) ---");
console.log(`  arquivos de idioma : ${locales.length}`);
console.log(`  total              : ${(bytesLocales / 1048576).toFixed(1)} MB`);
console.log(`  removiveis         : ${cortaveis.length} (${(bytesCortaveis / 1048576).toFixed(1)} MB)`);
console.log(`  ganho estimado no .exe: ~${(bytesCortaveis / 1048576 * 0.25).toFixed(1)} MB (compressao ~4x)`);
console.log();
console.log("  para aplicar, no package.json:");
console.log('    "build": { "electronLanguages": ["pt-BR", "en-US"] }');
console.log();

// ---------------------------------------------------------------------------
// Os que NAO podem
// ---------------------------------------------------------------------------
console.log("--- NAO CORTAR ---");
for (const a of arquivos) {
  const motivo = NAO_CORTAVEIS.get(a.nome);
  if (motivo) console.log(`  ${(a.bytes / 1048576).toFixed(1).padStart(7)} MB  ${a.nome} — ${motivo}`);
}
console.log();

const naoMedidos = arquivos.filter((a) => CANDIDATOS_NAO_MEDIDOS.has(a.nome));
if (naoMedidos.length) {
  const soma = naoMedidos.reduce((s, a) => s + a.bytes, 0);
  console.log("--- NAO MEDIDO (nao cortar sem testar em maquina sem GPU) ---");
  for (const a of naoMedidos) console.log(`  ${(a.bytes / 1048576).toFixed(1).padStart(7)} MB  ${a.nome}`);
  console.log(`  ganho possivel: ${(soma / 1048576).toFixed(1)} MB — risco: o app nao abrir em alguns PCs`);
}
console.log();
