/**
 * O VISUALIZADOR — os testes das tres formulas, e da proibicao.
 *
 * ===========================================================================
 * O QUE ESTES TESTES PROTEGEM
 * ===========================================================================
 * **A diferenca entre barras que dancam e uma parede de barras cheias** esta em
 * tres coisas, e cada uma tem um teste aqui:
 *
 *     1. a curva suave ......... o alvo NUNCA passa de 1, e banda alta nao trava
 *     2. a referencia lenta ..... nao normaliza cada batida para a mesma altura
 *     3. o release 8x .......... a barra DESCE devagar, e nao pisca
 *
 * ***E a PROIBICAO deles tem um teste proprio:***
 *
 * > *"never feed visible heights back into the next audio target"*
 *
 * *O `atualizar` recebe BYTES e devolve alturas — e a referencia se calcula dos
 * bytes, nunca das alturas. O teste prova que a ordem e essa.*
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BANDAS, ATAQUE_S, RELEASE_S, JOELHO, REFERENCIA_MINIMA, REFERENCIA_INICIAL,
  SENSIBILIDADE_MIN, SENSIBILIDADE_MAX,
  curva, criarAnalisador, prenderSensibilidade,
  medidasDoSquiggle, faseDoGiro,
} from '../src/visualizador.mjs';

/** *Um quadro de bytes: todas as bandas no mesmo nivel.* */
const quadro = (nivel, n = BANDAS) => {
  const b = new Uint8Array(n);
  b.fill(Math.round(nivel * 255));
  return b;
};

// ===========================================================================
// 1. A CURVA
// ===========================================================================

test('a curva NUNCA passa de 1, e NAO trava: em 5 ela ainda nao chegou', () => {
  // =======================================================================
  // MEDIDO, e a primeira versao desta assercao estava ERRADA
  // =======================================================================
  // ```js
  // for (const amplitude of [1, 2, 5, 10, 100]) {
  //   assert.ok(curva(amplitude, 0.25) < 1)     // <<< FALHA em 10 e 100
  // }
  // ```
  //
  // **E a culpa nao era da curva - era da assercao.** *Medido:*
  //
  //     amplitude=  1   ->  curva=0.9971149621333846
  //     amplitude=  2   ->  curva=0.9999735807331961
  //     amplitude=  5   ->  curva=0.9999999998941833
  //     amplitude= 10   ->  curva=** 1 **     <<< `e^(-41.4)` e `0` em float64
  //     amplitude=100   ->  curva=** 1 **     <<< `e^(-293)` idem
  //
  // > ***A curva MATEMATICAMENTE nunca chega a 1 - *a REPRESENTACAO chega.***
  //
  // ***E `amplitude = 100` e impossivel no nosso caso:*** *o
  // `getByteFrequencyData` devolve `0..255`, e `255/255 = 1`; com a
  // sensibilidade maxima de `2x`, o teto real e **`2`**.*
  //
  // ***A pergunta certa nao e "chega a 1?" - e "TRAVA em 1?":***
  // *uma parede de barras cheias acontece quando tudo da 1. Aqui, em `1` ela
  // ainda esta em `0.997`.*
  // =======================================================================
  for (const amplitude of [0.05, 0.25, 0.5, 1, 2]) {
    const v = curva(amplitude, 0.25);
    assert.ok(v > 0 && v <= 1, `amplitude ${amplitude} deu ${v}`);
    assert.ok(v < 1, `amplitude ${amplitude} deu exatamente 1 — a curva travou`);
  }

  // **E em `5` ela ainda nao chegou a 1** — *a prova de que nao ha trava.*
  assert.ok(curva(5, 0.25) < 1, 'a curva ja travou em 1 na amplitude 5');

  // **E o teto do nosso caso real: `2`.** *A altura fica acima de 0.999.*
  assert.ok(curva(2, 0.25) > 0.999, 'em amplitude 2 a curva deveria estar quase em 1');
});

