// Os testes da PREFERENCIA de crossfade.
//
// ===========================================================================
// O QUE ESTES TESTES PROTEGEM
// ===========================================================================
// Duas coisas, e as duas tem sintoma ruim se falharem:
//
//   1. **O padrao e DESLIGADO.** Se um dia virar ligado por padrao, o Web Audio
//      monta para todo mundo e `audio.volume` para de funcionar — o slider fica
//      inerte, sem erro, para quem nunca pediu crossfade.
//
//   2. **Entrada corrompida vira o padrao, nao NaN.** Um `localStorage`
//      estragado produzindo `segundos: NaN` faria o fade ter duracao invalida —
//      e a primeira guarda do controle devolveria `null`, entao o crossfade
//      simplesmente nao aconteceria. Silenciosamente.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAVE_CROSSFADE, PADRAO,
  carregarCrossfade, salvarCrossfade, estaLigado, segundosEfetivos,
} from '../src/crossfade-preferencia.mjs';
import { SEGUNDOS_MAX } from '../src/crossfade.mjs';

/** Um `localStorage` falso, com a superficie que o modulo usa. */
function storageFalso(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, v),
    _dados: dados,
  };
}

// ---------------------------------------------------------------------------
// 1. O PADRAO E DESLIGADO
// ---------------------------------------------------------------------------
test('sem nada salvo, o crossfade vem DESLIGADO', () => {
  // MOTIVO: ligar por padrao montaria o Web Audio para todo mundo, e
  // `audio.volume` pararia de ter efeito — o slider inerte, sem erro.
  assert.equal(PADRAO.segundos, 0, 'o padrao tem de ser zero');
  assert.deepEqual(carregarCrossfade(storageFalso()), { segundos: 0 });
  assert.equal(estaLigado(PADRAO), false, 'e zero significa desligado');
});

test('sem storage nenhum, devolve o padrao sem lancar', () => {
  // Acontece em ambiente de teste e em navegador com storage bloqueado.
  assert.doesNotThrow(() => carregarCrossfade(null));
  assert.doesNotThrow(() => carregarCrossfade(undefined));
  assert.deepEqual(carregarCrossfade(null), { segundos: 0 });
});

// ---------------------------------------------------------------------------
// 2. ENTRADA CORROMPIDA VIRA O PADRAO — nunca NaN
// ---------------------------------------------------------------------------
test('JSON corrompido vira o padrao, nao um erro', () => {
  const s = storageFalso({ [CHAVE_CROSSFADE]: '{isso nao e json' });
  assert.doesNotThrow(() => carregarCrossfade(s));
  assert.deepEqual(carregarCrossfade(s), { segundos: 0 });
});

test('valor que nao e objeto vira o padrao', () => {
  // Um array, um numero solto, um `null` — todos ja apareceram em storage de
  // usuario. Nenhum pode virar um estado meio-valido.
  for (const ruim of ['[]', '5', 'null', '"texto"', 'true']) {
    const s = storageFalso({ [CHAVE_CROSSFADE]: ruim });
    assert.deepEqual(carregarCrossfade(s), { segundos: 0 }, `"${ruim}" devia virar o padrao`);
  }
});

test('segundos de TIPO errado vira zero, nao um numero inventado', () => {
  // MEDIDO: `{"segundos": true}` virava **1**, porque `Number(true) === 1`.
  // Um `true` no storage viraria 1 segundo de crossfade que o usuario nunca
  // pediu — com sintoma de fade curto quase inaudivel, sem causa aparente.
  //
  // A guarda de tipo fica na PREFERENCIA, e nao no `normalizarSegundos`: o
  // contrato daquele e achatar numero, e 30 testes o definem assim.
  for (const ruim of ['true', '"6"', 'null', '{}', '[]', '"abc"']) {
    const s = storageFalso({ [CHAVE_CROSSFADE]: `{"segundos":${ruim}}` });
    const lido = carregarCrossfade(s);
    assert.equal(lido.segundos, 0, `segundos:${ruim} devia virar 0, virou ${lido.segundos}`);
    assert.equal(typeof lido.segundos, 'number', 'e o tipo tem de ser numero');
  }
});

test('segundos NUMERICO passa — inclusive negativo e acima do teto, que sao limitados', () => {
  // O oposto do teste acima: um numero de verdade e aceito e passa pelo
  // `normalizarSegundos`, que limita a faixa.
  assert.deepEqual(carregarCrossfade(storageFalso({ [CHAVE_CROSSFADE]: '{"segundos":6}' })), { segundos: 6 });
  assert.deepEqual(carregarCrossfade(storageFalso({ [CHAVE_CROSSFADE]: '{"segundos":-5}' })), { segundos: 0 });
  assert.deepEqual(carregarCrossfade(storageFalso({ [CHAVE_CROSSFADE]: '{"segundos":999}' })), { segundos: SEGUNDOS_MAX });
  assert.deepEqual(carregarCrossfade(storageFalso({ [CHAVE_CROSSFADE]: '{"segundos":2.5}' })), { segundos: 2.5 });
});

