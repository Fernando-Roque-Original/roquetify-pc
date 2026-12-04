/**
 * O APOSTROFO DENTRO DE UMA STRING — *e o defeito que ele faz.*
 *
 * ===========================================================================
 * O DEFEITO, MEDIDO: OITO VEZES NO MESMO DIA
 * ===========================================================================
 * *Este projecto escreve portugues com apostrofos onde o portugues normal
 * escreveria acentos* — *`e'`, `so'`, `la'`, `ca'`, `nao ha'`.* *E' uma
 * convencao antiga do ficheiro, e ela esta' em toda a parte.*
 *
 * ***O problema e' quando um desses apostrofos cai DENTRO de uma string
 * delimitada por apostrofos.***
 *
 * ---------------------------------------------------------------------------
 * COMO ELE SE APRESENTA
 * ---------------------------------------------------------------------------
 * *O ficheiro **nao carrega**, e a mensagem nao aponta para a causa:*
 *
 *     test('***o `setInterval` so' entra quando nao ha `rAF` nenhum***', () => {
 *                               ^
 *     SyntaxError: missing ) after argument list
 *
 * ***O `so'` fechou a string.*** *A partir dai' o parser le' o resto da linha
 * como codigo — *e acusa o `(` do `test(`, que esta' correcto.*
 *
 * > ### ***"O parser acusa sempre a linha onde a string JA' FECHOU.***
 * > ### *A linha que ele aponta nao e' a linha que tem o defeito — e' a que
 * > ### veio depois."***
 *
 * ---------------------------------------------------------------------------
 * E' POR ISSO QUE ISTO PRECISA DE UM TESTE, E NAO DE ATENCAO
 * ---------------------------------------------------------------------------
 * *Um defeito que (a) rebenta o ficheiro inteiro e (b) aponta para o sitio
 * errado **nao se apanha a olhar**.* *Apanha-se a correr — *e oito vezes num
 * dia e' oito vezes a perder o ciclo.*
 *
 * ***A cura e' mecanica, e nao e' «escrever melhor»:*** *partir a string em
 * duas e concatenar.*
 *
 *     test('o `setInterval` so' entra …', …)      <- parte o ficheiro
 *     test('o `setInterval` so' + ' entra …', …)  <- e' o que funciona
 *
 * *A forma feia e' a forma certa.* *E o `L392` deste mesmo projeto ja' a usava
 * — *o defeito nao era desconhecido, era so' nao verificado.*
 * ===========================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = join(dirname(fileURLToPath(import.meta.url)), '..');
const TESTES = join(APP, 'test');

/**
 * **Acha os apostrofos que fecham uma string cedo demais.**
 *
 * *A regra e' do parser, e nao um `regex` de estilo.*
 *
 * ---------------------------------------------------------------------------
 * ***E A PRIMEIRA VERSAO DESTE DETETOR NAO VIA O PIOR CASO***
 * ---------------------------------------------------------------------------
 * *Ela contava apostrofos e acusava as linhas com numero IMPAR.* *Apanhava o
 * caso de um apostrofo — *e deixava passar o de dois:*
 *
 *     test('***o quadro seguinte so' e' pedido DEPOIS***', () => {
 *                                  ^^
 *     *dois apostrofos .. paridade PAR .. «linha correcta»*
 *
 * ***E era uma linha PARTIDA.*** *O `so'` fecha a string; o resto da linha
 * (`entra quando nao ha ...`) e' lido como codigo.*
 *
 * > ### ***"Contar apostrofos e' medir a coisa errada.*** *O que decide se a
 * > ### linha esta' partida nao e' QUANTOS apostrofos tem — e' se o que vem
 * > ### DEPOIS do primeiro fecho ainda e' codigo."***
 *
 * ---------------------------------------------------------------------------
 * O CRITERIO CERTO, e ele e' o do parser
 * ---------------------------------------------------------------------------
 * *Depois de a string fechar, o que pode vir?* *So' um punhado de coisas:*
 *
 *     ,   .. o separador dos argumentos
 *     )   .. o fim da chamada
 *     ;   .. o fim da instrucao
 *     +   .. a concatenacao — *a CURA, e por isso ela passa*
 *
 * ***Qualquer outra coisa e' texto — e texto depois de uma string fechada e'
 * exactamente o que o parser recusa.***
 */
