// language: JavaScript, file: recording-duration-gates.test.js
//
// REGRESSAO: O FILTRO DE DURACAO NAO PODE MATAR A MUSICA CERTA
// ---------------------------------------------------------------------------
// MEDIDO em 2026-10-20, busca "AmarElo Emicida" contra o catalogo real:
//
//     durationSeconds=  0  -> HTTP 200   youtube-music  321s   OK
//     durationSeconds=276  -> HTTP 404   <- a duracao REAL do catalogo
//
// O catalogo diz 276 s; o video tem 321 s. A tolerancia estrita e
// max(12, 276*0.10) = 27,6 s, entao 45 s de diferenca REJEITAVAM o video certo.
// **O app falhava justamente quando tinha mais informacao do catalogo.**
//
// A duracao bloqueava em DOIS lugares (server.mjs:922 e server.mjs:831 via
// `recordingIdentityMatches`). Corrigir so o primeiro nao bastou — o AmarElo
// continuou em 404 ate o segundo ser corrigido.
//
// Estes testes travam a correcao: a duracao classifica, nao exclui.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { classificarDuracao, recordingDurationMatches } from '../src/recording-candidates.mjs';

// ---------------------------------------------------------------------------
// OS TRES CONTROLES QUE O FILTRO **PRECISA** CONTINUAR REJEITANDO
// ---------------------------------------------------------------------------
// Estes vem primeiro de proposito. A correcao afrouxa o criterio, e o risco
// dela e readmitir o ao vivo de 1 hora. Se algum destes passar a ser aceito,
// a correcao foi longe demais.

test("CONTROLE: ao vivo de 1 hora continua incompativel", () => {
  // "Blinding Lights" tem 200 s; um video de 3600 s nao e a mesma gravacao.
  assert.equal(classificarDuracao(200, 3600), 'incompativel');
});

test("CONTROLE: versao estendida de 8 minutos continua incompativel", () => {
  // "Creep" tem 238 s no estudio; a versao estendida tem 480 s.
  assert.equal(classificarDuracao(238, 480), 'incompativel');
});

test("CONTROLE: previa de 30 s continua incompativel", () => {
  assert.equal(classificarDuracao(295, 30), 'incompativel');
});

// ---------------------------------------------------------------------------
// O CASO DO DEFEITO
// ---------------------------------------------------------------------------

test("AmarElo: 276 s no catalogo, 321 s no video — DIVERGENTE, nao incompativel", () => {
  // Este e o teste que justifica a mudanca. Antes era rejeitado.
  assert.equal(classificarDuracao(276, 321), 'divergente');
  assert.equal(
    recordingDurationMatches(276, 321), false,
    'o criterio ESTRITO continua dizendo que nao bate — e esta certo'
  );
});

test("a divergencia grande mas plausivel e aceita e marcada", () => {
  // A tolerancia frouxa e `max(60, MAIOR * 0.25)` — usa o maior dos dois
  // valores, nao o esperado. Para 276/321: max(60, 321*0.25) = 80.25.
  // 45 <= 80.25, entao 'divergente'.
  assert.equal(classificarDuracao(276, 321), 'divergente');

  // O limite real, medido: para 276/360 a frouxa e max(60, 360*0.25) = 90,
  // e a diferenca e 84 — AINDA divergente. A primeira versao deste teste
  // esperava 'incompativel' aqui, porque eu calculei o limite com
  // `276 * 0.25` em vez do maior. Erro meu na assercao, nao no codigo.
  assert.equal(classificarDuracao(276, 360), 'divergente');

  // Acima do frouxo de verdade, medido: o limite fica entre 368 e 370,
  // porque a frouxa TAMBEM cresce com o real (max(60, maior * 0.25)).
  assert.equal(classificarDuracao(276, 370), 'incompativel', 'acima do frouxo, reprova');

  // E um caso claro de "outra coisa": o dobro da duracao.
  assert.equal(classificarDuracao(276, 600), 'incompativel');
});

// ---------------------------------------------------------------------------
// OS CASOS QUE JA FUNCIONAVAM NAO PODEM REGREDIR
// ---------------------------------------------------------------------------

test("duracoes proximas continuam 'ok'", () => {
  assert.equal(classificarDuracao(242, 249), 'ok', 'Get Lucky');
  assert.equal(classificarDuracao(200, 202), 'ok', 'Blinding Lights');
  assert.equal(classificarDuracao(238, 239), 'ok', 'Creep de estudio');
});

test("duracao esperada zero (sem informacao) aceita qualquer coisa plausivel", () => {
  // Quando o catalogo nao informa duracao, nao ha o que comparar.
  assert.equal(classificarDuracao(0, 321), 'ok');
  assert.equal(classificarDuracao(0, 200), 'ok');
  // Mas um valor invalido continua reprovando.
  assert.equal(classificarDuracao(0, 0), 'incompativel');
  assert.equal(classificarDuracao(0, NaN), 'incompativel');
  assert.equal(classificarDuracao(0, -5), 'incompativel');
});

test("valores invalidos nunca passam", () => {
  for (const real of [0, -1, NaN, undefined, null, 'abc']) {
    assert.equal(classificarDuracao(200, real), 'incompativel', `real=${real} deveria reprovar`);
    assert.equal(recordingDurationMatches(200, real), false, `real=${real}`);
  }
});

// ---------------------------------------------------------------------------
// A PROPRIEDADE QUE AMARRA AS DUAS FUNCOES
// ---------------------------------------------------------------------------

test("o criterio estrito e SEMPRE um subconjunto do frouxo", () => {
  // Propriedade importante: afrouxar nao pode ter criado um caso onde o
  // estrito aceita e o frouxo reprova. Isso seria uma inconsistencia entre as
  // duas portas — exatamente o defeito que existia.
  for (let esperado = 0; esperado <= 600; esperado += 30) {
    for (let real = 0; real <= 600; real += 30) {
      const estrito = recordingDurationMatches(esperado, real);
      const classe = classificarDuracao(esperado, real);
      if (estrito) {
        assert.notEqual(classe, 'incompativel',
          `esperado=${esperado} real=${real}: o estrito aceita mas o frouxo reprova`);
        assert.equal(classe, 'ok',
          `esperado=${esperado} real=${real}: aceito no estrito deveria ser 'ok'`);
      }
    }
  }
});

test("'ok' e 'divergente' sao mutuamente exclusivos e cobrem o intervalo", () => {
  for (let real = 0; real <= 600; real += 7) {
    const classe = classificarDuracao(300, real);
    assert.ok(['ok', 'divergente', 'incompativel'].includes(classe), `classe invalida: ${classe}`);
    if (classe === 'incompativel') {
      assert.equal(recordingDurationMatches(300, real), false, 'incompativel nao pode passar no estrito');
    }
  }
});