test('um getItem que LANCA nao derruba o carregamento', () => {
  // Storage bloqueado por politica, ou cota. O app tem de abrir.
  const s = { getItem: () => { throw new Error('bloqueado'); } };
  assert.doesNotThrow(() => carregarCrossfade(s));
  assert.deepEqual(carregarCrossfade(s), { segundos: 0 });
});

// ---------------------------------------------------------------------------
// 3. SALVAR E CARREGAR VOLTAM AO MESMO PONTO
// ---------------------------------------------------------------------------
test('salvar e carregar fecham o ciclo', () => {
  const s = storageFalso();
  salvarCrossfade(s, { segundos: 6 });
  assert.deepEqual(carregarCrossfade(s), { segundos: 6 });
});

test('salvar normaliza antes de gravar e devolve o que gravou', () => {
  // Se gravasse o valor cru, um `999` salvo voltaria como `999` e a interface
  // mostraria um numero que o motor nunca usaria.
  const s = storageFalso();
  assert.deepEqual(salvarCrossfade(s, { segundos: 999 }), { segundos: SEGUNDOS_MAX });
  assert.deepEqual(carregarCrossfade(s), { segundos: SEGUNDOS_MAX }, 'e o storage tem o valor limpo');

  assert.deepEqual(salvarCrossfade(s, { segundos: -3 }), { segundos: 0 });
  assert.deepEqual(salvarCrossfade(s, { segundos: NaN }), { segundos: 0 });
  assert.deepEqual(salvarCrossfade(s, {}), { segundos: 0 });
  assert.deepEqual(salvarCrossfade(s, null), { segundos: 0 });
});

test('um setItem que LANCA nao derruba o app', () => {
  // Cota cheia. A escolha do usuario se perde, mas o app continua.
  const s = { setItem: () => { throw new Error('cota cheia'); } };
  assert.doesNotThrow(() => salvarCrossfade(s, { segundos: 4 }));
});

// ---------------------------------------------------------------------------
// 4. LIGADO OU DESLIGADO — um numero so, sem booleano separado
// ---------------------------------------------------------------------------
test('estaLigado responde por um numero, sem campo booleano', () => {
  // Dois campos podem DIVERGIR ("ligado" com 0 segundo), e a divergencia nao
  // teria sintoma claro. Um numero so nao tem como divergir de si mesmo.
  assert.equal(estaLigado({ segundos: 0 }), false);
  assert.equal(estaLigado({ segundos: 0.5 }), true);
  assert.equal(estaLigado({ segundos: 8 }), true);
  assert.equal(estaLigado({}), false, 'sem campo, desligado');
  assert.equal(estaLigado(null), false);
  assert.equal(estaLigado({ segundos: NaN }), false, 'NaN nao liga nada');
});

// ---------------------------------------------------------------------------
// 5. OS SEGUNDOS EFETIVOS — o clamp do Gapless-5
// ---------------------------------------------------------------------------
test('o crossfade efetivo e limitado a METADE da faixa', () => {
  // Fonte: Gapless-5 `setCrossfade` — *"Crossfade total exceeds duration...
  // clamping"*, com `Math.min(amount, endpos / 2)`.
  //
  // Sem isto, 12 s de fade numa faixa de 15 s fariam entrada e saida se
  // sobreporem, e a faixa NUNCA tocaria em volume cheio.
  const estado = { segundos: 12 };
  assert.equal(segundosEfetivos(estado, { duracaoSegundos: 15 }), 7.5, 'limitado a metade');
  assert.equal(segundosEfetivos(estado, { duracaoSegundos: 200 }), 12, 'faixa longa: o valor pedido');
});

test('faixa AO VIVO nunca tem crossfade', () => {
  // Um stream de radio nao tem fim — nao ha "faltando N segundos".
  assert.equal(segundosEfetivos({ segundos: 8 }, { duracaoSegundos: 200, isLive: true }), 0);
});

test('duracao desconhecida nao produz crossfade', () => {
  // Nao da para limitar contra um numero que nao existe, e inventar um seria
  // pior. O crossfade simplesmente nao acontece.
  for (const d of [0, -1, NaN, undefined, null]) {
    assert.equal(segundosEfetivos({ segundos: 8 }, { duracaoSegundos: d }), 0,
      `duracao ${d} nao pode produzir crossfade`);
  }
});

test('desligado nao produz segundos efetivos, por maior que seja a faixa', () => {
  assert.equal(segundosEfetivos({ segundos: 0 }, { duracaoSegundos: 300 }), 0);
  assert.equal(segundosEfetivos(null, { duracaoSegundos: 300 }), 0);
});

test('os segundos efetivos nunca passam do PEDIDO', () => {
  // Propriedade: o clamp so pode DIMINUIR. Se algum caminho aumentasse, um
  // fade mais longo que o escolhido apareceria sem o usuario pedir.
  for (const pedido of [1, 3, 6, 12]) {
    for (const duracao of [2, 5, 15, 60, 300]) {
      const efetivo = segundosEfetivos({ segundos: pedido }, { duracaoSegundos: duracao });
      assert.ok(efetivo <= pedido, `pedido ${pedido} com faixa ${duracao} deu ${efetivo} — passou do pedido`);
      assert.ok(efetivo <= duracao / 2, `pedido ${pedido} com faixa ${duracao} deu ${efetivo} — passou da metade`);
    }
  }
});
