// language: JavaScript
//
// A LETRA — as tres tentativas, e por que cada uma existe
// ---------------------------------------------------------------------------
// MEDIDO contra o LRCLIB de verdade, em 20/10/2026. A taxa numa amostra de 12
// faixas da playlist real do operador:
//
//     o codigo de antes ......................  6/12 = 50%
//     + 2a tentativa (sem a `duration`) ......  9/12 = 75%
//     + 3a tentativa (titulo sem "ao vivo") .. 10/12 = 83%
//
// **Dois defeitos diferentes, e os dois faziam o app dizer "nao tem letra" para
// uma letra que existia.**

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');
const semComentarios = fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

/**
 * O `tituloSemAoVivo` do servidor, carregado DE VERDADE.
 *
 * **Nao e um duble.** *Um duble aqui testaria a minha ideia da funcao, e nao a
 * funcao — e a funcao tem regex, que e onde o erro mora.*
 */
function carregarTituloSemAoVivo() {
  const i = fonte.indexOf('function tituloSemAoVivo');
  assert.ok(i > 0, 'nao achei o `tituloSemAoVivo` no server.mjs');
  const fim = fonte.indexOf('\n}', i);
  const corpo = fonte.slice(i, fim + 2);
  return new Function(`${corpo}\nreturn tituloSemAoVivo;`)();
}
const tituloSemAoVivo = carregarTituloSemAoVivo();

test('o titulo SEM a marca de ao vivo - os tres padroes MEDIDOS', () => {
  // Os casos que a medicao encontrou, um por um.
  assert.equal(tituloSemAoVivo('Master Of Puppets - Live In Rio de Janeiro'), 'Master Of Puppets');
  assert.equal(tituloSemAoVivo('Hotel California - Live; 1999 Remaster'), 'Hotel California');
  assert.equal(tituloSemAoVivo('Smells Like Teen Spirit (Live at Reading)'), 'Smells Like Teen Spirit');
  // E o que o catalogo em portugues usa.
  assert.equal(tituloSemAoVivo('Evidencias - Ao Vivo'), 'Evidencias');
  assert.equal(tituloSemAoVivo('Tempo Perdido [Live]'), 'Tempo Perdido');
});

test('E NAO limpa o que o acervo cataloga - estes funcionam como estao', () => {
  // =======================================================================
  // ESTA E A GUARDA QUE PROTEGE O QUE JA FUNCIONA
  // =======================================================================
  // MEDIDO: `'Paranoid - 2012 - Remaster'` e `'Kiss Kiss (feat. T-Pain)'`
  // respondem **200 com letra** como estao.
  //
  // *Tirar o sufixo deles seria "consertar" o que nao esta quebrado — e o
  // `feat.` faz parte do titulo oficial.*
  assert.equal(tituloSemAoVivo('Paranoid - 2012 - Remaster'), null);
  assert.equal(tituloSemAoVivo('Kiss Kiss (feat. T-Pain)'), null);
  assert.equal(tituloSemAoVivo('Bohemian Rhapsody - Remastered 2011'), null);
  assert.equal(tituloSemAoVivo('Blinding Lights'), null);
});

test('o `null` e o sinal de NAO REPETIR a busca', () => {
  // **Sem mudanca nao ha segunda tentativa.** *Pedir o mesmo de novo e so
  // latencia* — e o `null` e como o codigo sabe disso.
  assert.equal(tituloSemAoVivo(''), null);
  assert.equal(tituloSemAoVivo(null), null);
  assert.equal(tituloSemAoVivo(undefined), null);
  assert.equal(tituloSemAoVivo('   '), null);
  // Uma faixa que JA e so "Live" nao vira string vazia.
  assert.equal(tituloSemAoVivo('Live'), null);
});

