// language: JavaScript — sonda do navegador: arrastar reordena a fila DE VERDADE
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE
// ===========================================================================
// `test/fila-reordenavel.test.js` tem 25 testes e todos passam. Mas eles
// testam a MATEMATICA, nao o arrastar.
//
// Entre a matematica e o usuario existem coisas que teste unitario nao
// alcanca: o evento `dragstart` dispara? o `dragover` recebe `preventDefault`?
// o `drop` chega no alvo certo? a fila re-renderiza na ordem nova? o
// `localStorage` foi regravado?
//
// Esta sonda responde isso com um navegador real.
//
// Roda com: node sondas/fila-arrastar-browser.mjs
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const AQUI = dirname(fileURLToPath(import.meta.url));
const APP = join(AQUI, '..');

const CHROMES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
];

const navegador = CHROMES.find((p) => existsSync(p));
if (!navegador) {
  console.log('[XX] nenhum Chrome/Edge encontrado. Sonda nao executada.');
  console.log('     Isto NAO e falha do app — e ausencia de navegador na maquina.');
  process.exitCode = 1;
} else {
  console.log('[*] navegador: ' + navegador);
  console.log();
  const { executar } = await import('./fila-arrastar-cdp.mjs');
  await executar(navegador, APP);
}
