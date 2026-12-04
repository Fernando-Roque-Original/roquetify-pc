// language: JavaScript
//
// A FALHA TRANSITORIA NAO PODE VIRAR PREVIA EM SILENCIO
// ---------------------------------------------------------------------------
// `server.mjs` tinha, no caminho da busca direta:
//
//     const directMatch = direct ? await searchYouTubeDirect(...) : null;
//     controller.signal.throwIfAborted();
//     if (directMatch) { ... }
//     } catch {}                                   <-- engolia o motivo
//     const preview = await resolveDeezerPreview(...)   <-- 30 s
//
// Uma falha de rede momentanea derrubava a busca direta, o `catch` vazio apagava
// a causa, e o usuario recebia **HTTP 200 com 30 segundos** — sem saber que
// houve falha e sem saber que havia uma versao completa disponivel.
//
// ---------------------------------------------------------------------------
// O QUE A MEDICAO MANDOU FAZER — e o que ela mandou NAO fazer
// ---------------------------------------------------------------------------
// MEDIDO em 20/10, ~89 consultas:
//
//     previas : 1        (~1,1%)
//     tempo   : pior caso 4032 ms, contra teto de 11 s
//
// Duas leituras, e a segunda e a que decide:
//
//   1. o TEMPO nao causa essas falhas — o teto nao e atingido por caminho
//      normal. O que resta e falha de rede transitoria, e repetir resolve;
//
//   2. com ~1%, **trocar a previa por erro puniria o usuario por um evento
//      transitorio sem consertar nada.** A correcao certa ataca a CAUSA.
//
// Por isso a correcao foi uma RETENTATIVA — nao um erro, e nao um timeout
// maior.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. existe uma segunda tentativa, e ela so acontece quando a primeira falhou;
// 2. ela respeita o abort — nao gasta orcamento depois do cliente desistir;
// 3. ela usa O MESMO `controller`, entao o teto de 11 s vale para as duas;
// 4. a espera existe, e e pequena (uma recusa momentanea precisa de espaco,
//    nao de segundos);
// 5. a previa continua no caminho — a correcao ataca a causa, nao o desfecho.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const fonte = await readFile(new URL('../server.mjs', import.meta.url), 'utf8');

/** O bloco da retentativa, ancorado pelo comentario que o identifica. */
const titulo = 'A RETENTATIVA';
const pos = fonte.indexOf(titulo);
const bloco = pos > 0 ? fonte.slice(pos, pos + 3000) : '';

test('existe uma segunda tentativa da busca direta', () => {
  assert.ok(pos > 0, 'o bloco da retentativa tem de existir em server.mjs');

  // A segunda chamada e o que define a retentativa.
  const chamadas = bloco.match(/searchYouTubeDirect\(/g) ?? [];
  assert.ok(chamadas.length >= 2,
    `o bloco tem de ter DUAS chamadas a searchYouTubeDirect, achou ${chamadas.length}`);
});

test('a retentativa so acontece quando a primeira falhou', () => {
  // Sem esta condicao, a busca rodaria duas vezes sempre — dobrando o custo do
  // caso normal, que e justamente o que a medicao mostrou estar bom.
  assert.match(bloco, /if\s*\(\s*!directMatch/,
    'a retentativa tem de ser condicionada a ausencia de resultado na primeira');
});

test('a retentativa respeita o abort do cliente', () => {
  // Um cliente que desconectou nao pode fazer o servidor gastar uma segunda
  // busca. E a guarda tem de estar ANTES e DEPOIS da espera.
  const guards = bloco.match(/controller\.signal\.aborted/g) ?? [];
  assert.ok(guards.length >= 2,
    `a retentativa tem de verificar o abort em dois pontos, achou ${guards.length}`);

  // E a propria chamada recebe o signal — e por ele que o teto de 11 s vale.
  assert.match(bloco, /searchYouTubeDirect\(title,\s*artist,\s*controller\.signal/,
    'a retentativa tem de usar o MESMO controller: o teto de 11 s cobre as duas');
});

test('a espera existe e e pequena', () => {
  // Uma recusa momentanea (DNS, ECONNRESET, 429) precisa de um instante para
  // passar. Numeros grandes seriam "esperar mais", que o plano proibe fazer
  // antes de medir.
  const m = bloco.match(/setTimeout\(r,\s*(\d+)\)/);
  assert.ok(m, 'a espera entre as tentativas tem de existir');
  const ms = Number(m[1]);
  assert.ok(ms > 0 && ms <= 1000,
    `a espera tem de ser pequena (1..1000 ms), achou ${ms} — esperar mais nao conserta falha de rede`);
});

test('a previa continua no caminho — a correcao ataca a CAUSA', () => {
  // Este teste impede a leitura errada: a correcao NAO transformou a previa em
  // erro. Com ~1% de frequencia, isso puniria o usuario por um evento
  // transitorio. O que mudou foi a chance de a previa ser necessaria.
  assert.match(fonte, /resolveDeezerPreview\(\s*\{\s*title,\s*artist,\s*isrc\s*\}/,
    'a previa continua no caminho, como ultimo recurso');
});

test('a retentativa e registrada, para poder ser medida depois', () => {
  // Sem o registro, nao ha como saber quantas vezes ela salvou uma consulta —
  // e a proxima decisao sobre a previa ficaria sem dado de novo.
  assert.match(bloco, /console\.warn\(/, 'a retentativa tem de aparecer no log');
  assert.match(bloco, /title=/, 'o registro tem de dizer QUAL consulta precisou repetir');
});