test('na REFERENCIA a curva da `1 - e^(-knee * 1^0.85)` - o numero que eles nomeiam', () => {
  // > *"uma banda parada na referencia corrente chega a `1 - e^-knee`."*
  //
  // ***E eu medi: `0.8347`.*** *A conta fecha:*
  //
  //     1 - e^(-1.8 * 1^0.85) = 1 - e^(-1.8) = 1 - 0.16530 = **0.83470**
  //
  // **O comentario deles fala em "perto de 71%"** - *e a diferenca e o `0.85`:
  // ele amolece a curva ANTES da referencia, e por isso a banda que esta
  // exatamente NA referencia passa de 71%.*
  const v = curva(0.25, 0.25);
  assert.ok(Math.abs(v - (1 - Math.exp(-JOELHO))) < 1e-9,
    `na referencia a curva deu ${v}, e devia dar ${1 - Math.exp(-JOELHO)}`);
  assert.ok(v > 0.8 && v < 0.87, `o numero medido (0.8347) mudou: ${v}`);
});

test('a curva tem JOELHO: o ganho cai conforme a amplitude sobe', () => {
  // *Uma reta nao tem joelho. Esta tem.*
  const a = curva(0.1, 0.25);
  const b = curva(0.25, 0.25);
  const c = curva(0.5, 0.25);
  assert.ok(a < b && b < c, 'a curva nao cresce');
  // **E o ganho por unidade CAI** — *e o "soft shoulder".*
  assert.ok((c - b) < (b - a), 'a curva e uma reta: nao ha joelho');
});

test('a amplitude zero da altura zero, e a referencia negativa nao explode', () => {
  assert.equal(curva(0, 0.25), 0);
  // *A guarda: `REFERENCIA_MINIMA` impede a divisao por zero.*
  const v = curva(0.5, 0);
  assert.ok(Number.isFinite(v) && v > 0 && v < 1, `referencia 0 deu ${v}`);
});

// ===========================================================================
// 2. A REFERENCIA DE GANHO
// ===========================================================================

test('a referencia sobe com o sinal, e DESCE devagar quando ele acaba', () => {
  const a = criarAnalisador();
  // *Uns quadros de sinal alto: a referencia sobe.*
  for (let i = 0; i < 40; i++) a.atualizar(quadro(0.9), 1 / 43);
  const alta = a.referencia;
  assert.ok(alta > REFERENCIA_INICIAL, `a referencia nao subiu: ${alta}`);

  // **E no silencio, ela DESCE — mas nao de uma vez.**
  const meio = [];
  for (let i = 0; i < 12; i++) {
    meio.push(a.referencia);
    a.atualizar(quadro(0), 1 / 43);
  }
  assert.ok(meio[0] >= a.referencia, 'a referencia subiu no silencio');
  // *12 quadros a 43 Hz sao 0.28 s: com `tau = 3 s`, ela mal se moveu.*
  assert.ok(a.referencia > alta * 0.8,
    `a referencia desceu depressa demais no silencio: ${alta} -> ${a.referencia}`);
});

test('a referencia NUNCA fica abaixo do minimo', () => {
  const a = criarAnalisador();
  for (let i = 0; i < 2000; i++) a.atualizar(quadro(0), 1 / 43);
  assert.ok(a.referencia >= REFERENCIA_MINIMA,
    `a referencia caiu para ${a.referencia} — abaixo do minimo`);
});

test('a referencia NAO sobe no silencio - "no gain ramp in silence"', () => {
  const a = criarAnalisador();
  const antes = a.referencia;
  for (let i = 0; i < 100; i++) a.atualizar(quadro(0), 1 / 43);
  assert.ok(a.referencia <= antes,
    `a referencia subiu no silencio: ${antes} -> ${a.referencia}`);
});

// ===========================================================================
// 3. A PROIBICAO — *"never feed visible heights back"*
// ===========================================================================

