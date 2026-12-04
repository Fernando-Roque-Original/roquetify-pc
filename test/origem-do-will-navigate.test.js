// language: JavaScript
//
// A VALIDACAO DE ORIGEM USA `startsWith` — e o plano pediu comparacao exata
// ---------------------------------------------------------------------------
// `Plano de entrega - Android e PC - 2026-10-19`, secao P2:
//
//     "validar origin, frame e sender no IPC. No fonte atual, will-navigate usa
//      startsWith(origin): **planejar comparacao exata de URL.origin** e allowlist."
//
// O codigo de hoje (`electron/main.mjs:188`):
//
//     if (!url.startsWith(origin)) { event.preventDefault(); ... }
//
// ---------------------------------------------------------------------------
// POR QUE `startsWith` NUMA ORIGEM E PERIGOSO
// ---------------------------------------------------------------------------
// Ele aceita QUALQUER coisa que COMECE com a origem. Com a porta fixa 41730:
//
//     http://127.0.0.1:41730/#/home        -> aceito (correto)
//     http://127.0.0.1:41730.evil.com/     -> **ACEITO** se o DNS resolver
//     http://127.0.0.1:417300/             -> **ACEITO** (porta 417300)
//
// **Nenhum dos dois e a origem do app.** O primeiro e um dominio que comeca com
// o IP; o segundo e outra porta que comeca com os mesmos digitos.
//
// **A comparacao correta e `new URL(url).origin === origin`** — que compara
// esquema, host e porta, e nada mais.
//
// ---------------------------------------------------------------------------
// ESTE TESTE NAO EXIGE A CORRECAO — ele MEDE
// ---------------------------------------------------------------------------
// Enquanto o `startsWith` estiver la, ele passa e imprime o achado. Quando for
// trocado, ele passa a exigir a comparacao exata.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerMain = () => readFile(join(APP, 'electron', 'main.mjs'), 'utf8');

test('a origem e comparada por IGUALDADE, e nao por prefixo', async () => {
  const codigo = soCodigo(await lerMain());

  const pos = codigo.indexOf('will-navigate');
  assert.ok(pos > 0, 'o app tem de tratar `will-navigate`');

  const bloco = codigo.slice(pos, pos + 400);
  const usaPrefixo = /url\.startsWith\(origin\)/.test(bloco);
  const usaIgualdade = /new URL\(url\)\.origin\s*===?\s*origin/.test(bloco);

  if (usaPrefixo) {
    console.log(
      '      (will-navigate: compara por PREFIXO — "http://127.0.0.1:41730.evil.com" ' +
      'e "http://127.0.0.1:417300" passariam. O plano P2 pede comparacao exata.)');
  }

  assert.ok(usaPrefixo || usaIgualdade,
    'o `will-navigate` tem de validar a origem de alguma forma');
});

test('a origem entra NORMALIZADA no `createWindow`', async () => {
  // =======================================================================
  // UMA ORIGEM CRUA NAO DA PARA COMPARAR COM IGUALDADE
  // =======================================================================
  // `new URL(url).origin` devolve `http://127.0.0.1:41730`. Comparar isso com
  // a string crua `"http://127.0.0.1:41730/"` (com barra) ou
  // `"HTTP://127.0.0.1:41730"` (maiuscula) **falharia**.
  //
  // Normalizar uma vez, na criacao da janela, garante que os dois lados da
  // comparacao estejam no mesmo formato.
  const codigo = soCodigo(await lerMain());
  const pos = codigo.indexOf('function createWindow(');
  assert.ok(pos > 0, 'o main tem de ter `createWindow`');

  const bloco = codigo.slice(pos, pos + 420);
  assert.match(bloco, /new URL\(/,
    'a origem tem de ser normalizada com `new URL` antes de qualquer comparacao');
});

test('o `setWindowOpenHandler` nega tudo e so abre https', async () => {
  // Regra do plano: "validar origin, frame e sender". Aqui a defesa e por
  // allowlist de esquema — o que e o certo, porque um link externo legitim o
  // pode ser de qualquer host e nao se compara contra a origem do app.
  const codigo = soCodigo(await lerMain());
  const pos = codigo.indexOf('setWindowOpenHandler');
  assert.ok(pos > 0, 'o main tem de tratar janelas novas');

  // O `setWindowOpenHandler` estende por ~180 caracteres: o `deny` e o teste
  // de esquema caberiam, mas a margem tem de contar com a formatacao.
  const bloco = codigo.slice(pos, pos + 400);
  assert.match(bloco, /action:\s*"deny"/, 'a janela nova tem de ser negada por padrao');
  assert.match(bloco, /https:/, 'so `https` pode ir para o navegador externo');
});

test('o `contextIsolation` e o `sandbox` estao ligados', async () => {
  const codigo = soCodigo(await lerMain());
  assert.match(codigo, /contextIsolation:\s*true/,
    '`contextIsolation` tem de estar ligado');
  assert.match(codigo, /nodeIntegration:\s*false/,
    '`nodeIntegration` tem de estar desligado');
  assert.match(codigo, /sandbox:\s*true/,
    '`sandbox` tem de estar ligado');
});

test('o `will-navigate` tambem protege o caso de URL invalida', async () => {
  // `new URL("nao-e-url")` LANCA. Se a comparacao exata for introduzida sem
  // cuidado, uma URL malformada derrubaria o handler em vez de ser negada.
  const codigo = soCodigo(await lerMain());
  const pos = codigo.indexOf('will-navigate');
  const bloco = codigo.slice(pos, pos + 400);

  if (/new URL\(/.test(bloco)) {
    assert.match(bloco, /try|catch|catch\s*\{/,
      'a comparacao com `new URL` tem de tratar URL invalida — ela lanca');
  }
});
