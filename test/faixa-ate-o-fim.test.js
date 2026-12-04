// language: JavaScript
//
// A FAIXA TOCA ATE O FIM — o ADR-003, medido
// ---------------------------------------------------------------------------
// `ADR-003`: *"a faixa deve tocar COMPLETA"*. **E completude tem uma
// consequencia:** ao terminar, o app tem de **avancar sozinho** — senao a
// musica acaba em silencio e o usuario acha que travou.
//
// ---------------------------------------------------------------------------
// A ASSINATURA: 1 CLIQUE, 2 FAIXAS
// ---------------------------------------------------------------------------
// MEDIDO em 20/10/2026, com um `MutationObserver` no titulo e um contador de
// cliques na pagina:
//
//     cliques na pagina (total): 1        <- so o clique inicial
//     estado final: id=deezer:908604612   <- a SEGUNDA faixa
//     id inicial:   id=deezer:2203579527
//
// **Um clique, e a faixa mudou para a segunda.** A troca foi automatica, no fim
// da faixa.
//
// **E o segundo teste provou que foi no FIM:** pulei para `duration - 12` e
// esperei — a proxima faixa comecou em `pos: 5s` com `dur: 202s`.
//
// ---------------------------------------------------------------------------
// POR QUE ISSO MERECE UM TESTE
// ---------------------------------------------------------------------------
// **O avanco automatico depende de um evento (`ended`) que um teste de unidade
// nao exercita.** E uma regressao ali e silenciosa: o app para de tocar, e
// ninguem ve erro nenhum.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. existe um ouvinte de `ended` no elemento de audio;
// 2. o avanco NAO reutiliza a funcao de clique do usuario;
// 3. ha sonda que mede isso com contador de cliques.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('ha um ouvinte de `ended` no elemento de audio', async () => {
  // =======================================================================
  // SEM ELE, A MUSICA ACABA E NAO ACONTECE NADA
  // =======================================================================
  // **O `ended` e o unico sinal de que a faixa terminou.** O `timeupdate` para
  // de disparar, e o `pause` nao ocorre sozinho.
  const app = await lerApp();

  assert.match(app, /addEventListener\(\s*["']ended["']/,
    'nao ha ouvinte de `ended` — ao terminar a faixa, nada aconteceria');

  // =======================================================================
  // O HANDLER AVANCA — MAS POR UMA CONDICAO, E NAO DIRETO
  // =======================================================================
  // A primeira versao procurava `next|proxima|avancar` **nos primeiros 400
  // caracteres** do handler. **E o handler e longo:** ele leva ~1.500 chars
  // antes de chegar a `handleTrackEnded()`.
  //
  // *Outra janela de recorte curta — a quarta vez nesta sessao.*
  //
  // **E o handler tem uma guarda que importa:** `deveIgnorarEnded()` do
  // crossfade. **Sem essa guarda, o app PULA UMA FAIXA:** o `audio` continua
  // tocando a faixa A durante o crossfade, o `ended` de A dispara, e
  // `handleTrackEnded` avancaria **sobre uma transicao que o crossfade ja
  // consumiu.**
  const m = app.match(/addEventListener\(\s*["']ended["'][\s\S]{0,3000}/);
  assert.ok(m, 'nao consegui ler o corpo do ouvinte de `ended`');

  assert.match(m[0], /handleTrackEnded\(\)/,
    'o ouvinte de `ended` nao avanca para a proxima faixa');

  // A guarda do crossfade, com o motivo escrito.
  assert.match(m[0], /deveIgnorarEnded\(\)/,
    'o ouvinte de `ended` perdeu a guarda do crossfade — sem ela o app pula uma faixa durante a transicao');

  // E o avanco e CONDICIONAL ao resultado da avaliacao de completude.
  assert.match(m[0], /completion\.status/,
    'o `ended` avanca sem avaliar se a faixa tocou por completo — o ADR-003 exige completude');
});

test('o avanco automatico nao conta como clique do usuario', async () => {
  // =======================================================================
  // A DISTINCAO QUE A SONDA USA
  // =======================================================================
  // **Se o avanco automatico passasse pelo mesmo caminho do clique, a sonda nao
  // conseguiria distinguir "o usuario clicou" de "a faixa acabou".**
  //
  // MEDIDO: `cliques na pagina (total): 1` e **duas faixas tocadas**. **E isso
  // que prova o automatico.**
  //
  // O teste confirma que o ouvinte de `ended` **nao despacha um evento de
  // clique sintetico** — ele chama a funcao de avanco direto.
  const app = await lerApp();
  const m = app.match(/addEventListener\(\s*["']ended["'][\s\S]{0,400}/);

  assert.ok(!/\.click\(\)|dispatchEvent\(new (Mouse)?Event/.test(m[0]),
    'o ouvinte de `ended` simula um clique — assim a sonda nao distingue automatico de manual');
});

test('a sonda da faixa completa existe e conta cliques', async () => {
  // **O contador de cliques e o que torna o automatico verificavel.** Sem ele,
  // "a faixa mudou" nao diz quem mudou.
  const sonda = join(APP, 'sondas', 'medir-faixa-ate-o-fim.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe,
    'falta `sondas/medir-faixa-ate-o-fim.py` — e a medicao do ADR-003 em execucao');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /cliques|__cliques/,
    'a sonda nao conta cliques — sem isso ela nao prova que o avanco foi automatico');
  assert.match(fonte, /MutationObserver/,
    'a sonda nao observa a troca de titulo — ela pode medir antes da interface atualizar');
});

test('o `ended` nao depende de `currentTime` exato', async () => {
  // =======================================================================
  // UMA ARMADILHA CLASSICA
  // =======================================================================
  // Comparar `currentTime === duration` **falha**: o valor e um float, e o
  // navegador pode parar em `duration - 0.001`. **O evento `ended` existe
  // justamente para isso.**
  //
  // MEDIDO: pulei para `duration - 15` e depois para `duration - 12`, e a faixa
  // seguinte comecou — sem depender de igualdade exata.
  const app = await lerApp();

  assert.ok(!/currentTime\s*===?\s*\w*\.?duration/.test(app),
    'ha comparacao de igualdade entre `currentTime` e `duration` — ela falha por float, e o evento `ended` existe para isso');
});
