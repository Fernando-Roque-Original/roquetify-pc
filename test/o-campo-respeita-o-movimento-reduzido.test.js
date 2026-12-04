// ===========================================================================
// ***O SEGUNDO CONSUMIDOR DO MOVIMENTO REDUZIDO***
// ===========================================================================
// *O §8 po^s a guarda no `runtime`, e os testes que la' estao cobrem o anel.*
//
// ***Mas o `app.js` tem um SEGUNDO laco a pedir quadros: o campo fluido.***
//
// ---------------------------------------------------------------------------
// A MEDICAO QUE O PROVOU, com musica a tocar e o anel a desenhar, em 2 s:
// ---------------------------------------------------------------------------
//
//     SEM reduce ..... `rAF` **618** | `clearRect` 309 | `stroke` 46 041
//     COM reduce ..... `rAF` **354** | `clearRect`   0 | `stroke`      0
//
// ***O `618` e' o dobro do que um ecra de `60 Hz` mostra em `2 s` (`120`).***
// *Eram DOIS relogios — e o `354` com o `reduce` ligado era o que sobrava:
// **o campo fluido, a correr com o anel parado.***
//
// > ### *"O anel obedeceu. O fundo nao. E o fundo e' o que mais trabalho da'. "*
//
// ---------------------------------------------------------------------------
// ***Estes testes leem o `app.js` — e' a unica ponta que os testes alcancam***
// ---------------------------------------------------------------------------
// *O campo fluido vive numa funcao de modulo, sem export, ligada ao DOM pelo
// `play` do `<audio>`.* *Montar um `AudioContext` inteiro num teste de `node`
// seria um harness que mede o harness, e nao a app.*
//
// *Le'-se, entao, o CONTRATO escrito no ficheiro — *o mesmo metodo que
// `o-giro-conhece-as-tres-fontes.test.js` ja' usa.* **E le'-se a estrutura, nao
// o texto:** *conta-se a ordem das decisoes, que e' o que se quer garantir.*
// ===========================================================================
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const FONTE = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

/** *O corpo do `ligarOCampoFluido`* — *do nome da funcao ate' ao fecha-chaves dela.* */
function oLacoDoCampo() {
  const i = FONTE.indexOf('function ligarOCampoFluido');
  assert.ok(i >= 0, 'nao achei o `ligarOCampoFluido`');
  // *O primeiro `}` numa linha sozinha, depois do inicio — *tolera `\r\n`.*
  const m = /\n\}\s*\r?\n/.exec(FONTE.slice(i));
  assert.ok(m, 'nao achei o fim do `ligarOCampoFluido`');
  return FONTE.slice(i, i + m.index + m[0].length);
}

test('***o campo fluido respeita o movimento reduzido*** — *e o §8 chega ao 2o consumidor*', () => {
  const corpo = oLacoDoCampo();
  assert.match(corpo, /movimentoReduzido\s*\(\)/,
    'o laco do campo fluido nao consulta o `movimentoReduzido()` — *o anel obedece ao sistema e o fundo nao*');
});

test('***o campo fluido para quando a vitrine fecha*** — *nao anima para ninguem*', () => {
  const corpo = oLacoDoCampo();
  assert.match(corpo, /estaAberta\?\.\(\)/,
    'o laco do campo nao verifica se a vitrine esta aberta');
});

test('***o tecto dos 30 Hz vive no RELOGIO, e nao so no desenho***', () => {
  const corpo = oLacoDoCampo();
  // =========================================================================
  // ***A DISTINCAO QUE ESTE TESTE GUARDA:***
  // =========================================================================
  // *O `pintarOCampoFluido` JA' deitava fora metade dos quadros com o
  // `INTERVALO_MS` a' entrada — mas **depois de os pedir**.*
  //
  //     o relogio pedia 60 Hz → o desenho deitava 30 fora
  //
  // *A cura certa e' nao pedir o quadro que se ia deitar fora:* **o
  // `INTERVALO_MS` tem de aparecer ANTES do `requestAnimationFrame` que
  // reagenda**, e nao so' dentro da funcao de pintar.*
  // =======================================================================
  const iIntervalo = corpo.indexOf('INTERVALO_MS');
  const iPedido = corpo.lastIndexOf('requestAnimationFrame');
  assert.ok(iIntervalo >= 0,
    'o laco do campo nao usa o `INTERVALO_MS` — *o tecto dos 30 Hz desapareceu*');
  assert.ok(iPedido > iIntervalo,
    'o `INTERVALO_MS` e o pedido do quadro estao na ordem errada — *o quadro e pedido antes de se saber se e preciso*');
});

