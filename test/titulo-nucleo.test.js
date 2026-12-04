// O NUCLEO DO TITULO — a consulta encurtada que acha o que a completa nao acha.
//
// ===========================================================================
// OS NUMEROS QUE ESTE MODULO EXISTE PARA RESOLVER
// ===========================================================================
// MEDIDO em 20/10/2026, na playlist real do operador (100 faixas do Spotify):
// **98 resolviam `full` e 2 nao.** Investigadas as duas, 8 variantes cada:
//
//   "DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD" / "Dj Cabide"
//       completo          -> NENHUM   3.749 ms
//       "DEIXA OS GAROTOS" -> **full   1.648 ms**
//
//   "Dick do Gramacho (Briga de Rua) - Remasterizado | 2020" / "DJ LEO KGUEY"
//       completo               -> NENHUM  11.020 ms
//       "Dick do Gramacho"     -> **full   1.499 ms**
//
// **As duas existem.** O Spotify carrega o nome com sufixo de catalogo que o
// YouTube nao tem; a consulta longa acha candidatos e o ranker rejeita todos.
//
// ===========================================================================
// A REGRA QUE ESTE TESTE PROTEGE
// ===========================================================================
// **O titulo COMPLETO tem de vir PRIMEIRO.** Se a versao encurtada viesse antes,
// o app acharia a versao ERRADA quando a certa existe com o nome longo:
//
//     pedido: "Song (Live at Coachella)"   existe com esse nome
//     encurtando primeiro -> "Song" -> acha a de estudio, e a ERRADA
//
// **Encurtar e o segundo passo, para quando o primeiro nao achou nada.**
import test from 'node:test';
import assert from 'node:assert/strict';
import { nucleoDoTitulo, consultasEmProgressao, SUFIXOS_DE_CATALOGO } from '../src/titulo-nucleo.mjs';

test('o nucleo remove o sufixo de catalogo — os dois casos medidos', () => {
  // **Os dois nomes REAIS da playlist do operador.** Se este teste falhar, a
  // playlist dele volta a resolver 98 de 100.
  assert.equal(
    nucleoDoTitulo('Dick do Gramacho (Briga de Rua) - Remasterizado | 2020'),
    'Dick do Gramacho (Briga de Rua)',
  );
  assert.equal(
    nucleoDoTitulo('DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD'),
    'DEIXA OS GAROTOS BRIGAR BEAT',
  );
});

test('o nucleo cobre as formas de remaster que o Spotify usa', () => {
  const casos = [
    ['Big Poppa - 2005 Remaster', 'Big Poppa'],
    ['Paranoid - 2009 Remaster', 'Paranoid'],
    ['Lonely Is The Night - Remastered 2010', 'Lonely Is The Night'],
    ['Song - Remasterizado', 'Song'],
    ['Song (Remastered)', 'Song'],
  ];
  for (const [entrada, esperado] of casos) {
    assert.equal(nucleoDoTitulo(entrada), esperado, `"${entrada}"`);
  }
});

test('o nucleo NAO remove versao que muda a musica', () => {
  // **A DISTINCAO QUE IMPORTA.** "Remix", "Live" e "Acustico" NAO sao ruido de
  // catalogo — sao a musica. Remove-los faria o app achar a versao errada e
  // **anunciar que achou a certa.**
  //
  // Isto e o `marcadores-de-versao.mjs`, que classifica TIPO de versao. **Sao
  // perguntas diferentes:** "esta e a versao certa?" e "existe alguma?".
  const intactos = [
    'Song (Live at Coachella)',
    'Song - Remix',
    'Song (Acoustic)',
    'Song (feat. Outro)',
    'Song - Ao Vivo',
    'Song (Extended Mix)',
  ];
  for (const titulo of intactos) {
    assert.equal(nucleoDoTitulo(titulo), titulo,
      `"${titulo}" nao pode ser encurtado — a versao e a musica`);
  }
});

