// language: JavaScript
//
// O EXE ABERTO DUAS VEZES — a segunda janela vinha com a biblioteca VAZIA
// ---------------------------------------------------------------------------
// MEDIDO em `electron/main.mjs`, antes da correcao:
//
//     requestSingleInstanceLock ..... AUSENTE
//     subirServidor() ............... cai para `port: 0` em EADDRINUSE
//     o aviso ....................... `console.warn` — invisivel no app empacotado
//
// O que o usuario via, abrindo o EXE duas vezes:
//
//     1a instancia -> porta 41730, origem certa, biblioteca visivel
//     2a instancia -> EADDRINUSE -> porta ALEATORIA -> **biblioteca VAZIA**
//
// **E as duas ficavam rodando**: duas janelas do mesmo app, uma com a
// biblioteca e outra sem. O usuario conclui que perdeu tudo.
//
// ---------------------------------------------------------------------------
// A CAUSA RAIZ NAO E A PORTA
// ---------------------------------------------------------------------------
// A porta fixa e a CONSEQUENCIA. Com `port: 0` cada instancia teria a propria
// origem — o defeito seria o mesmo, so mais espalhado. **A causa e o app
// permitir duas instancias.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o `requestSingleInstanceLock` existe e e checado;
// 2. a segunda instancia NAO sobe servidor nem cria janela;
// 3. a instancia original trata `second-instance` trazendo a janela para frente;
// 4. o servidor fecha no `before-quit` — senao a proxima abertura pega a porta.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerMain = () => readFile(join(APP, 'electron', 'main.mjs'), 'utf8');

test('o app pede o lock de instancia unica', async () => {
  const codigo = soCodigo(await lerMain());
  assert.match(codigo, /app\.requestSingleInstanceLock\(\)/,
    'sem o lock, abrir o EXE duas vezes cria uma segunda janela com outra origem');
});

test('a segunda instancia NAO sobe servidor nem cria janela', async () => {
  // Se ela subisse, o defeito continuaria: duas origens, duas bibliotecas.
  const codigo = soCodigo(await lerMain());
  const pos = codigo.indexOf('requestSingleInstanceLock()');
  const bloco = codigo.slice(pos, pos + 900);

  assert.match(bloco, /if \(!temALock\)/,
    'o resultado do lock tem de ser testado');
  assert.match(bloco, /app\.quit\(\)/,
    'a segunda instancia tem de SAIR');
});

test('a instancia original traz a janela para a frente', async () => {
  // "Abrir de novo" passa a significar "me mostre o que ja esta aberto" —
  // que e o que o usuario queria ao clicar no icone outra vez.
  const codigo = soCodigo(await lerMain());
  assert.match(codigo, /app\.on\("second-instance"/,
    'falta o tratamento de `second-instance` — sem ele o segundo clique nao faz nada visivel');

  const pos = codigo.indexOf('app.on("second-instance"');
  const bloco = codigo.slice(pos, pos + 600);
  assert.match(bloco, /restore\(\)|focus\(\)/,
    'o tratamento tem de trazer a janela para a frente');
});

test('o servidor fecha ao sair — senao a proxima abertura pega a porta', async () => {
  const codigo = soCodigo(await lerMain());
  assert.match(codigo, /app\.on\("before-quit"/,
    'o app tem de fechar o servidor na saida');
  const pos = codigo.indexOf('before-quit');
  const bloco = codigo.slice(pos, pos + 200);
  assert.match(bloco, /appServer\?\.close\(\)/,
    'o servidor tem de ser fechado — a porta fixa so fica livre assim');
});

test('a porta fixa e o fallback continuam — a causa raiz mudou, nao o sintoma', async () => {
  // O fallback para `port: 0` NAO foi removido: ele ainda cobre o caso de
  // outro processo (nao do Roquetify) estar em 41730. O que mudou e que duas
  // instancias do PROPRIO app nao acontecem mais.
  const codigo = soCodigo(await lerMain());
  assert.match(codigo, /const PORTA_FIXA = 41730/,
    'a porta fixa tem de continuar — e o que mantem a origem estavel');
  assert.match(codigo, /EADDRINUSE/,
    'o fallback tem de continuar para o caso de outro processo na porta');
});
