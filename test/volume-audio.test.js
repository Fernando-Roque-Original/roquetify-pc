// Os testes do adaptador de volume.
//
// ===========================================================================
// O DEFEITO QUE ESTES TESTES PEGAM — e ele ja existe no app, latente
// ===========================================================================
// `src/app.js` faz `youtubePlayer?.setVolume?.(Math.round(audio.volume * 100))`
// em QUATRO lugares (L2453, L2475, L3081, L3489, L3496). Se alguem mudar o
// volume por um caminho que esqueca um deles, o player do YouTube fica
// **dessincronizado** — e o usuario ouve dois volumes diferentes conforme a
// faixa toca pelo YT ou por outra fonte.
//
// Aqui os dois sao um destino indivisivel, e estes testes travam isso.
import test from 'node:test';
import assert from 'node:assert/strict';
import { destinosDeVolume, lerVolumeDe } from '../src/volume-audio.mjs';
import { criarDonoDeVolume, ganhoDoSlider } from '../src/volume.mjs';

/** Um `<audio>` falso, com a mesma superficie que o adaptador usa. */
function audioFalso(inicial = 0.8) {
  return { volume: inicial };
}

const perto = (a, b) => Math.abs(a - b) < 1e-9;

// ---------------------------------------------------------------------------
// O `<audio>` como destino
// ---------------------------------------------------------------------------
test('o `<audio>` recebe o volume na escala 0..1, sem conversao', () => {
  const audio = audioFalso();
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  for (const d of destinosDeVolume({ audio })) dono.registrar(d);

  dono.definir(0.42);
  assert.ok(perto(audio.volume, 0.42), 'a escala do elemento e 0..1');
});

test('registrar o destino ja aplica o valor inicial no `<audio>`', () => {
  // Sem isto, um `<audio>` que entra depois (uma troca de elemento) ficaria
  // com o volume nativo (1) ate a proxima mudanca do usuario.
  const audio = audioFalso(1);
  const dono = criarDonoDeVolume({ iniciais: 0.3 });
  for (const d of destinosDeVolume({ audio })) dono.registrar(d);

  assert.ok(perto(audio.volume, 0.3), 'o valor inicial chegou na hora');
});

// ---------------------------------------------------------------------------
// O player do YouTube — a conversao de escala, num lugar so
// ---------------------------------------------------------------------------
test('o player do YouTube recebe a escala 0..100, nao 0..1', () => {
  // O `setVolume` da IFrame API usa 0..100. Passar 0..1 deixaria o player
  // praticamente mudo — e o defeito apareceria so nas faixas do YouTube.
  const recebidos = [];
  const audio = audioFalso();
  const dono = criarDonoDeVolume({ iniciais: 0.8 });
  for (const d of destinosDeVolume({ audio, getYoutubePlayer: () => ({ setVolume: (v) => recebidos.push(v) }) })) {
    dono.registrar(d);
  }

  assert.deepEqual(recebidos, [80], '0,8 virou 80');
  dono.definir(0.5);
  assert.deepEqual(recebidos, [80, 50], 'e acompanha as mudancas');
});

test('o arredondamento do YouTube usa a mesma regra do app (Math.round)', () => {
  // `app.js:2453` ja faz `Math.round(audio.volume * 100)`. Mudar a regra aqui
  // mudaria o comportamento — 0,805 daria 80 antes e 81 depois.
  const recebidos = [];
  const dono = criarDonoDeVolume({ iniciais: 0.805 });
  for (const d of destinosDeVolume({ getYoutubePlayer: () => ({ setVolume: (v) => recebidos.push(v) }) })) {
    dono.registrar(d);
  }
  assert.deepEqual(recebidos, [81], '0,805 arredonda para 81, como o app ja fazia');
});

test('um player do YouTube ausente nao impede o `<audio>` de receber', () => {
  // O caso mais comum: a faixa nao e do YouTube, e `youtubePlayer` e null.
  // Se isso lancasse, o `<audio>` ficaria no volume antigo — SILENCIO relativo.
  const audio = audioFalso();
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  for (const d of destinosDeVolume({ audio, getYoutubePlayer: () => null })) dono.registrar(d);

  assert.doesNotThrow(() => dono.definir(0.7));
  assert.ok(perto(audio.volume, 0.7), 'o audio recebeu, mesmo sem player do YT');
});

test('um player do YouTube que ainda nao subiu tambem e tratado como ausente', () => {
  // O player e criado sob demanda. Entre a criacao e a primeira faixa, ele
  // existe como objeto mas sem `setVolume`.
  const audio = audioFalso();
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  for (const d of destinosDeVolume({ audio, getYoutubePlayer: () => ({}) })) dono.registrar(d);

  assert.doesNotThrow(() => dono.definir(0.6));
  assert.ok(perto(audio.volume, 0.6));
});

