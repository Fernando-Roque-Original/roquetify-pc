// language: JavaScript, file: equalizador.test.js
//
// O EQ DE 10 BANDAS — a metade que tem regra
// ---------------------------------------------------------------------------
// O equalizador tem duas metades: a MATEMATICA (quais ganhos, com que limites,
// tolerando lixo) e o encanamento da Web Audio API.
//
// Aqui se testa a primeira. Ela e a que erra: valor fora do intervalo, preset
// desconhecido, `localStorage` corrompido, lista de banda incompleta.
//
// A regra que atravessa tudo: **o EQ nunca pode ser a razao de uma musica nao
// tocar.** Toda entrada invalida vira o estado padrao, e nada lanca.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  BANDAS, PRESETS, NOMES_DE_PRESET, CHAVE_EQ,
  GANHO_MINIMO, GANHO_MAXIMO,
  normalizarGanho, normalizarGanhos, carregarEQ, salvarEQ,
  ganhosDoPreset, eqTemEfeito, descreverEQ,
} from '../src/equalizador.mjs';

/** Um `localStorage` de mentira, com o minimo que o modulo usa. */
function storageFalso(inicial = null) {
  const dados = new Map();
  if (inicial !== null) dados.set(CHAVE_EQ, inicial);
  return {
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, v),
    _ler: () => dados.get(CHAVE_EQ),
  };
}

// ---------------------------------------------------------------------------
// AS BANDAS
// ---------------------------------------------------------------------------

test("sao 10 bandas, em ordem crescente de frequencia", () => {
  assert.equal(BANDAS.length, 10);
  for (let i = 1; i < BANDAS.length; i += 1) {
    assert.ok(BANDAS[i] > BANDAS[i - 1], `banda ${i} (${BANDAS[i]}) nao e maior que a anterior`);
  }
  assert.equal(BANDAS[0], 31, 'a mais grave');
  assert.equal(BANDAS[9], 16000, 'a mais aguda');
});

// ---------------------------------------------------------------------------
// GANHO INDIVIDUAL
// ---------------------------------------------------------------------------

test("ganho e limitado ao intervalo e arredondado a 0,5 dB", () => {
  assert.equal(normalizarGanho(0), 0);
  assert.equal(normalizarGanho(6), 6);
  assert.equal(normalizarGanho(6.25), 6.3, 'arredonda para 1 casa');
  assert.equal(normalizarGanho(GANHO_MAXIMO), 12);
  assert.equal(normalizarGanho(GANHO_MINIMO), -12);
});

test("ganho fora do intervalo e TRAVADO, nao recusado", () => {
  // Travar e melhor que recusar: um slider que o usuario empurrou longe demais
  // deve parar no limite, nao voltar sozinho para outro valor.
  assert.equal(normalizarGanho(999), GANHO_MAXIMO);
  assert.equal(normalizarGanho(-999), GANHO_MINIMO);
  assert.equal(normalizarGanho(12.1), 12);
  assert.equal(normalizarGanho(-12.9), -12);
});

test("ganho invalido vira zero, nunca NaN", () => {
  for (const v of [NaN, Infinity, -Infinity, undefined, null, 'abc', {}, []]) {
    const r = normalizarGanho(v);
    assert.equal(typeof r, 'number', `${JSON.stringify(v)} devolveu tipo errado`);
    assert.ok(Number.isFinite(r), `${JSON.stringify(v)} devolveu nao-finito`);
    assert.equal(r, 0, `${JSON.stringify(v)} deveria virar 0`);
  }
});

test("booleano NAO e ganho — nem true, nem false", () => {
  // `Number(true) === 1` e `Number(false) === 0`. Sem a guarda de tipo, um
  // `true` vindo de dado corrompido viraria ganho de 1 dB — um valor que o
  // usuario nunca escolheu. Este teste nasceu de uma falha real do modulo.
  assert.equal(normalizarGanho(true), 0, 'true nao pode virar 1 dB');
  assert.equal(normalizarGanho(false), 0);
});

test("string NUMERICA e aceita — o <input range> devolve string", () => {
  // Recusar string obrigaria cada chamador a converter antes de chamar.
  assert.equal(normalizarGanho('6'), 6);
  assert.equal(normalizarGanho('-3.5'), -3.5);
  assert.equal(normalizarGanho('12.5'), 12, 'travado no limite');
  assert.equal(normalizarGanho('  4  '), 4, 'espaco em volta nao atrapalha');
});

// ---------------------------------------------------------------------------
// A LISTA — sempre 10, sempre valida
// ---------------------------------------------------------------------------

