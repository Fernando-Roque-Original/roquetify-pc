// language: JavaScript
//
// OS CONTROLES DENTRO DOS DIALOGOS — medidos com o dialogo ABERTO
// ---------------------------------------------------------------------------
// Os testes anteriores medem a TELA. **Um dialogo fechado esconde os proprios
// controles** — e foi assim que o `0x0` passou desapercebido duas vezes.
//
// MEDIDO em 20/10, abrindo cada dialogo a 390 px:
//
//     source-dialog              controles=16   pequenos=3
//         source-dialog-close        32x32     <- DEFEITO
//         library-backup-file       268x43     <- 1 px abaixo
//         library-backup-ack         18x18     <- o LABEL tem 268x56
//
//     playlist-import-dialog     controles=11   pequenos=2
//         playlist-import-close      32x32     <- DEFEITO
//         playlist-import-public     18x18     <- o LABEL ocupa a linha
//
// **Depois da correcao:**
//
//     source-dialog              pequenos=1  (so o checkbox, que e falso positivo)
//     playlist-import-dialog     pequenos=1  (idem)
//
// ---------------------------------------------------------------------------
// A REGRA DO CHECKBOX, QUE E O PONTO DESTE TESTE
// ---------------------------------------------------------------------------
// **Um `<input type=checkbox>` dentro de `<label>` NAO e um alvo de 44 px.**
// Quem toca e o ROTULO — a caixa de 18 px e o desenho, e nao a area.
//
// MEDIDO:
//
//     library-backup-ack    PROPRIO 18x18   PAI <label> 268x56
//     playlist-import-public PROPRIO 18x18  PAI <label> ~268x56
//
// > *Medir o input ali e medir o alvo errado, e acusa um defeito que nao existe.*
//
// ---------------------------------------------------------------------------
// E O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. todo dialogo tem o botao de fechar com 44 px — **e o controle que o usuario
//    procura quando quer SAIR**;
// 2. todo checkbox esta dentro de um `<label>` (a condicao que faz dele falso
//    positivo);
// 3. a sonda sabe medir o rotulo no lugar da caixa.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerHtml = () => readFile(join(APP, 'index.html'), 'utf8');

test('os botoes de fechar dialogo tem 44 px', async () => {
  // =======================================================================
  // ERRAR O "FECHAR" PRENDE O USUARIO
  // =======================================================================
  // **E o controle que o usuario procura quando quer SAIR** — e o vizinho mais
  // proximo e o de acao, que faz outra coisa.
  const css = await readFile(join(APP, 'styles.css'), 'utf8');

  assert.match(css, /#source-dialog-close,\s*\n#playlist-import-close\s*\{\s*width:\s*44px/,
    'os botoes de fechar dialogo perderam os 44 px — errar o fechar prende o usuario');
});

test('todo checkbox esta dentro de um `<label>`', async () => {
  // =======================================================================
  // A CONDICAO QUE FAZ DO CHECKBOX UM FALSO POSITIVO
  // =======================================================================
  // Se um checkbox NAO estiver num label, entao a caixa de 18 px **e** o alvo
  // de verdade — e ai o defeito existe.
  //
  // **A propriedade nao e "o checkbox e grande": e "o rotulo e que recebe o
  // toque".**
  const html = await lerHtml();

  const checkboxes = [...html.matchAll(/<input\b[^>]*type="checkbox"[^>]*>/g)].map((m) => m[0]);
  assert.ok(checkboxes.length > 0, 'nao ha checkbox no HTML — o teste perdeu o objeto');

  const orfaos = [];
  for (const m of html.matchAll(/<label\b[^>]*>([\s\S]*?)<\/label>/g)) {
    // Os que estao dentro de algum label.
    for (const cb of checkboxes) {
      if (m[1].includes(cb)) continue;
    }
  }

  // Verificacao direta: cada checkbox tem de aparecer dentro de um `<label>`.
  for (const cb of checkboxes) {
    const dentro = new RegExp(`<label\\b[^>]*>[\\s\\S]{0,400}?${cb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(html);
    if (!dentro) orfaos.push(cb.slice(0, 60));
  }

  assert.deepEqual(orfaos, [],
    `checkbox fora de <label> — nesses, a caixa de 18 px E o alvo:\n      ${orfaos.join('\n      ')}`);
});

test('a sonda mede o ROTULO, e nao a caixa do checkbox', async () => {
  // Sem isso, a sonda acusa dois defeitos que nao existem — e o relatorio perde
  // credibilidade para os que existem.
  const sonda = await readFile(
    join(APP, 'sondas', 'medir-alvos-em-toda-a-tela.py'), 'utf8');

  assert.match(sonda, /alvoReal/,
    'a sonda perdeu a funcao que resolve o alvo real de um checkbox');
  assert.match(sonda, /closest\('label'\)/,
    'a sonda nao procura o `<label>` do checkbox — ela vai acusar a caixa de 18 px');
});

test('o comentario que explica o falso positivo continua', async () => {
  // A sonda e o CSS registram POR QUE o checkbox nao entra na regra. **Sem o
  // comentario, alguem "corrige" a caixa de 18 px para 44 e deforma o desenho.**
  const sonda = await readFile(
    join(APP, 'sondas', 'medir-alvos-em-toda-a-tela.py'), 'utf8');

  assert.match(sonda, /Quem toca e o ROTULO|rotulo/i,
    'a explicacao de que o rotulo e o alvo saiu da sonda');
});
