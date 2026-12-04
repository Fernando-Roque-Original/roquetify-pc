/**
 * language: JavaScript (Node, node:test) — a TINTA DO BLOCO e' obrigatoria
 * file: test/a-tinta-do-bloco-e-obrigatoria.test.js
 *
 * ===========================================================================
 * O QUE ESTE TESTE GUARDA, e porque existe
 * ===========================================================================
 * *O operador, com print:*
 *
 * > ### ***«as letras dos topicos ainda nao sao adaptativas de acordo com o tema.
 * > ### veja que biblioteca e recentes quase nao da pra ser lidas — o tema e
 * > ### branco, o fundo azul, e a letra preta.»***
 *
 * ***A causa era estrutural: um `h1` sem `color` HERDA o `--text` do tema, e o
 * tema pode ser claro enquanto o bloco e' escuro.***
 *
 * *A cura foi o metodo `--bloco-tinta`, e um metodo sem guarda e' so' uma boa
 * intencao. **Este teste e' a guarda.***
 *
 * ---------------------------------------------------------------------------
 * O CRITERIO, e porque nao e' «todo bloco com fundo escuro»
 * ---------------------------------------------------------------------------
 * *A primeira versao exigia a tinta em **TODOS** os blocos escuros — *e deu
 * `46`, entre eles o `.player-dock`, o `.tools-panel` e o `.menu-do-topo`.*
 *
 * ***Uma guarda que obriga a carimbar `46` sitios nao guarda nada: o carimbo
 * deixa de significar.*** *Um painel com fundo `--raised` nao tem o problema,
 * porque o texto dele **e'** do tema, e deve ser.*
 *
 * *O problema e' dos **HEROES** — *os blocos de cabecalho com titulo grande,
 * que pintam um fundo FIXO (que nao muda com o tema) e um `h1` que herda a
 * tinta do tema.* **Sao esses, e so' esses.**
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const CSS = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');

/** **Os heroes** — *os blocos de cabecalho de pagina, com titulo grande.* */
const HEROES = [
  '.home-hero',
  '.search-heading',
  '.library-heading',
  '.history-heading',
  '.collection-hero',
];

/** **Tira os comentarios**, mantendo as linhas. */
function semComentarios(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

/** **Os blocos de um seletor**, com o corpo de cada um. */
function corposDe(css, seletor) {
  const limpo = semComentarios(css);
  const saida = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(limpo)) !== null) {
    const nomes = m[1].split(',').map((s) => s.replace(/\s+/g, ' ').trim());
    if (nomes.includes(seletor)) saida.push(m[2]);
  }
  return saida;
}

/** **Um bloco pinta fundo FIXO?** *— *hex ou rgb, e nao `var(--tema)`.* */
function pintaFundoFixo(css, seletor) {
  return corposDe(css, seletor).some((corpo) => {
    const bg = corpo.match(/background(?:-color|-image)?\s*:\s*([^;]+);/);
    if (!bg) return false;
    const valor = bg[1];
    // *um fundo do TEMA (var(--…) sem cor literal) nao conta: ele acompanha*
    return /#[0-9a-f]{3,6}|rgba?\(/i.test(valor);
  });
}

/** **Um bloco declara a tinta?** *— *no proprio corpo ou numa regra so' da variavel.* */
function declaraTinta(css, seletor) {
  return corposDe(css, seletor).some((corpo) => /--bloco-tinta\s*:/.test(corpo));
}

test('***todo hero que pinta fundo FIXO declara a sua `--bloco-tinta`***', () => {
  const semTinta = HEROES.filter((h) => pintaFundoFixo(CSS, h) && !declaraTinta(CSS, h));

  assert.deepEqual(semTinta, [],
    '***Estes heroes pintam um fundo FIXO e nao declaram a `--bloco-tinta`.***\n'
    + '*O `h1` dentro deles herda o `--text` do tema — e no tema claro isso e '
    + 'quase-preto sobre um fundo escuro: ilegivel.*\n\n'
    + semTinta.map((h) => '  ' + h).join('\n') + '\n\n'
    + '*A cura e o metodo:* `.hero { --bloco-tinta: #ffffff; }` *e a regra que '
    + 'pinta os filhos com `var(--bloco-tinta, var(--text))`.*\n'
    + '*Um hero com fundo do TEMA (sem cor literal) nao precisa de declarar nada: '
    + 'ele acompanha o tema, como o `.search-heading`.*');
});

test("***a tinta declarada e levada a serio por uma regra***", () => {
  const limpo = semComentarios(CSS);

  const declarantes = HEROES.filter((h) => declaraTinta(CSS, h));
  assert.ok(declarantes.length >= 3,
    `esperava pelo menos 3 heroes a declarar a tinta, e achei ${declarantes.length}: `
    + '***o metodo nao esta aplicado.***');

  assert.match(limpo, /color:\s*var\(--bloco-tinta/,
    '***A `--bloco-tinta` e declarada mas ninguem a le^.***\n'
    + '*Falta a regra que pinta os filhos:* '
    + '`.bloco h1, .bloco p { color: var(--bloco-tinta, var(--text)); }`');
});

test("***o --bloco-tinta nunca aponta para o --text do tema***", () => {
  // *Se fosse `var(--text)`, nao resolvia nada: o problema E' o `--text`.*
  const limpo = semComentarios(CSS);
  const re = /--bloco-tinta\s*:\s*([^;]+);/g;
  let m;
  const erradas = [];
  while ((m = re.exec(limpo)) !== null) {
    const valor = m[1].trim();
    if (/^var\(\s*--text/.test(valor)) erradas.push(valor);
  }
  assert.deepEqual(erradas, [],
    '***A `--bloco-tinta` esta a apontar para o `--text` do tema.***\n'
    + '*O defeito E o `--text`: num tema claro ele e quase-preto, e o fundo do '
    + 'hero e escuro fixo. A tinta do bloco tem de ser uma cor LITERAL.*');
});