test('a saida NAO alimenta a referencia: dois quadros iguais dao alturas iguais', () => {
  // **Se as alturas exibidas voltassem para o ganho, o segundo quadro com o
  // MESMO sinal daria uma altura DIFERENTE** — *e o visualizador teria memoria
  // do que desenhou, que e o defeito que eles proibem.*
  const a = criarAnalisador();
  // *Deixa a referencia estabilizar.*
  for (let i = 0; i < 200; i++) a.atualizar(quadro(0.6), 1 / 43);
  const p1 = Array.from(a.atualizar(quadro(0.6), 1 / 43));
  const r1 = a.referencia;
  // *Mais 100 quadros do mesmo sinal, e entao mede de novo.*
  for (let i = 0; i < 100; i++) a.atualizar(quadro(0.6), 1 / 43);
  const p2 = Array.from(a.atualizar(quadro(0.6), 1 / 43));
  const r2 = a.referencia;

  // **A referencia pode variar um pouco** (ela e do sinal), mas **nao pode
  // divergir** - e as alturas tem de estar no MESMO patamar.
  assert.ok(Math.abs(r2 - r1) < 0.05,
    `a referencia divergiu com o mesmo sinal: ${r1} -> ${r2}`);
  assert.ok(Math.abs(p2[0] - p1[0]) < 0.05,
    `a altura divergiu com o mesmo sinal: ${p1[0]} -> ${p2[0]}`);
});

// ===========================================================================
// 4. O ATAQUE E O RELEASE
// ===========================================================================

test('a barra SOBE depressa e DESCE devagar - o release e 8x o ataque', () => {
  // **E e isto que faz a barra parecer musica, e nao um medidor nervoso.**
  assert.ok(RELEASE_S > ATAQUE_S * 5,
    `o release (${RELEASE_S}) nao e bem mais lento que o ataque (${ATAQUE_S})`);

  const a = criarAnalisador();
  for (let i = 0; i < 300; i++) a.atualizar(quadro(0.5), 1 / 43);
  const parada = a.alturas[0];

  // *Um quadro de silencio, e ve o quanto ela desceu.*
  a.atualizar(quadro(0), 1 / 43);
  const depoisDeUm = a.alturas[0];
  assert.ok(depoisDeUm > parada * 0.5,
    `a barra desabou num quadro: ${parada} -> ${depoisDeUm}`);
  assert.ok(depoisDeUm < parada, 'a barra nao desceu com o silencio');
});

test('a altura sobe ao sinal, e nunca fica negativa nem acima de 1', () => {
  const a = criarAnalisador();
  for (let i = 0; i < 500; i++) {
    const bytes = new Uint8Array(BANDAS);
    for (let b = 0; b < BANDAS; b++) bytes[b] = (i * 7 + b * 13) % 256;
    a.atualizar(bytes, 1 / 43);
    for (let b = 0; b < BANDAS; b++) {
      const v = a.alturas[b];
      assert.ok(v >= 0 && v <= 1, `altura fora de 0..1: ${v} (banda ${b}, quadro ${i})`);
    }
  }
});

test('o `dt` grande nao quebra a conta - um quadro de 1 segundo', () => {
  // *A janela do Electron fica `hidden` e o `requestAnimationFrame` para.*
  // *Ao voltar, o `dt` e enorme — e o analisador nao pode dar `NaN`.*
  const a = criarAnalisador();
  for (let i = 0; i < 5; i++) a.atualizar(quadro(0.7), 1.0);
  for (let b = 0; b < BANDAS; b++) {
    assert.ok(Number.isFinite(a.alturas[b]), `altura nao-finita na banda ${b}`);
    assert.ok(a.alturas[b] >= 0 && a.alturas[b] <= 1, `altura fora de 0..1: ${a.alturas[b]}`);
  }
  assert.ok(Number.isFinite(a.referencia), 'a referencia ficou nao-finita');
});

// ===========================================================================
// 5. A SENSIBILIDADE
// ===========================================================================

