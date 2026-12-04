// language: JavaScript
//
// UMA DATA INVALIDA NO HISTORICO DERRUBA A TELA INTEIRA
// ---------------------------------------------------------------------------
// Achado em 20/10, medindo as stats no navegador real:
//
//     RangeError: Invalid time value
//     at app.js:2102 in renderHistory
//
// A linha 2101 faz:
//
//     played.textContent = new Intl.DateTimeFormat("pt-BR", {...})
//                                .format(entry.playedAt)
//
// `Intl.format` com uma data invalida **lança**. E o `new Date(...).toISOString()`
// da linha 2100 lança antes, pelo mesmo motivo.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO E UM DEFEITO, E NAO UM CASO DE TESTE FORCADO
// ---------------------------------------------------------------------------
// Uma entrada com `playedAt` invalido chega por caminhos REAIS:
//
//   - historico restaurado de uma versao anterior, com outro formato de campo
//   - backup restaurado de outro dispositivo
//   - gravacao interrompida (o `beforeunload` grava o que tem)
//
// E o efeito NAO e "a linha fica feia": `renderHistory` lança no meio do
// `.map()`, entao a tela de Historico **nao renderiza nada** — nem as outras
// entradas, nem os botoes.
//
// Uma entrada ruim apaga a tela inteira. E o mesmo padrao de "um dado ruim
// derruba o todo" que o `sanearPlaylists` ja resolve para as playlists.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

/** O corpo do `renderHistory`, do `function` ate a proxima funcao de topo. */
function corpoDoRenderHistory() {
  const inicio = fonte.indexOf('function renderHistory() {');
  assert.ok(inicio > 0, 'renderHistory tem de existir');
  const resto = fonte.slice(inicio);
  const fim = resto.indexOf('\nfunction ', 10);
  return fim > 0 ? resto.slice(0, fim) : resto;
}

test('o historico tem uma guarda de data ANTES de formatar', () => {
  const corpo = corpoDoRenderHistory();

  // A guarda tem de existir, e tem de checar a VALIDADE — nao so a presenca.
  assert.match(corpo, /dataValida|Number\.isFinite|isNaN/,
    'renderHistory tem de validar a data antes de usar Intl');

  // O `.format(` nao pode receber o valor cru. O `Intl.format` pode estar
  // quebrado em duas linhas, entao a checagem e sobre a CHAMADA, nao sobre
  // a linha — procurar por linha foi o que fez a primeira versao deste teste
  // reprovar um codigo correto.
  assert.ok(!/\.format\(\s*entry\.playedAt\s*\)/.test(corpo),
    'o format nao pode receber `entry.playedAt` cru — ele lança com data invalida');
  assert.match(corpo, /\.format\(\s*dataValida\s*\)/,
    'o format tem de receber a data JA VALIDADA');
});

test('nao ha `new Date(...).toISOString()` sem guarda no historico', () => {
  const corpo = corpoDoRenderHistory();
  // Mesmo criterio: a chamada, nao a linha.
  assert.ok(!/new Date\(entry\.playedAt\)\.toISOString\(\)/.test(corpo),
    'toISOString em data crua lança RangeError');
  assert.match(corpo, /dataValida\.toISOString\(\)/,
    'o toISOString tem de vir da data validada');
});

test('uma entrada sem data nao impede as OUTRAS de renderizar', () => {
  // O ponto do defeito: o `.map()` lança no meio e nada e renderizado.
  // A guarda tem de estar DENTRO do map, por entrada — nao fora dele.
  const corpo = corpoDoRenderHistory();
  const posMap = corpo.indexOf('.map(');
  assert.ok(posMap > 0, 'o historico e montado com map');

  const dentroDoMap = corpo.slice(posMap);
  assert.match(dentroDoMap, /dataValida|Number\.isFinite|isNaN/,
    'a validacao tem de estar dentro do map — uma entrada ruim nao pode parar as outras');
});

test('o texto de uma data invalida DIZ que e invalida, em vez de sumir', () => {
  // Deixar a celula vazia faria a linha parecer truncada. Dizer "data
  // desconhecida" e honesto e diagnostica.
  const corpo = corpoDoRenderHistory();
  assert.match(corpo, /desconhecid|sem data|invalida/i,
    'uma data invalida precisa de texto proprio');
});

// =========================================================================
// A CAUSA, E NAO SO O SINTOMA
// =========================================================================

