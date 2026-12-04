// language: JavaScript
//
// A DURACAO NA BUSCA — duas convencoes, uma funcao
// ---------------------------------------------------------------------------
// MEDIDO no app ao vivo, numa busca por "daft punk" com 60 itens:
//
//     youtube-music       19 itens    0% sem duracao     [105, 157, 422, 546]
//     itunes               9 itens    0%                 [249, 56, 284, 370]
//     soundcloud           1 item     0%                 [246]
//     bandcamp             7 itens   14%                 [30, 338, 254, 343]
//     internet-archive     6 itens   16%                 [369.71, 991.66, 0]
//     audius              38 itens   39%                 [224, 79, 247, 256]
//     deezer              53 itens   52%                 [337, 345, 320, 367]
//     radio-browser        1 item   100%                 [0]  (ao vivo)
//
// ---------------------------------------------------------------------------
// E DUAS CONVENCOES NO MESMO CAMPO
// ---------------------------------------------------------------------------
// **O `internet-archive` devolve FRACOES** — `369.71`, `991.66`.
// **Todos os outros devolvem inteiros** — `30`, `338`, `254`.
//
// > *O mesmo campo, e duas convencoes: segundos inteiros e segundos
// > fracionarios.*
//
// **E o `formatTime` absorve os dois** — porque usa `Math.floor` nos dois
// lados:
//
//     const minutes = Math.floor(seconds / 60);
//     return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
//
// ---------------------------------------------------------------------------
// POR QUE ISSO MERECE TESTE
// ---------------------------------------------------------------------------
// **O `formatTime` e chamado em 7 lugares** — na linha da faixa, no tempo
// corrente do player, na duracao, e no `aria-valuetext` da barra.
//
// **Um erro nele aparece em toda a interface ao mesmo tempo.**

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A mesma implementacao do app — lida do arquivo, e nao reescrita aqui. */
async function formatTime(seconds) {
  const fonte = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const corpo = fonte.match(/function formatTime\(seconds\)\s*\{([\s\S]*?)\n\}/)[1];
  // eslint-disable-next-line no-new-func
  return new Function('seconds', corpo)(seconds);
}

test('a funcao absorve as DUAS convencoes', async () => {
  // =======================================================================
  // INTEIROS E FRACOES, O MESMO RESULTADO
  // =======================================================================
  // **O `internet-archive` devolve `369.71`; os outros, `369`.** Os dois tem de
  // virar `6:09`.
  assert.equal(await formatTime(369), '6:09', 'segundos inteiros');
  assert.equal(await formatTime(369.71), '6:09', 'segundos fracionarios — o `internet-archive` devolve assim');
  assert.equal(await formatTime(369.999), '6:09', 'fracao quase no segundo seguinte');
});

test('os limites de minuto e segundo', async () => {
  // =======================================================================
  // O CASO QUE QUEBRA UM `formatTime` MAL FEITO
  // =======================================================================
  // **`Math.round` no lugar de `Math.floor` produziria `6:60`** num valor como
  // `359.9`. O `floor` nunca passa de 59.
  //
  // -----------------------------------------------------------------------
  // 2026-10-29 — E O CASO QUE NAO EXISTIA: ACIMA DE UMA HORA
  // -----------------------------------------------------------------------
  // *O operador, com imagens do YouTube, ao pedir a busca expandida:*
  //
  //     «1 hora de lofi brasileiro» ......... ***1:05:30***
  //     «Música Para Estudar…» .............. ***2:17:57***
  //
  // ***E nesta app, um video de 3 h aparecia como `180:04`.***
  //
  // *A conta antiga era `Math.floor(seconds / 60)` e mais nada — *os minutos
  // passavam de 60 sem parar.* *Este caso estava fixado em `'60:00'` porque,
  // quando foi escrito, **nada** no app durava uma hora.*
  //
  // > ### ***«O `3600` deixa de ser `60:00`: passa a ser `1:00:00`.
  // > ### *Ninguem escreve um tempo como `60:00` — e o YouTube, que e' a
  // > ### referencia do operador, escreve `1:00:00`.»***
  //
  // *Abaixo de uma hora, **tudo** fica igual ao que era: *e' o que as seis
  // primeiras linhas continuam a garantir.*
  const casos = [
    [0, '0:00'],
    [1, '0:01'],
    [59, '0:59'],
    [60, '1:00'],
    [61, '1:01'],
    [359, '5:59'],
    [359.9, '5:59'],
    [360, '6:00'],
    [3599, '59:59'],
    // ***a fronteira, e os tempos dos videos que o operador viu***
    [3600, '1:00:00'],
    [3661, '1:01:01'],
    [3931, '1:05:31'],
    [10804, '3:00:04'],
    [11350, '3:09:10'],
  ];

  for (const [entrada, esperado] of casos) {
    assert.equal(await formatTime(entrada), esperado,
      `formatTime(${entrada}) devia ser "${esperado}"`);
  }
});

test('nunca produz "60" nos segundos', async () => {
  // **Um `formatTime` com `Math.round` daria `6:60`** — e o usuario veria um
  // tempo que nao existe.
  for (let n = 0; n < 200; n += 0.1) {
    const t = await formatTime(n);
    const seg = Number(t.split(':')[1]);
    assert.ok(seg >= 0 && seg <= 59,
      `formatTime(${n.toFixed(1)}) devolveu "${t}" — os segundos passaram de 59`);
  }
});

test('o que NAO e numero vira `0:00`', async () => {
  // A primeira linha da funcao trata isso:
  //
  //     if (!Number.isFinite(seconds)) return "0:00";
  //
  // **Uma faixa sem duracao (`0`) e uma faixa com duracao invalida sao
  // diferentes** — e as duas precisam de um valor na tela.
  assert.equal(await formatTime(NaN), '0:00', 'NaN');
  assert.equal(await formatTime(undefined), '0:00', 'undefined');
  assert.equal(await formatTime(null), '0:00', 'null');
  assert.equal(await formatTime(Infinity), '0:00', 'Infinity');
  assert.equal(await formatTime('369'), '0:00', 'string — a funcao nao converte');
});

test('a faixa AO VIVO nao usa `formatTime`', async () => {
  // =======================================================================
  // A RADIO NAO TEM DURACAO
  // =======================================================================
  // MEDIDO: o `radio-browser` devolve `0` em 100% dos itens — **e isso e
  // correto: uma radio ao vivo nao tem duracao.**
  //
  // E o app **nao mostra `0:00`** para ela — mostra `AO VIVO`:
  //
  //     duration.textContent = item.isLive ? "AO VIVO" : formatTime(item.durationSeconds);
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  assert.match(app, /isLive\s*\?\s*["']AO VIVO["']\s*:\s*formatTime\(/,
    'a faixa ao vivo deixou de mostrar "AO VIVO" — ela vai mostrar "0:00"');
});

test('o `formatTime` e usado nos caminhos que importam', async () => {
  // **Um erro nele aparece em toda a interface ao mesmo tempo.**
  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');

  const usos = (app.match(/formatTime\(/g) ?? []).length;
  assert.ok(usos >= 6,
    `o \`formatTime\` so e usado ${usos} vez(es) — confira se algum caminho perdeu a formatacao`);

  // E ele alimenta o `aria-valuetext` da barra de progresso.
  assert.match(app, /aria-valuetext[^\n]*formatTime/,
    'o `aria-valuetext` da barra deixou de ser formatado — um leitor de tela vai ler o numero cru');
});
