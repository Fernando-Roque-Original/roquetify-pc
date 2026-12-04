// language: JavaScript
//
// A PORTA DO ELECTRON PRECISA SER ESTAVEL
// ---------------------------------------------------------------------------
// O cofre registrou como P0: *"origem Electron estavel + migracao ANTES do EXE.
// `electron/main.mjs` usa `port: 0`"*.
//
// POR QUE ISSO APAGA A BIBLIOTECA DO USUARIO
// ------------------------------------------
// `localStorage`, `IndexedDB` e `CacheStorage` sao indexados por ORIGEM —
// `http://127.0.0.1:PORTA`. Com `port: 0` o sistema escolhe uma porta livre, e
// ela MUDA A CADA EXECUCAO.
//
// O usuario abre o app e a biblioteca "sumiu". Nao sumiu: esta guardada sob
// outra origem. E o dado continua ocupando espaco, inalcancavel.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. nao existe mais `port: 0` como PRIMEIRA escolha;
// 2. existe uma porta fixa, e ela e um numero valido;
// 3. `EADDRINUSE` cai para porta livre em vez de derrubar o app;
// 4. o caso de fallback AVISA — origem nova e silenciosa seria pior;
// 5. o app continua abrindo nos dois casos.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../electron/main.mjs', import.meta.url), 'utf8');

test('existe uma porta fixa declarada', () => {
  const m = fonte.match(/const\s+PORTA_FIXA\s*=\s*(\d+)/);
  assert.ok(m, 'electron/main.mjs tem de declarar PORTA_FIXA');
  const porta = Number(m[1]);
  assert.ok(porta > 1024 && porta < 65536,
    `a porta fixa tem de ser valida e nao-privilegiada, achou ${porta}`);
});

test('a porta fixa e tentada PRIMEIRO', () => {
  // MEDIR AS CHAMADAS, NAO O TEXTO.
  //
  // A primeira versao deste teste procurava a string `port: 0` no arquivo — e
  // encontrava o COMENTARIO que explica a correcao, antes do codigo. O teste
  // reprovava por causa da propria documentacao.
  //
  // E o mesmo defeito que ja apareceu duas vezes nesta sessao: uma verificacao
  // que procura texto acha o texto que DESCREVE o codigo. Aqui se mede a
  // ORDEM DAS CHAMADAS, que e o que importa.
  const chamadas = [...fonte.matchAll(/startRoquetifyServer\(\{\s*port:\s*([^}]+?)\s*\}\)/g)];
  assert.ok(chamadas.length >= 2,
    `tem de haver duas chamadas a startRoquetifyServer, achou ${chamadas.length}`);

  const primeira = chamadas[0][1].trim();
  const segunda = chamadas[1][1].trim();
  assert.equal(primeira, 'PORTA_FIXA',
    `a PRIMEIRA chamada tem de usar a porta fixa, usou "${primeira}"`);
  assert.notEqual(segunda, 'PORTA_FIXA',
    'a segunda chamada tem de ser o fallback com porta livre');
});

test('a chamada com a porta fixa vem antes da chamada com porta livre', () => {
  const chamadas = [...fonte.matchAll(/startRoquetifyServer\(\{\s*port:\s*([^}]+)\}/g)]
    .map((m) => m[1].trim());
  assert.ok(chamadas.length >= 2,
    `tem de haver duas chamadas a startRoquetifyServer, achou ${chamadas.length}`);
  assert.equal(chamadas[0], 'PORTA_FIXA',
    `a primeira chamada tem de usar a porta fixa, usou ${chamadas[0]}`);
  assert.equal(chamadas[1], '0',
    `a segunda (fallback) tem de usar porta livre, usou ${chamadas[1]}`);
});

test('EADDRINUSE cai para a porta livre em vez de derrubar o app', () => {
  assert.match(fonte, /EADDRINUSE/,
    'o erro de porta ocupada tem de ser tratado pelo nome');
  assert.match(fonte, /catch\s*\(/,
    'tem de haver um catch em volta da tentativa');
});

test('o fallback AVISA que a origem mudou', () => {
  // Cair para uma origem nova em silencio e o que faz o usuario concluir que o
  // app perdeu os dados dele. O aviso e parte da correcao, nao enfeite.
  const pos = fonte.indexOf('EADDRINUSE');
  const bloco = fonte.slice(Math.max(0, pos - 400), pos + 900);
  assert.match(bloco, /console\.warn\(/,
    'o fallback tem de avisar no log');
  assert.match(bloco, /origem|biblioteca/i,
    'o aviso tem de explicar a consequencia — origem diferente, biblioteca ausente');
});

test('o app abre nos dois casos', () => {
  // Um app que nao abre e pior que um que abre numa origem nova; mas os dois
  // casos tem de retornar algo com `origin`, senao a janela nao carrega.
  const retornos = [...fonte.matchAll(/return\s*\{\s*\.\.\.started/g)];
  assert.ok(retornos.length >= 2,
    `as duas ramificacoes tem de devolver o resultado do servidor, achou ${retornos.length}`);
  assert.match(fonte, /createWindow\(started\.origin\)/,
    'a janela continua sendo criada com a origin devolvida');
});

test('o `port: 0` nao e mais a unica escolha', () => {
  // A guarda contra reverter: se alguem voltar ao `port: 0` solto, este teste cai.
  const chamadas = [...fonte.matchAll(/startRoquetifyServer\(\)/g)];
  assert.equal(chamadas.length, 0,
    'nao pode haver chamada sem porta — ela usaria o padrao e voltaria a variar');
});