function apostrofosQueFechamCedo(fonte) {
  const suspeitas = [];
  const linhas = fonte.split('\n');
  linhas.forEach((linha, i) => {
    const semComentario = linha.replace(/\/\/.*$/, '');
    const crua = semComentario.trim();
    // *Comentario puro, ou linha sem apostrofo nenhum: nada a ver.*
    if (!crua || !crua.includes("'")) return;
    // ***E a assinatura do defeito: uma CHAMADA DE TESTE/SUITE com apostrofo
    // dentro do titulo.*** *E' o caso que se repete; os outros sao raros e
    // *o `node --test` apanha-os na mesma.*
    if (!/^\s*(test|describe|it)\s*\(/.test(semComentario)) return;

    // *Tira os template literals e as aspas duplas — *as duas formas seguras.*
    const alvo = semComentario.replace(/`[^`]*`/g, '``').replace(/"[^"]*"/g, '""');
    const abre = alvo.indexOf("'");
    if (abre < 0) return;
    // **O primeiro fecho da string.**
    const fecha = alvo.indexOf("'", abre + 1);
    if (fecha < 0) return;
    // ***E o que vem DEPOIS dele — *e' isto que decide.***
    const resto = alvo.slice(fecha + 1).trim();
    // *Vazio, ou uma continuacao legitima: a linha esta' boa.*
    if (resto === '' || /^[,;)]/.test(resto) || /^\+\s*['"]/.test(resto)) return;
    suspeitas.push({ linha: i + 1, texto: linha.trim(), apos: resto.slice(0, 40) });
  });
  return suspeitas;
}

test('***nenhum titulo de teste parte o ficheiro com um apostrofo***', () => {
  const ficheiros = readdirSync(TESTES).filter((f) => f.endsWith('.test.js'));
  assert.ok(ficheiros.length > 20, `so' ${ficheiros.length} ficheiros de teste — leitura errada`);

  const suspeitas = [];
  for (const f of ficheiros) {
    const fonte = readFileSync(join(TESTES, f), 'utf8');
    for (const s of apostrofosQueFechamCedo(fonte)) {
      suspeitas.push(`${f}:${s.linha}\n      ${s.texto}`);
    }
  }

  assert.deepEqual(suspeitas, [],
    'estes titulos tem um apostrofo que FECHA a string — *o ficheiro nao '
    + 'carrega, e o `SyntaxError` aponta para a linha seguinte*\n\n      '
    + suspeitas.join('\n      ')
    + '\n\n  A cura e\': partir a string em duas — `\'so\' + \' entra\'`.');
});

test('***e o detetor reconhece o defeito que ja me apanhou oito vezes***', () => {
  // ***Um detetor que nunca fica vermelho nao e' um detetor.*** *Estas quatro
  // linhas sao as VERDADEIRAS, tiradas do que eu escrevi hoje.*
  const partidas = [
    "test('***o `setInterval` so' entra quando nao ha `rAF` nenhum***', () => {",
    "test('***o quadro seguinte so' e' pedido DEPOIS***', () => {",
    "test('***sem `matchMedia`, ele desenha*** — *e o `undefined` e' permissao*', () => {",
  ];
  for (const l of partidas) {
    assert.equal(apostrofosQueFechamCedo(l).length, 1,
      `o detetor NAO reconheceu uma linha partida:\n      ${l}`);
  }

  // *E as tres que estao' CERTAS, e nao podem ser acusadas.*
  const boas = [
    "test('***o `setInterval` so' + ' entra quando nao ha `rAF` nenhum***', () => {",
    "test('o laco RODA quando deve, e faz um quadro por tique', () => {",
    // *Aspas duplas: o apostrofo la' dentro e' inofensivo.*
    'test("apostrofo: o caso relatado -- \'Fran\'s Cafe\' casa", () => {',
    // *Um comentario com apostrofos — *e ele esta' em toda a parte.*
    "// e' o `e'` do comentario, que nao fecha nada",
  ];
  for (const l of boas) {
    assert.deepEqual(apostrofosQueFechamCedo(l), [],
      `o detetor acusou uma linha CORRECTA:\n      ${l}`);
  }
});
