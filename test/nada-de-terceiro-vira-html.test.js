// language: JavaScript
//
// NADA DE TERCEIRO VIRA HTML — a defesa que nao usa escape
// ---------------------------------------------------------------------------
// MEDIDO no app ao vivo: pedi uma busca por `<script>alert(1)</script>` e o
// servidor **ecoa o texto** — 10 dos 21 itens voltaram com HTML no nome.
//
// **Isso e esperado:** o servidor devolve DADOS. **A defesa tem de estar na
// renderizacao.**
//
// ---------------------------------------------------------------------------
// E A DEFESA NAO E ESCAPE
// ---------------------------------------------------------------------------
//     escapeHtml ...... 0 ocorrencias
//     escapar ......... 0 ocorrencias
//     sanitiz ......... 0 ocorrencias
//     textContent .... 175 ocorrencias
//
// **O app nao escapa nada — porque nunca interpreta.** `textContent` escreve
// texto, e texto nao vira elemento.
//
// > *A defesa nao e escapar o dado: e nunca interpreta-lo.*
//
// ---------------------------------------------------------------------------
// E AS QUATRO EXCECOES SAO HTML LITERAL
// ---------------------------------------------------------------------------
// MEDIDO — as quatro atribuicoes de `innerHTML` no app:
//
//     L1860  art.innerHTML   = glifo de curtidas (SVG literal)
//     L2333  wrapper.innerHTML = esqueleto de carregamento (literal)
//     L2380  play.innerHTML  = triangulo de play (SVG literal)
//     L2396  empty.innerHTML = mensagem fixa de lista vazia (literal)
//
// **Nenhuma recebe dado de faixa.** E cada uma tem um motivo escrito no codigo
// — *"um glifo de fonte muda de forma e de peso entre plataformas; o SVG nao"*.
//
// ---------------------------------------------------------------------------
// A PROVA, NO NAVEGADOR
// ---------------------------------------------------------------------------
// Injetei uma resposta com `<img src=x onerror=window.__XSS=1>` no nome e
// `<script>window.__XSS=2</script>` no criador:
//
//     XSS executou?            None
//     imagens injetadas:       0
//     scripts injetados:       0
//     o texto aparece literal: True
//
// **A string fica visivel como texto, e nada executa.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. as atribuicoes de `innerHTML` continuam sendo POUCAS e LITERAIS;
// 2. nenhuma delas recebe variavel de dado;
// 3. o app continua sem funcao de escape — porque nao precisa de uma.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Todo o `src/`, concatenado. */
async function todoOSrc() {
  const nomes = (await readdir(join(APP, 'src'))).filter((n) => /\.(mjs|js)$/.test(n));
  const partes = [];
  for (const n of nomes) partes.push(await readFile(join(APP, 'src', n), 'utf8'));
  return partes.join('\n');
}

test('o app NAO tem funcao de escape — e nao precisa', () => {
  // =======================================================================
  // A AUSENCIA E DELIBERADA
  // =======================================================================
  // **Nao ha `escapeHtml` no projeto.** Se alguem adicionar um, e sinal de que
  // passou a usar `innerHTML` com dado de fora — **e o problema nao e a falta
  // do escape, e o `innerHTML`.**
  //
  // > *O escape e o remendo. O certo e nao precisar dele.*
  return todoOSrc().then((src) => {
    assert.ok(!/function\s+escapeHtml|const\s+escapeHtml/.test(src),
      'apareceu uma funcao de escape — confira se ela veio junto com um `innerHTML` de dado de fora');
  });
});

test('as atribuicoes de `innerHTML` sao POUCAS', async () => {
  // **Cada uma e uma porta.** O numero tem de ser pequeno o bastante para
  // alguem revisar — e o teste registra o numero medido.
  const src = await todoOSrc();
  const atribuicoes = [...src.matchAll(/\.innerHTML\s*=/g)].length;

  assert.ok(atribuicoes <= 6,
    `o app tem ${atribuicoes} atribuicoes de \`innerHTML\` — eram 4, e cada uma e uma porta a revisar`);
});

test('nenhuma atribuicao de `innerHTML` recebe variavel de dado', async () => {
  // =======================================================================
  // O TESTE QUE IMPORTA
  // =======================================================================
  // **Uma atribuicao e segura quando o lado direito e uma string LITERAL** —
  // comeca com `'`, `"` ou crase, sem `${}`.
  //
  // **E insegura quando recebe uma variavel** — `x.innerHTML = item.name`.
  const src = await todoOSrc();
  const suspeitas = [];

  // =======================================================================
  // A ATRIBUICAO PODE ATRAVESSAR LINHAS
  // =======================================================================
  // MEDIDO: o glifo de curtidas e um TERNARIO entre dois literais, e ele cabe
  // em tres linhas:
  //
  //     art.innerHTML = curtidas
  //       ? '<svg ...>'
  //       : '<svg ...>';
  //
  // **A primeira versao pegava so ate o fim da linha** — e acusou o caso
  // correto.
  //
  // > *Uma atribuicao quebrada em duas linhas nao e uma atribuicao de uma
  // > linha.*
  //
  // O que vale: **o lado direito ate o `;` que fecha a atribuicao.**
  for (const m of src.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)) {
    const direita = m[1].replace(/\s+/g, ' ').trim();

    // Um ternario entre literais: `cond ? '...' : '...'`
    const semTernario = direita.replace(/^[\w.$?\[\]()]+\s*\?\s*/, '')
      .replace(/\s*:\s*/, ' : ');

    const partes = semTernario.split(' : ');
    const todasLiterais = partes.every((p) => {
      const t = p.trim();
      if (!t) return false;
      // Literal: comeca com aspas ou crase, e NAO tem interpolacao.
      return /^["'`]/.test(t) && !t.includes('${');
    });

    if (!todasLiterais) {
      const linha = src.slice(0, m.index).split('\n').length;
      suspeitas.push(`L${linha}: ${m[0].replace(/\s+/g, ' ').slice(0, 80)}`);
    }
  }

  assert.deepEqual(suspeitas, [],
    `\`innerHTML\` recebendo dado:\n      ${suspeitas.join('\n      ')}`);
});

test('o app usa `textContent` — e muito', async () => {
  // **E a defesa real.** 175 ocorrencias medidas; um piso de 100 deixa folga
  // para refatoracao, e pega uma troca em massa.
  const src = await todoOSrc();
  const usos = (src.match(/\.textContent\s*=/g) ?? []).length;

  assert.ok(usos >= 100,
    `o app so usa \`textContent\` ${usos} vez(es) — confira se alguem trocou por \`innerHTML\``);
});

test('a sonda do XSS existe e injeta o payload', async () => {
  const { stat } = await import('node:fs/promises');
  const sonda = join(APP, 'sondas', 'medir-xss.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe, 'falta `sondas/medir-xss.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /onerror/, 'a sonda nao injeta um payload com `onerror`');
  assert.match(fonte, /__XSS/, 'a sonda nao verifica se o script executou');
  assert.match(fonte, /texto aparece literal|innerText/i,
    'a sonda nao confirma que a string vira TEXTO — so verifica que nao executou');
});