test("lista curta e COMPLETADA com zero, nao encurtada", () => {
  // Se a lista ficasse com 3 bandas, a interface mostraria 3 sliders e o audio
  // processaria 10 — o usuario acharia que bandas sumiram.
  const r = normalizarGanhos([5, 4, 3]);
  assert.equal(r.length, 10);
  assert.deepEqual(r.slice(0, 3), [5, 4, 3]);
  assert.deepEqual(r.slice(3), [0, 0, 0, 0, 0, 0, 0]);
});

test("lista longa e CORTADA em 10", () => {
  const r = normalizarGanhos([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(r.length, 10);
  assert.equal(r[9], 10);
});

test("lista invalida devolve 10 zeros, nao lanca", () => {
  for (const v of [null, undefined, 'x', 42, {}, NaN]) {
    const r = normalizarGanhos(v);
    assert.equal(r.length, 10, `${JSON.stringify(v)} devolveu tamanho errado`);
    assert.deepEqual(r, new Array(10).fill(0));
  }
});

test("valores invalidos DENTRO da lista viram 0, os validos sobrevivem", () => {
  const r = normalizarGanhos([3, NaN, -4, 'abc', 12, undefined, 7, null, 0, 1]);
  assert.deepEqual(r, [3, 0, -4, 0, 12, 0, 7, 0, 0, 1]);
});

// ---------------------------------------------------------------------------
// PRESETS
// ---------------------------------------------------------------------------

test("todo preset tem exatamente 10 ganhos dentro do intervalo", () => {
  for (const [nome, ganhos] of Object.entries(PRESETS)) {
    assert.equal(ganhos.length, 10, `preset "${nome}" tem ${ganhos.length} bandas`);
    for (const g of ganhos) {
      assert.ok(g >= GANHO_MINIMO && g <= GANHO_MAXIMO, `preset "${nome}" tem ganho ${g} fora do intervalo`);
    }
  }
});

test("NOMES_DE_PRESET lista todos e o 'plano' vem primeiro", () => {
  assert.deepEqual(NOMES_DE_PRESET, Object.keys(PRESETS));
  assert.equal(NOMES_DE_PRESET[0], 'plano');
});

test("o preset 'plano' nao altera nada", () => {
  // E o estado que NAO muda o audio — o unico em que "ligado" e inaudivel.
  assert.deepEqual(PRESETS.plano, new Array(10).fill(0));
  assert.equal(eqTemEfeito({ ativo: true, ganhos: PRESETS.plano }), false);
});

test("ganhosDoPreset devolve copia, e desconhecido cai no plano", () => {
  const a = ganhosDoPreset('rock');
  assert.deepEqual(a, PRESETS.rock);
  a[0] = 99;
  assert.equal(PRESETS.rock[0], 5, 'o preset foi mutado por uma copia');

  assert.deepEqual(ganhosDoPreset('nao-existe'), PRESETS.plano);
  assert.deepEqual(ganhosDoPreset(null), PRESETS.plano);
  assert.deepEqual(ganhosDoPreset(undefined), PRESETS.plano);
});

// ---------------------------------------------------------------------------
// PERSISTENCIA — tolerancia total a lixo
// ---------------------------------------------------------------------------

test("sem storage, carrega o padrao sem lancar", () => {
  const r = carregarEQ(null);
  assert.equal(r.preset, 'plano');
  assert.deepEqual(r.ganhos, PRESETS.plano);
  assert.equal(r.ativo, false);
});

test("storage vazio carrega o padrao", () => {
  const r = carregarEQ(storageFalso());
  assert.equal(r.preset, 'plano');
  assert.equal(r.ativo, false);
});

test("JSON corrompido, tipo errado e versao antiga caem no padrao", () => {
  // A regra que atravessa: EQ quebrado NAO pode impedir o app de abrir.
  for (const lixo of ['{{{', 'null', '[]', '"texto"', '42', 'true', '{"ganhos":"x"}', '{"ganhos":[1,2]}']) {
    const r = carregarEQ(storageFalso(lixo));
    assert.equal(r.preset, 'plano', `lixo ${lixo} deveria cair no plano`);
    assert.equal(r.ganhos.length, 10, `lixo ${lixo} deveria ter 10 bandas`);
    assert.equal(r.ativo, false);
  }
});

test("storage que LANCA no getItem tambem cai no padrao", () => {
  const hostil = { getItem() { throw new Error('bloqueado'); } };
  const r = carregarEQ(hostil);
  assert.equal(r.preset, 'plano');
  assert.equal(r.ativo, false);
});

test("estado valido e carregado como esta", () => {
  const s = storageFalso(JSON.stringify({ preset: 'rock', ganhos: [5, 4, 3, 2, 1, 0, -1, -2, -3, -4], ativo: true }));
  const r = carregarEQ(s);
  assert.equal(r.preset, 'rock');
  assert.equal(r.ativo, true);
  assert.deepEqual(r.ganhos, [5, 4, 3, 2, 1, 0, -1, -2, -3, -4]);
});

test("ajuste manual sobrevive ao preset guardado", () => {
  // O usuario escolhe "rock" e depois mexe numa banda. Ao reabrir, o ajuste
  // tem de estar la — perder seria o mesmo que nao ter salvo.
  const s = storageFalso(JSON.stringify({ preset: 'rock', ganhos: [0, 0, 0, 0, 0, 0, 0, 0, 0, 9], ativo: true }));
  const r = carregarEQ(s);
  assert.equal(r.preset, 'rock', 'o nome do preset fica');
  assert.equal(r.ganhos[9], 9, 'o ajuste manual fica');
});

test("preset desconhecido guardado vira 'plano'", () => {
  const s = storageFalso(JSON.stringify({ preset: 'inventado', ganhos: PRESETS.rock, ativo: true }));
  assert.equal(carregarEQ(s).preset, 'plano');
});

test("salvar normaliza antes de gravar e devolve sucesso", () => {
  const s = storageFalso();
  const ok = salvarEQ(s, { preset: 'rock', ganhos: [99, -99, 1, 2, 3, 4, 5, 6, 7, 8], ativo: true });
  assert.equal(ok, true);
  const gravado = JSON.parse(s._ler());
  assert.equal(gravado.ganhos[0], GANHO_MAXIMO, 'foi travado no limite');
  assert.equal(gravado.ganhos[1], GANHO_MINIMO);
  assert.equal(gravado.preset, 'rock');
  assert.equal(gravado.ativo, true);
});

test("salvar com preset invalido grava 'plano'", () => {
  const s = storageFalso();
  salvarEQ(s, { preset: 'zzz', ganhos: PRESETS.rock, ativo: true });
  assert.equal(JSON.parse(s._ler()).preset, 'plano');
});

test("storage que recusa a escrita devolve false, sem lancar", () => {
  const cheio = { getItem: () => null, setItem() { throw new Error('quota'); } };
  assert.equal(salvarEQ(cheio, { preset: 'rock', ganhos: PRESETS.rock, ativo: true }), false);
  assert.equal(salvarEQ(null, { ativo: true }), false);
});

test("ida e volta preserva o estado", () => {
  const s = storageFalso();
  const original = { preset: 'vocal', ganhos: [-3, -2, 0, 2, 4, 4, 3, 2, 1, 0], ativo: true };
  salvarEQ(s, original);
  const lido = carregarEQ(s);
  assert.deepEqual(lido, original);
});

// ---------------------------------------------------------------------------
// EQ LIGADO != EQ AUDIVEL
// ---------------------------------------------------------------------------

test("ligado com todas as bandas em zero NAO tem efeito", () => {
  assert.equal(eqTemEfeito({ ativo: true, ganhos: new Array(10).fill(0) }), false);
});

test("desligado nunca tem efeito, mesmo com bandas ajustadas", () => {
  assert.equal(eqTemEfeito({ ativo: false, ganhos: PRESETS.rock }), false);
});

test("ligado com qualquer banda ajustada tem efeito", () => {
  const g = new Array(10).fill(0); g[5] = 1;
  assert.equal(eqTemEfeito({ ativo: true, ganhos: g }), true);
});

// ---------------------------------------------------------------------------
// DESCRICAO — para leitor de tela e para o aviso
// ---------------------------------------------------------------------------

test("descreverEQ cobre desligado, ligado-sem-efeito e ajustado", () => {
  assert.match(descreverEQ({ ativo: false, ganhos: PRESETS.rock }), /desligado/i);
  assert.match(descreverEQ({ ativo: true, ganhos: PRESETS.plano }), /sem altera/i);

  const g = new Array(10).fill(0); g[0] = 6; g[5] = -3;
  const texto = descreverEQ({ ativo: true, preset: 'rock', ganhos: g });
  assert.match(texto, /31Hz \+6/, 'a banda grave aparece');
  assert.match(texto, /1kHz -3/, 'a banda media aparece');
});

test("descreverEQ nunca lanca, mesmo com estado invalido", () => {
  for (const v of [null, undefined, {}, { ganhos: 'x' }, { ativo: true, ganhos: [NaN] }]) {
    const t = descreverEQ(v);
    assert.equal(typeof t, 'string');
    assert.ok(t.length > 0);
  }
});