test('um player que LANCA nao derruba o `<audio>`', () => {
  // O sintoma de falhar aqui e SILENCIO. Um player num estado estranho nao
  // pode impedir o elemento de receber o volume.
  const audio = audioFalso();
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  const destinos = destinosDeVolume({
    audio,
    getYoutubePlayer: () => ({ setVolume: () => { throw new Error('player quebrado'); } }),
  });
  for (const d of destinos) dono.registrar(d);

  assert.doesNotThrow(() => dono.definir(0.9));
  assert.ok(perto(audio.volume, 0.9), 'o audio recebeu, apesar do player quebrado');
});

// ---------------------------------------------------------------------------
// O caso que MOTIVA o adaptador: os dois juntos, sempre
// ---------------------------------------------------------------------------
test('audio e YouTube recebem SEMPRE juntos — nao ha caminho que atualize so um', () => {
  // ESTE E O TESTE QUE JUSTIFICA O MODULO. No app de hoje, quatro lugares
  // escrevem nos dois e um erro de manutencao em qualquer um deles dessincroniza.
  // Com um destino por fonte registrados no mesmo dono, e impossivel separar.
  const audio = audioFalso();
  const recebidos = [];
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  for (const d of destinosDeVolume({
    audio,
    getYoutubePlayer: () => ({ setVolume: (v) => recebidos.push(v) }),
  })) dono.registrar(d);

  const passos = [0.1, 0.25, 0.5, 0.75, 1];
  for (const p of passos) dono.definir(p);

  assert.equal(recebidos.length, passos.length + 1, 'o YT recebeu o inicial e todos os passos');
  for (let i = 0; i < passos.length; i += 1) {
    const esperadoYt = Math.round(passos[i] * 100);
    assert.equal(recebidos[i + 1], esperadoYt, `passo ${i}: o YT acompanhou`);
  }
  assert.ok(perto(audio.volume, 1), 'e o audio terminou no ultimo valor');
});

// ---------------------------------------------------------------------------
// Sem argumentos — o adaptador nao pode quebrar
// ---------------------------------------------------------------------------
test('sem audio e sem player, o adaptador nao cria destino e nao lanca', () => {
  assert.doesNotThrow(() => destinosDeVolume({}));
  assert.doesNotThrow(() => destinosDeVolume());
  assert.deepEqual(destinosDeVolume({}), [], 'sem nada para aplicar, nenhum destino');

  // E um dono com zero destinos e valido: o volume existe, so nao ha onde
  // escrever ainda. Nao pode lancar.
  const dono = criarDonoDeVolume({ iniciais: 0.5 });
  assert.doesNotThrow(() => dono.definir(0.9));
  assert.equal(dono.valor, 0.9, 'o valor foi guardado assim mesmo');
});

// ---------------------------------------------------------------------------
// A leitura
// ---------------------------------------------------------------------------
test('lerVolumeDe prefere o dono, e cai no audio quando nao ha dono', () => {
  // Depois do Web Audio, `audio.volume` deixa de refletir a realidade. Quando
  // o dono existe, ele e a verdade.
  const audio = audioFalso(0.2);
  const dono = criarDonoDeVolume({ iniciais: 0.7 });

  assert.equal(lerVolumeDe(audio, dono), 0.7, 'com dono, o dono manda');
  assert.equal(lerVolumeDe(audio, null), 0.2, 'sem dono, o audio e a referencia');
});

test('lerVolumeDe nao devolve NaN com entrada ruim', () => {
  // NaN chegando no slider o deixa inerte e sem erro visivel.
  assert.equal(lerVolumeDe(null, null), 0, 'sem nada, zero — nao NaN');
  assert.equal(lerVolumeDe({ volume: NaN }, null), 0, 'volume NaN nao passa');
  assert.equal(lerVolumeDe({ volume: 'abc' }, null), 0, 'texto tambem nao');
  assert.equal(lerVolumeDe(null, { valor: NaN }), 0, 'dono com valor NaN nao passa');
});

// ---------------------------------------------------------------------------
// A integracao completa: dono + adaptador + a curva
// ---------------------------------------------------------------------------
test('a cadeia completa: slider -> dono -> audio com a escala nativa', () => {
  const audio = audioFalso();
  const recebidos = [];
  const dono = criarDonoDeVolume({ iniciais: 0.8 });
  for (const d of destinosDeVolume({
    audio,
    getYoutubePlayer: () => ({ setVolume: (v) => recebidos.push(v) }),
  })) dono.registrar(d);

  // O que as teclas + e - fazem: `ajustar(0.05)`.
  dono.ajustar(-0.05);
  assert.ok(perto(audio.volume, 0.75), 'o audio recebeu 0,75 na escala dele');
  assert.equal(recebidos[recebidos.length - 1], 75, 'e o YT recebeu 75 na escala dele');

  // E o ganho percebido segue a curva de 60 dB, nao o valor cru.
  assert.ok(perto(dono.ganho, ganhoDoSlider(0.75)), 'o ganho e o da curva');
  assert.ok(dono.ganho < 0.75, 'e NAO e o valor do slider — a curva nao e linear');
});
