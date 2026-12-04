// language: JavaScript
//
// O APP COM A REDE CORTADA — e a distincao que separa duas pausas
// ---------------------------------------------------------------------------
// MEDIDO em 20/10/2026, com uma faixa tocando e a rede cortada por 12 s:
//
//     tocando ........ True       <- continuou
//     pos ............ 12s -> 25s
//     readyState ..... 4
//     erro ........... None
//     erros de pagina  0
//
// **O audio continuou**: o que ja estava em buffer nao depende da rede.
//
// E o app avisou **uma vez**:
//
//     "Sem conexao. A faixa atual retoma quando a rede voltar."
//
// ---------------------------------------------------------------------------
// A DISTINCAO QUE ESTE TESTE PROTEGE
// ---------------------------------------------------------------------------
// O handler de `online` comeca com:
//
//     if (!travadaPorRede) return;
//
// **`travadaPorRede` separa DUAS causas de pausa:**
//
//     a rede caiu, e a faixa parou   ->  retomar
//     o USUARIO pausou               ->  **NAO mexer**
//
// > *Uma pausa do usuario nao pode ser desfeita pela volta da rede.*
//
// **E e facil de quebrar:** basta alguem remover a guarda e chamar `play()` no
// `online` — e o app **despausa sozinho** o que o usuario pausou de proposito.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o `online` NAO chama `play()` sem checar `travadaPorRede`;
// 2. o aviso de queda de rede existe, e e UMA vez;
// 3. a sonda que mede isso existe e cobre as tres fases.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerApp = () => readFile(join(APP, 'src', 'app.js'), 'utf8');

test('o `online` nao despausa o que o usuario pausou', async () => {
  // =======================================================================
  // A GUARDA QUE PROTEGE A PAUSA DO USUARIO
  // =======================================================================
  // MEDIDO: o handler comeca com `if (!travadaPorRede) return;`.
  //
  // **Sem ela, a volta da rede desfaz uma pausa intencional** — e o usuario ve
  // a musica voltar sozinha, sem ter pedido.
  const app = await lerApp();

  const m = app.match(/addEventListener\(\s*["']online["'][\s\S]{0,1200}/);
  assert.ok(m, 'nao ha ouvinte de `online` no app');

  assert.match(m[0], /if \(!travadaPorRede\) return/,
    'o `online` perdeu a guarda `travadaPorRede` — a volta da rede vai despausar o que o usuario pausou');
});

test('o app avisa quando a rede cai — e uma vez', async () => {
  // =======================================================================
  // "UMA VEZ" E PARTE DA PROPRIEDADE
  // =======================================================================
  // O proprio codigo registra o motivo:
  //
  //     "Avisa UMA vez. O `offline` do navegador e a unica fonte honesta deste
  //      sinal — `navigator.onLine === true` NAO prova que a rede funciona
  //      (um captive portal devolve `true` e nada carrega)."
  //
  // **Um aviso repetido a cada oscilacao de rede vira ruido**, e o usuario
  // para de ler os avisos.
  const app = await lerApp();

  const m = app.match(/addEventListener\(\s*["']offline["'][\s\S]{0,900}/);
  assert.ok(m, 'nao ha ouvinte de `offline` no app');

  assert.match(m[0], /notify\(/,
    'o `offline` nao avisa o usuario que a rede caiu');

  assert.match(app, /travadaPorRede\s*=\s*true/,
    'o app nao registra que a parada foi por rede — sem isso o `online` nao sabe se pode retomar');
});

test('o `offline` nao tem guarda de provedor', async () => {
  // =======================================================================
  // A GUARDA QUE *NAO* DEVE EXISTIR
  // =======================================================================
  // O codigo registra por que:
  //
  //     "SEM GUARDA DE PROVEDOR: com uma faixa do YouTube tocando, o `<audio>`
  //      e o elemento que sofre a perda de rede — medido. A guarda bloquearia o
  //      aviso **justamente no caminho mais usado**."
  //
  // **MEDIDO nesta sessao:** com a rede cortada, o `<audio>` continuou
  // tocando e o aviso apareceu. Numa faixa do YouTube, o `<audio>` **e** quem
  // sofre.
  const app = await lerApp();

  const m = app.match(/addEventListener\(\s*["']offline["'][\s\S]{0,900}/);
  assert.ok(m, 'nao ha ouvinte de `offline`');

  assert.ok(!/isYouTubeTrack\(\)|isSpotifyTrack\(\)/.test(m[0].slice(0, 400)),
    'o `offline` ganhou guarda de provedor — a guarda bloquearia o aviso no caminho mais usado');
});

test('a sonda da rede cortada existe e cobre as TRES fases', async () => {
  // **Antes, durante e depois.** Uma sonda que so mede "durante" nao ve se a
  // faixa reiniciou ao voltar.
  const sonda = join(APP, 'sondas', 'medir-rede-cortada.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe,
    'falta `sondas/medir-rede-cortada.py` — a medicao do comportamento sem rede');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /set_offline\(True\)/, 'a sonda nao corta a rede');
  assert.match(fonte, /set_offline\(False\)/, 'a sonda nao devolve a rede — ela nao ve se a faixa reiniciou');

  // E ela falha se a posicao retroceder — que e o sinal de reinicio.
  assert.match(fonte, /reiniciou do zero/,
    'a sonda nao verifica se a faixa reiniciou ao voltar a rede');
});

test('a retomada nao reinicia do zero', async () => {
  // O codigo registra o motivo:
  //
  //     "Retomar do zero perderia a posicao: quem estava no minuto 3 de 5
  //      voltaria ao comeco. O certo e so pedir para o elemento continuar —
  //      ele mantem o `currentTime` e recarrega o que falta."
  const app = await lerApp();
  const m = app.match(/addEventListener\(\s*["']online["'][\s\S]{0,1200}/);

  assert.ok(!/currentTime\s*=\s*0/.test(m[0]),
    'o `online` zera o `currentTime` — a faixa voltaria ao comeco em vez de retomar');
});
