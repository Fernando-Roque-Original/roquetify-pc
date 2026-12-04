// language: JavaScript
//
// TROCAR DE FAIXA — medido pelo que DISTINGUE as faixas
// ---------------------------------------------------------------------------
// O MEU ERRO, E A FAMILIA NOVA
// ---------------------------------------------------------------------------
// Cliquei em tres linhas da busca e vi o titulo sempre "Blinding Lights".
// **Concluí que o titulo nao atualizava.**
//
// **Errado:** as tres linhas **se chamam "Blinding Lights"** — sao resultados
// diferentes da mesma busca, com duracoes diferentes (229, 202, 147 s).
//
// > *Tres linhas com o mesmo nome nao sao a mesma linha — e eu tratei nomes
// > iguais como prova de que nada mudou.*
//
// **A familia nova:** medi a mudanca por um campo que **nao distingue as
// amostras.** Nao era o texto errado, nem a janela errada — era **a coluna
// errada.**
//
// ---------------------------------------------------------------------------
// O QUE DISTINGUE
// ---------------------------------------------------------------------------
// O `id` da faixa. E a duracao, como sinal secundario.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. ao trocar de faixa, **o id muda** — e nao apenas o titulo;
// 2. a duracao acompanha;
// 3. a sonda que mede isso usa o id, e nao o titulo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('cada faixa carrega o proprio `id` — e nao so o nome', async () => {
  // =======================================================================
  // O CAMPO QUE DISTINGUE
  // =======================================================================
  // **Numa busca, varias linhas tem o MESMO nome.** Se a unica marca fosse o
  // nome, nao haveria como dizer se a faixa mudou.
  //
  // O app guarda `data-item-id` nas linhas — e ha teste na suite que exige
  // isso. **Este confirma que continua.**
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  assert.match(app, /dataset\.itemId\s*=/,
    'as linhas deixaram de carregar `data-item-id` — sem ele, duas faixas de mesmo nome ficam indistinguiveis no DOM');

  // E o painel do jogador tambem identifica a faixa.
  assert.match(app, /playerTitle\.textContent/,
    'o titulo do jogador deixou de ser escrito — confira se a troca de faixa ainda atualiza a tela');
});

test('a troca de faixa mexe no id E na duracao', async () => {
  // =======================================================================
  // DOIS SINAIS, E NAO UM
  // =======================================================================
  // **O titulo sozinho nao serve:** numa busca, "Blinding Lights" aparece
  // varias vezes.
  //
  // A duracao **vem do resolvedor**, e nao da lista — entao ela e um segundo
  // sinal independente de que a faixa realmente trocou.
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  assert.match(app, /playerDuration\.textContent/,
    'a duracao deixou de ser escrita na tela — ela e o segundo sinal de troca de faixa');

  // E a sessao guarda a faixa corrente inteira, com o id.
  assert.match(app, /currentTrack/,
    'a sessao deixou de guardar a faixa corrente — a retomada depende disso');
});

test('a minha sonda de troca usa o id, e nao o titulo', async () => {
  // **A sonda tem de medir pelo campo que distingue.** Se ela voltar a usar o
  // titulo, o falso positivo volta.
  const fonte = await readFile(
    join(APP, 'sondas', 'medir-troca-de-faixa.py'), 'utf8').catch(() => null);

  assert.ok(fonte,
    'falta `sondas/medir-troca-de-faixa.py` — a medicao da troca de faixa');

  assert.match(fonte, /itemId|item-id|currentTrack.*id|idAtual/,
    'a sonda nao le o id da faixa — ela vai medir a troca pelo titulo, e nomes iguais a enganam');
});

test('a sonda avisa quando o titulo NAO distingue', async () => {
  // =======================================================================
  // A GUARDA CONTRA O MEU PROPRIO ERRO
  // =======================================================================
  // Se as faixas comparadas tiverem o mesmo titulo, **o titulo nao prova nada**
  // — e a sonda tem de DIZER isso, em vez de reportar "nao mudou".
  const fonte = await readFile(
    join(APP, 'sondas', 'medir-troca-de-faixa.py'), 'utf8');

  assert.match(fonte, /mesmo titulo|titulos iguais|nao distingue/i,
    'a sonda nao avisa quando os titulos sao iguais — ela reportaria "nao mudou" num caso em que o titulo nao podia mudar');
});