test('***o pedido do quadro seguinte vem DEPOIS de se decidir trabalhar***', () => {
  const corpo = oLacoDoCampo();
  // =========================================================================
  // ***E' A REGRA DO §9, aplicada ao segundo laco.***
  // =========================================================================
  // *Um laco que pede o quadro seguinte **primeiro** e decide **depois** corre
  // a `60 Hz` para sempre — *mesmo quando nao desenha nada.** *Foi o defeito
  // que o §9 curou no anel; e' o que aqui se impede de voltar.*
  //
  // *Olha-se para a PRIMEIRA decisao de saida: antes dela nao pode haver
  // reagendamento incondicional.*
  // =======================================================================
  const iSaida = corpo.indexOf('if (!vitrine');
  assert.ok(iSaida >= 0, 'nao achei a primeira decisao de saida do laco do campo');
  const antesDaSaida = corpo.slice(0, iSaida);
  assert.ok(!/campoLaco\s*=\s*requestAnimationFrame/.test(antesDaSaida),
    'o laco do campo pede o quadro seguinte ANTES de decidir se trabalha — *o defeito do §9, outra vez*');
});

test('***o movimento reduzido nao ganha uma TERCEIRA copia da expressao***', () => {
  // =========================================================================
  // ***A `#301`: duas fontes para o mesmo dado divergem sempre.***
  // =========================================================================
  // *Mas o teste nao pode contar texto —* **tem de contar CODIGO.** *A primeira
  // versao deste teste contava as cinco ocorrencias do ficheiro inteiro e caiu:*
  //
  //     L3340  comentario  ...... nao conta
  //     L10268 `movimentoReduzido` ..... a funcao  <<< a fonte
  //     L10295 comentario  ...... nao conta
  //     L10385 comentario  ...... nao conta
  //     L5686  `scrollIntoView` ........ o SEGUNDO consumidor
  //
  // -------------------------------------------------------------------------
  // ***E O `L5686` NAO E' UMA COPIA — e' um consumidor diferente***, e por isso
  // *o teste nao o proibe:*
  //
  //     `scrollIntoView({ behavior: matchMedia(...).matches ? "auto" : "smooth" })`
  //
  // *Ele nao decide **se anima**: decide **como** a letra chega ao centro.* *O da
  // funcao decide se o laco corre.* **Precisam da mesma resposta e de contratos
  // diferentes** — *obrigar o scroll a passar pela funcao do laco seria acoplar
  // duas coisas que so' partilham um predicado.*
  //
  // > ### ***"O teste conta dois: a funcao com nome, e o scroll.***
  // > ### ***O que ele proibe e' o TERCEIRO — que e' sempre uma copia."***
  // =======================================================================
  const codigo = FONTE
    .split('\n')
    // *Tira os comentarios de linha.* **Usa-se `indexOf` e nao uma regex** —
    // *a primeira versao usava `\/\/.*$` e nao apanhou nada, porque o `$` nao
    // atravessa `\r` e o `app.js` e' CRLF.* *Um teste que depende de uma regex
    // fragil mede a regex, e nao o codigo.*
    .map((l) => {
      const i = l.indexOf('//');
      return i >= 0 ? l.slice(0, i) : l;
    })
    .join('\n');
  const ocorrencias = (codigo.match(/prefers-reduced-motion/g) || []).length;
  assert.equal(ocorrencias, 2,
    `a expressao \`prefers-reduced-motion\` aparece ${ocorrencias}x em CODIGO — *deviam ser 2: a funcao \`movimentoReduzido\` e o \`scrollIntoView\` das letras*`);
  assert.match(FONTE, /function movimentoReduzido\s*\(\)/,
    'o `movimentoReduzido` deixou de ser uma funcao com nome — *o segundo consumidor vai copiar a expressao*');
});
