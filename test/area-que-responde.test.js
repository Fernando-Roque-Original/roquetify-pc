// language: JavaScript
//
// A AREA QUE RESPONDE — e nao a altura declarada
// ---------------------------------------------------------------------------
// A sonda de alvos de toque olha `getBoundingClientRect()`. E para o
// **`player-progress`** ela reporta:
//
//     caixa: 282x28     -> "abaixo de 44"
//
// **Mas o `input[type=range]` do Chrome responde FORA da caixa.** MEDIDO,
// varrendo a altura 1 px por vez:
//
//     caixa declarada ..... 282x28
//     area que RESPONDE ... 282x39     (4px acima, 6px abaixo)
//
// > *A altura declarada e 28; a area que responde e 39.*
//
// MEDIR A CAIXA E MEDIR O DESENHO — E NAO O ALVO.
//
// ---------------------------------------------------------------------------
// E O WCAG 2.2 TEM DOIS LIMIARES
// ---------------------------------------------------------------------------
// O proprio projeto documenta (`medir-ux-checklist.js:147`):
//
//     "WCAG 2.2 nomeia 24x24 CSS px no minimo (2.5.8 AA) e 44x44 no AAA
//      (2.5.5). Uso 44x44 — o mais exigente dos dois."
//
//     24x24 (AA) ....... PASSA
//     44x44 (AAA) ...... NAO PASSA
//
// **E o criterio 2.5.8 (AA) tem uma excecao** para um alvo em linha, onde o
// espacamento compensa. Este controle tem **282 px de largura** — e **o eixo
// que muda o valor e o horizontal.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. a sonda da area que responde existe;
// 2. **ela varre a altura, e nao le a caixa** — a diferenca e o ponto;
// 3. o `player-progress` continua declarado com a altura que o CSS diz;
// 4. a decisao esta REGISTRADA: passa o AA, nao passa o AAA, e o eixo largo
//    compensa.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('a sonda da area que responde existe e VARRE a altura', async () => {
  // =======================================================================
  // A DIFERENCA ESTA EM VARRER
  // =======================================================================
  // **Ler a caixa da 28. Varrer a altura da 39.** Uma sonda que le a caixa
  // nao ve a diferenca — e a diferenca e o achado.
  const sonda = join(APP, 'sondas', 'medir-area-que-responde.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);
  assert.ok(existe, 'falta `sondas/medir-area-que-responde.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /for y in range\(/, 'a sonda nao varre a altura — ela le a caixa');
  assert.match(fonte, /touchscreen\.tap/, 'a sonda nao toca de verdade');
  assert.match(fonte, /respondem/, 'a sonda nao guarda quais alturas responderam');
});

test('o `player-progress` tem a altura que o CSS declara', async () => {
  // A altura **declarada** e um numero do projeto, e o teste o registra.
  // **O que a sonda acrescenta e que a area real e maior.**
  const css = await readFile(join(APP, 'styles.css'), 'utf8');

  const m = css.match(/#player-progress\s*\{[^}]*height:\s*(\d+)px/);
  assert.ok(m, 'nao achei a altura declarada do `player-progress`');

  assert.equal(Number(m[1]), 28,
    `a altura do \`player-progress\` mudou para ${m[1]}px — se foi de proposito, atualize a sonda e o documento`);
});

test('a decisao sobre o WCAG esta registrada na sonda', async () => {
  // =======================================================================
  // REGISTRAR A DECISAO, E NAO SO O NUMERO
  // =======================================================================
  // **O numero (39) nao decide nada sozinho.** O que decide e:
  //
  //   - passa o 24x24 do AA;
  //   - nao passa o 44x44 do AAA;
  //   - **e o eixo que muda o valor tem 282 px.**
  //
  // **Sem essa nota, alguem ve "39 < 44" e aumenta a altura do controle** — o
  // que muda o desenho do player e nao melhora o toque.
  const sonda = await readFile(
    join(APP, 'sondas', 'medir-area-que-responde.py'), 'utf8');

  assert.match(sonda, /24x24 \(2\.5\.8 AA\)/, 'a sonda nao cita o limiar AA');
  assert.match(sonda, /44x44 \(2\.5\.5 AAA\)/, 'a sonda nao cita o limiar AAA');
  assert.match(sonda, /eixo que muda o valor/i,
    'a sonda nao registra que o eixo do valor e o horizontal — e e isso que compensa');
});

test('a sonda do checklist NAO muda o criterio de 44', async () => {
  // =======================================================================
  // NAO RELAXAR O CRITERIO PARA O CONTROLE PASSAR
  // =======================================================================
  // **A tentacao, ao achar um controle abaixo de 44, e baixar o limite.**
  // Isso faria a sonda parar de pegar os 26 alvos que ela pegou.
  //
  // **O certo e registrar a excecao onde ela se aplica** — e deixar o criterio
  // geral em 44.
  const sonda = await readFile(join(APP, 'sondas', 'medir-ux-checklist.js'), 'utf8');
  const m = sonda.match(/const MIN = (\d+)/);

  assert.ok(m, 'nao achei o `MIN` da sonda de UX');
  assert.equal(Number(m[1]), 44,
    `o criterio da sonda de UX virou ${m[1]} — baixar o limite faz a sonda parar de pegar os alvos que ela pegou`);
});

test('as bandas do equalizador sao o caso OPOSTO', async () => {
  // =======================================================================
  // DOIS CONTROLES, DOIS SENTIDOS
  // =======================================================================
  // MEDIDO:
  //
  //     player-progress   caixa 282x28    responde 282x39    eixo do valor: HORIZONTAL
  //     eq-banda-3        caixa  34x120   responde  40x120   eixo do valor: VERTICAL
  //
  // **Os dois "abaixo de 44" tem o eixo do valor largo** — e cada um num
  // sentido.
  //
  // > *A regra nao e sobre o tamanho: e sobre qual eixo importa.*
  //
  // Errar um slider na vertical **nao muda o valor** — e por isso o erro nao
  // tem consequencia.
  const css = await readFile(join(APP, 'styles.css'), 'utf8');

  // As bandas sao VERTICAIS, e num grid de 10 colunas.
  const m = css.match(/\.eq-banda input\[type="range"\]\s*\{([^}]*)\}/);
  assert.ok(m, 'nao achei a regra das bandas do EQ');
  assert.match(m[0], /writing-mode:\s*vertical/,
    'as bandas deixaram de ser verticais — o eixo do valor mudou de sentido');
  assert.match(m[0], /height:\s*120px/,
    'a altura das bandas mudou — ela e o eixo do valor');

  // E o container tem as 10 colunas.
  const grid = css.match(/\.eq-bandas\s*\{([^}]*)\}/);
  assert.ok(grid, 'nao achei o container das bandas');
  assert.match(grid[0], /repeat\(10,/,
    'o numero de colunas mudou — com mais bandas, cada uma fica mais estreita');
});

test('a sonda registra os DOIS casos, e a regra geral', async () => {
  // **O proximo leitor vai ver um controle "abaixo de 44" e pensar em aumentar
  // a caixa.** A nota dos dois casos e o que o impede.
  const sonda = await readFile(
    join(APP, 'sondas', 'medir-area-que-responde.py'), 'utf8');

  assert.match(sonda, /O SEGUNDO CASO|SEGUNDO CASO/,
    'a sonda nao registra o segundo caso (as bandas do EQ)');
  assert.match(sonda, /eixo do valor/i,
    'a sonda nao nomeia o criterio — o eixo que muda o valor');
  assert.match(sonda, /writing-mode: vertical-lr/,
    'a sonda nao diz POR QUE o eixo das bandas e vertical');
});