test('a 2a tentativa larga a `duration` - e a 1a a mantem', () => {
  // MEDIDO: `'Kiss Kiss'` com `duration=227` da `503`, e SEM da `200`.
  //
  // *A `duration` fica na PRIMEIRA tentativa: ela e o unico jeito de
  // distinguir duas gravacoes com o mesmo nome.*
  assert.match(semComentarios, /if \(comDuracao && duration\) upstream\.searchParams\.set\("duration"/,
    'a duracao deixou de ser condicional — a 1a tentativa perdeu a precisao');
  assert.match(semComentarios, /if \(!apiResponse\.ok && duration\) \{[\s\S]{0,120}buscar\(false\)/,
    'a 2a tentativa (sem a duracao) sumiu');
});

test('a 3a tentativa entra SÓ quando o `tituloSemAoVivo` devolve algo', () => {
  // =======================================================================
  // A GUARDA CONTRA A REQUISICAO DESNECESSARIA
  // =======================================================================
  // **Ela nao pode rodar em toda faixa:** *a maioria das letras e achada na
  // primeira ou na segunda tentativa, e uma terceira requisicao sempre seria
  // latencia pura.*
  assert.match(semComentarios, /const limpo = tituloSemAoVivo\(trackName\);\s*\n\s*if \(limpo\) \{/,
    'a 3a tentativa nao esta protegida pelo `if (limpo)`');
});

test('e as tres tentativas sao SEQUENCIAIS - nao paralelas', () => {
  // **Paralelizar triplicaria o trafego para o LRCLIB em toda faixa.**
  // *A segunda so faz sentido se a primeira falhou; a terceira, se a segunda
  // tambem falhou.*
  const i1 = semComentarios.indexOf('let apiResponse = await buscar(true)');
  const i2 = semComentarios.indexOf('apiResponse = await buscar(false)');
  const i3 = semComentarios.indexOf('apiResponse = await buscarSem(');
  assert.ok(i1 > 0 && i2 > i1, 'a 1a e a 2a tentativa sairam de ordem');
  assert.ok(i3 > i2, 'a 3a tentativa nao vem depois da 2a');
  // E as tres atras de um `if` que so passa quando a anterior falhou.
  assert.match(semComentarios, /if \(!apiResponse\.ok\) \{[\s\S]{0,200}tituloSemAoVivo/,
    'a 3a tentativa nao esta atras do `if (!apiResponse.ok)`');
});

test('o `404` do LRCLIB deixou de ser "esta faixa nao tem letra"', () => {
  // =======================================================================
  // O DEFEITO QUE CUSTOU METADE DAS LETRAS
  // =======================================================================
  // *O `404` do `get` significa "nao com estes parametros" — e o app o tratava
  // como resposta final.*
  //
  // **Agora ele so chega ao usuario depois das tres tentativas.**
  const pos404 = semComentarios.indexOf('if (apiResponse.status === 404) return sendJson(response, 404');
  assert.ok(pos404 > 0, 'o tratamento do 404 sumiu');
  const posTer = semComentarios.indexOf('tituloSemAoVivo(trackName)');
  assert.ok(posTer > 0 && posTer < pos404,
    'o `404` esta sendo devolvido ANTES da ultima tentativa — o defeito voltou');
});

test('a funcao NAO usa `eval` nem regex construida por string', () => {
  // O `tituloSemAoVivo` recebe texto de FORA (o nome da faixa vem do catalogo e
  // do usuario). *Uma regex construida com esse texto seria uma injeção.*
  const i = fonte.indexOf('function tituloSemAoVivo');
  const corpo = fonte.slice(i, fonte.indexOf('\n}', i));
  const semDoc = corpo.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');
  assert.ok(!semDoc.includes('new RegExp'), 'a funcao constroi regex a partir do texto de entrada');
  assert.ok(!semDoc.includes('eval('), 'a funcao usa `eval`');
  // As regex sao literais - e por isso nao ha o que injetar.
  // **A asserção e sobre a FORMA, e nao sobre o texto exato:** *o que importa e
  // que os padroes sejam literais, e nao strings passadas a `new RegExp`.*
  assert.match(semDoc, /live/i, 'o padrao do "ao vivo" sumiu');
  assert.match(semDoc, /ao vivo/i, 'o padrao em portugues sumiu');
  assert.match(semDoc, /\/[^/\n]*live[^/\n]*\/[a-z]*/i, 'os padroes deixaram de ser literais');
});