test('a sensibilidade fica presa entre 0.5x e 2x', () => {
  assert.equal(prenderSensibilidade(0), SENSIBILIDADE_MIN);
  assert.equal(prenderSensibilidade(-99), SENSIBILIDADE_MIN);
  assert.equal(prenderSensibilidade(99), SENSIBILIDADE_MAX);
  assert.equal(prenderSensibilidade(1.2), 1.2);
  // *E o que nao e numero vira 1 — e nao `NaN`.*
  assert.equal(prenderSensibilidade('abc'), 1);
  assert.equal(prenderSensibilidade(undefined), 1);
});

// ===========================================================================
// 6. O `squiggle` — as formulas do anel
// ===========================================================================

test('o anel tem MAIS ondas numa capa maior, e nunca menos de 8', () => {
  // **A proibicao deles:** *"a fixed wavelength packed a big cover's edge so
  // tight that the sine bunched into loops".*
  const pequena = medidasDoSquiggle(100, 100);
  const grande = medidasDoSquiggle(600, 600);
  assert.ok(grande.ondas >= pequena.ondas,
    `a capa grande tem menos ondas: ${pequena.ondas} -> ${grande.ondas}`);
  assert.equal(pequena.ondas >= 8, true, `o minimo de 8 ondas nao foi respeitado: ${pequena.ondas}`);
  assert.equal(grande.ondas >= 8, true);
});

test('o anel cabe na capa: o raio do meio e menor que o raio', () => {
  // **O `-0.75` e o `amplitude` e o `espessura/2` existem para o corte nao
  // comer a borda.**
  for (const [w, h] of [[100, 100], [200, 120], [600, 600], [40, 40]]) {
    const m = medidasDoSquiggle(w, h);
    const raio = Math.min(w, h) / 2;
    assert.ok(m.meio + m.amplitude + m.espessura / 2 <= raio + 0.01,
      `o anel passa da capa em ${w}x${h}: meio=${m.meio} amp=${m.amplitude} esp=${m.espessura} raio=${raio}`);
    assert.ok(m.espessura >= 2, `a espessura ficou abaixo de 2: ${m.espessura}`);
    assert.ok(m.amplitude >= 1.4, `a amplitude ficou abaixo de 1.4: ${m.amplitude}`);
  }
});

test('o giro do anel da UMA volta por minuto, e nao depende do tamanho', () => {
  // *"about a turn a minute and a bit, whatever the cover's size"*
  const voltas = (ondas) => {
    // *Conta quantas vezes a fase completa 2*PI em 62 segundos.*
    let n = 0, anterior = faseDoGiro(0, ondas);
    for (let t = 0; t <= 62; t += 0.5) {
      const f = faseDoGiro(t, ondas);
      if (f < anterior) n++;
      anterior = f;
    }
    return n;
  };
  // **Uma volta por minuto, com a margem do "and a bit".**
  assert.ok(voltas(8) <= 2, `o anel girou ${voltas(8)} vezes em 62 s`);
  assert.ok(voltas(40) <= 2, `com 40 ondas, girou ${voltas(40)} vezes em 62 s`);
});

// ===========================================================================
// 7. AS CONSTANTES SÃO AS DA REFERENCIA
// ===========================================================================

test('as constantes sao as medidas na referencia, e nao numeros escolhidos', () => {
  // **Se alguem "ajustar" uma delas sem medir, este teste avisa.**
  // *`spotify-core/src/spectrum.rs` da `swiftify-org/swiftify`.*
  assert.equal(BANDAS, 48, 'o BAND_COUNT deles e 48');
  assert.equal(ATAQUE_S, 0.008, 'o ATTACK_SECONDS deles e 0.008');
  assert.equal(RELEASE_S, 0.065, 'o RELEASE_SECONDS deles e 0.065');
  assert.equal(JOELHO, 1.8, 'o COMPRESSION_KNEE deles e 1.8');
  assert.equal(REFERENCIA_MINIMA, 0.08, 'o MIN_REFERENCE_AMPLITUDE deles e 0.08');
  assert.equal(REFERENCIA_INICIAL, 0.25, 'o INITIAL_REFERENCE_AMPLITUDE deles e 0.25');
});