test('o historico e SANEADO na leitura, como as playlists ja sao', () => {
  // A guarda de renderizacao resolve o sintoma. O saneamento resolve a CAUSA:
  // o app le historico que ele nao escreveu — restaurado de versao anterior,
  // de backup, ou de gravacao interrompida.
  const pos = fonte.indexOf('function readPlaybackHistory() {');
  assert.ok(pos > 0, 'readPlaybackHistory tem de existir');
  const bloco = fonte.slice(pos, fonte.indexOf('\nfunction ', pos + 10));

  assert.match(bloco, /Array\.isArray\(bruto\)/,
    'a leitura tem de conferir que o historico e uma lista');
  assert.match(bloco, /entradaComDataValida/,
    'a leitura tem de validar a data de cada entrada');
  assert.match(bloco, /\.filter\(/,
    'a leitura tem de descartar entrada invalida');
  assert.match(bloco, /playedAt:\s*null/,
    'data invalida vira `null` — nao uma data plausivel inventada');
});

test('a auxiliar vem ANTES de quem a usa', () => {
  // Funciona por icamento de declaracao — mas quebra no dia em que alguem
  // trocar `function` por `const`, e o `node --check` nao reclama.
  const posAux = fonte.indexOf('function entradaComDataValida(');
  const posLeitura = fonte.indexOf('function readPlaybackHistory()');
  assert.ok(posAux > 0, 'a auxiliar tem de existir');
  assert.ok(posAux < posLeitura,
    'a auxiliar tem de vir ANTES de readPlaybackHistory — ordem, nao sorte');
});

test('a auxiliar recusa o que NAO e data', async () => {
  // Extrai a funcao do app.js, escreve num modulo temporario E A IMPORTA.
  //
  // TRES tentativas antes desta, e vale registrar por que as duas primeiras
  // falharam — as duas por erro de INSTRUMENTO, nao de codigo:
  //
  //   1. `new Function(codigo + "return entradaComDataValida")` -> o corpo do
  //      `new Function` tem escopo proprio e o nome nao resolve;
  //   2. escrever o arquivo e importar -> o modulo reclamou
  //      *"Export 'entradaComDataValida' is not defined"*.
  //
  // A ancora definitiva, e ela levou SETE tentativas para ficar certa:
  //
  //   1. `new Function(codigo + "return ...")`  -> o nome nao resolve (escopo proprio)
  //   2. `indexOf` da assinatura                -> achava o nome no COMENTARIO
  //   3. idem, com `(valor) {`                  -> o mesmo, em outra posicao
  //   4. regex `^...\}$` com flag `m`           -> o arquivo tem CRLF, e o `\r`
  //                                                no fim da linha quebrou o `$`
  //
  // Cada falha foi do INSTRUMENTO, nao do codigo. E o padrao que se repetiu
  // a sessao inteira: procurar por texto acha o texto que DESCREVE o codigo,
  // e procurar por fim de linha acha o `\r` que o Windows poe.
  //
  // A ancora que funciona: procurar a linha que **COMECA** com a assinatura,
  // sem exigir nada no fim. Uma declaracao de topo comeca na coluna zero; um
  // comentario comeca com ` * ` ou `//`.
  const linhas = fonte.split('\n');
  const indiceDaLinha = linhas.findIndex((l) => l.startsWith('function entradaComDataValida(valor) {'));
  assert.ok(indiceDaLinha >= 0, 'a assinatura tem de existir como declaracao de topo (coluna zero)');

  // O corpo: da linha da assinatura ate a linha que e so `}` (com ou sem CR).
  const resto = linhas.slice(indiceDaLinha);
  const fimRelativo = resto.findIndex((l, i) => i > 0 && l.trimEnd() === '}');
  assert.ok(fimRelativo > 0, 'o corpo da funcao tem de fechar com `}` sozinho');

  const codigo = resto.slice(0, fimRelativo + 1).join('\n') + '\n';
  assert.match(codigo, /^function entradaComDataValida\(valor\) \{/,
    'o corte tem de comecar exatamente na assinatura');

  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const { pathToFileURL } = await import('node:url');

  const pasta = mkdtempSync(join(tmpdir(), 'roquetify-data-'));
  try {
    const arquivo = join(pasta, 'auxiliar.mjs');
    const conteudo = [codigo.trimEnd(), '', 'export { entradaComDataValida };', ''].join('\n');
    writeFileSync(arquivo, conteudo, 'utf8');
    const { entradaComDataValida: fn } = await import(pathToFileURL(arquivo).href);

    assert.ok(fn(Date.now()) instanceof Date, 'epoch em numero e data');
    assert.ok(fn('2026-10-20T10:00:00Z') instanceof Date, 'ISO em texto e data');
    assert.equal(fn(null), null, 'null nao e data');
    assert.equal(fn(undefined), null);
    assert.equal(fn(''), null, 'texto vazio nao e data');
    assert.equal(fn('   '), null, 'so espaco tambem nao');
    assert.equal(fn('ontem'), null, 'texto que nao e data nao vira data');
    assert.equal(fn({}), null, 'objeto nao e data');
    assert.equal(fn(true), null, 'boolean nao e data');
    assert.equal(fn([1, 2]), null, 'array nao e data');
    assert.equal(fn(NaN), null, 'NaN nao e data');
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