test('o nucleo NUNCA devolve uma consulta inutil', () => {
  // **O risco real:** uma consulta VAZIA acha qualquer coisa. O `resolveMusic`
  // aceita o primeiro video que responder (`server.mjs:370`), entao uma
  // consulta vazia faria o app tocar uma musica aleatoria **dizendo que achou a
  // pedida** — a "mentira silenciosa" que o proprio codigo ja documenta.
  //
  // **Mas "nunca vazio" era a assercao ERRADA.** MEDIDO:
  //
  //     nucleoDoTitulo('Remasterizado')  ->  'Remasterizado'   (nao ha separador)
  //     nucleoDoTitulo('| 2020')         ->  '| 2020'          (nao ha o que tirar)
  //     nucleoDoTitulo('   ')            ->  ''                <- so espaco
  //     nucleoDoTitulo('')               ->  ''                <- nada
  //
  // Para `'   '` o vazio **e a resposta certa**: nao ha titulo. **Devolver o
  // original seria uma consulta de espacos.**
  //
  // **A assercao correta e sobre a CONSULTA, nao sobre o nucleo:** um titulo
  // com CONTEUDO tem de produzir um nucleo com conteudo.
  for (const titulo of ['Remasterizado', '| 2020', '- Remastered', 'Song - Remasterizado']) {
    const nucleo = nucleoDoTitulo(titulo);
    assert.ok(nucleo.trim().length > 0,
      `"${titulo}" tem conteudo, entao o nucleo nao pode sair vazio`);
  }

  // E um titulo que e SO espaco devolve vazio — e o chamador tem de tratar isso
  // antes de consultar. `consultasEmProgressao` filtra os vazios.
  assert.equal(nucleoDoTitulo('   ').trim(), '', 'so espaco nao tem nucleo');
  assert.equal(nucleoDoTitulo('').trim(), '', 'vazio nao tem nucleo');

  // **A PROVA DE QUE OS VAZIOS NAO VAZAM PARA A CONSULTA:** a progressao de um
  // titulo vazio nao pode conter uma tentativa em branco.
  const consultas = consultasEmProgressao('   ', 'Artista');
  for (const c of consultas) {
    assert.ok(c.titulo.trim().length > 0, 'nenhuma tentativa pode ter titulo em branco');
  }
});

test('o titulo COMPLETO vem primeiro na progressao', () => {
  // **ESTA E A REGRA CENTRAL.** Encurtar primeiro acharia a versao errada.
  const consultas = consultasEmProgressao('Dick do Gramacho (Briga de Rua) - Remasterizado | 2020', 'DJ LEO KGUEY');

  assert.ok(consultas.length >= 2, 'ha mais de uma tentativa');
  assert.equal(consultas[0].titulo, 'Dick do Gramacho (Briga de Rua) - Remasterizado | 2020',
    'a PRIMEIRA tentativa e o titulo completo');
  assert.equal(consultas[1].titulo, 'Dick do Gramacho (Briga de Rua)',
    'a SEGUNDA e o nucleo');
  // O artista nao muda entre as tentativas — o que encurta e o titulo.
  assert.ok(consultas.every((c) => c.artista === 'DJ LEO KGUEY'), 'o artista se mantem');
});

test('sem sufixo, ha UMA tentativa so — nao se tenta duas vezes a mesma consulta', () => {
  // Tentar a mesma consulta duas vezes gastaria o dobro do tempo por nada.
  const consultas = consultasEmProgressao('goosebumps', 'Travis Scott');
  assert.equal(consultas.length, 1);
  assert.equal(consultas[0].titulo, 'goosebumps');
});

test('o terceiro passo existe para o caso extremo, e so quando ajuda', () => {
  // "DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD" so achou com "DEIXA OS GAROTOS".
  const longo = consultasEmProgressao('DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD', 'Dj Cabide');
  assert.ok(longo.length >= 2, 'ha o nucleo');
  assert.ok(longo.some((c) => c.titulo === 'DEIXA OS GAROTOS'),
    'as primeiras palavras entram como ultimo recurso');

  // **Mas para um titulo curto, o terceiro passo NAO entra** — nao ha o que
  // encurtar, e uma consulta de 3 palavras de um titulo de 4 seria outra musica.
  const curto = consultasEmProgressao('Get Low', 'Lil Jon');
  assert.ok(!curto.some((c) => c.titulo.split(/\s+/).length < 2),
    'titulo curto nao vira consulta de uma palavra');
});

test('cada sufixo tem a FORMA que aparece no nome, nao a palavra solta', () => {
  // **Por que isto importa:** `"Remix"` sozinho pode ser parte do nome da
  // musica. `" - Remasterizado"` depois de um hifen e sempre sufixo.
  assert.ok(SUFIXOS_DE_CATALOGO.length >= 5, 'ha uma lista de sufixos');
  for (const { termo } of SUFIXOS_DE_CATALOGO) {
    assert.ok(termo instanceof RegExp, 'cada sufixo e um regex');
  }
});

test('o nucleo e idempotente — aplicar duas vezes da o mesmo', () => {
  // Sem isto, a progressao poderia gerar uma terceira tentativa igual a segunda.
  for (const titulo of [
    'Dick do Gramacho (Briga de Rua) - Remasterizado | 2020',
    'Big Poppa - 2005 Remaster',
    'DEIXA OS GAROTOS BRIGAR BEAT SÉRIE GOLD',
  ]) {
    const uma = nucleoDoTitulo(titulo);
    assert.equal(nucleoDoTitulo(uma), uma, `"${titulo}"`);
  }
});
