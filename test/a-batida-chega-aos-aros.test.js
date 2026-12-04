// ===========================================================================
// 2026-10-26 — A BATIDA: *o detetor distingue um ATAQUE de um SUSTIDO?*
// ===========================================================================
// ***O `#1560`, e o pedido literal do operador:***
//
// > ### ***"ao ter as batidas da musica os aros externos do modo onda circular
// > ### batessem tambem, atualmente eles sao estaticos"***
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE PROVA — *e o que ele NAO prova*
// ---------------------------------------------------------------------------
// ***Ele NAO prova que o limiar esta' calibrado para a musica do operador.***
// *Isso exige som a passar, e a sonda `sondas/_o-flux-espectral-real.py`
// e' quem o mede — *com a musica a tocar, que e' a unica condicao em que um
// limiar se pode calibrar.*
//
// ***O que ele PROVA e' a unica coisa que se pode provar sem audio:*** *que o
// detetor SEPARA os dois casos que a pesquisa diz que ele tem de separar.*
//
//     um ATAQUE ......... sobe de repente -> **tem de disparar**
//     um SUSTIDO ........ sobe devagar, e fica -> **NAO pode disparar sempre**
//
// > ***"E' a diferenca entre o `bater` (os graves) e a `batida` (o fluxo):***
// > ***um baixo sustentado da' `bater` alto durante 4 segundos; uma batida***
// > ***dura 80 ms. Se o detetor nao separa os dois, ele nao e' um detetor***
// > ***de batida — e' um segundo medidor de volume."***
// ===========================================================================

import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  criarDetetorDeBatida,
  BATIDA_PISO,
  BATIDA_CAI_S,
} from '../src/visualizador.mjs';

/** *Um quadro de silencio.* */
const SILENCIO = () => new Uint8Array(48);

/**
 * **Um quadro de espectro** — *as primeiras `baixas` bandas a `nivel`.*
 *
 * *E' o minimo que se parece com musica: graves altos, agudos baixos.*
 */
function espectro(nivel, baixas = 4) {
  const b = new Uint8Array(48);
  for (let i = 0; i < baixas; i++) b[i] = nivel;
  return b;
}

// ===========================================================================
// 1. O ATAQUE DISPARA
// ===========================================================================

test('um ataque dispara a batida', () => {
  const d = criarDetetorDeBatida();
  const dt = 1 / 30;

  // *30 quadros de silencio, para o limiar assentar no piso.*
  for (let i = 0; i < 30; i++) d.atualizar(SILENCIO(), dt);
  assert.equal(d.pico, 0, 'no silencio nao ha batida nenhuma');

  // ***O ATAQUE: *de golpe, de 0 para 200.***
  const pico = d.atualizar(espectro(200), dt);
  assert.equal(pico, 1, 'o ataque tem de dar pico 1: e o instante da batida');
  assert.equal(d.batidas, 1);
});

// ===========================================================================
// 2. UM SUSTIDO NAO DISPARA PARA SEMPRE  <- *o teste que importa*
// ===========================================================================

test('um som sustentado nao dispara batidas repetidas', () => {
  const d = criarDetetorDeBatida();
  const dt = 1 / 30;

  for (let i = 0; i < 30; i++) d.atualizar(SILENCIO(), dt);

  // ***O ATAQUE.***
  d.atualizar(espectro(200), dt);
  const depoisDoAtaque = d.batidas;

  // ***E AGORA O SUSTIDO:*** *200 quadros do MESMO espectro — 6,6 segundos de
  // um baixo a segurar-se.* *O fluxo e' ZERO em todos eles: nao ha' subida
  // nenhuma. Logo nao pode haver batida nenhuma.*
  for (let i = 0; i < 200; i++) d.atualizar(espectro(200), dt);

  assert.equal(
    d.batidas, depoisDoAtaque,
    'um espectro CONSTANTE tem fluxo zero — nao pode disparar',
  );
  assert.equal(d.pico, 0, 'e o pico tem de ter caido a zero');
});

// ===========================================================================
// 3. ISSO E' O QUE SEPARA O DETETOR DO `bater`
// ===========================================================================

test('o fluxo separa o ataque do sustido — o `bater` nao separaria', () => {
  const d = criarDetetorDeBatida();
  const dt = 1 / 30;

  for (let i = 0; i < 30; i++) d.atualizar(SILENCIO(), dt);

  // *O ataque.*
  d.atualizar(espectro(200), dt);

  // ***A PROVA:*** *o `bater` — a media das bandas 0-3 — e' **200 nos dois
  // casos**: no ataque e no sustido. *Ele nao distingue.*
  const quadroSustido = espectro(200);
  const graves = (quadroSustido[0] + quadroSustido[1] + quadroSustido[2] + quadroSustido[3]) / 4;
  assert.equal(graves, 200, 'o `bater` esta em 200, alto, durante todo o sustido');

  // *E o detetor, no mesmo instante, esta' em zero.*
  for (let i = 0; i < 60; i++) d.atualizar(quadroSustido, dt);
  assert.equal(
    d.pico, 0,
    '***o mesmo instante em que o `bater` esta\' no maximo, a `batida` esta\' em zero***',
  );
});

// ===========================================================================
// 4. O PICO CAI — *uma batida e' um instante, nao um estado*
// ===========================================================================

test('o pico da batida cai, em vez de ficar preso em 1', () => {
  const d = criarDetetorDeBatida();
  const dt = 1 / 30;

  for (let i = 0; i < 30; i++) d.atualizar(SILENCIO(), dt);
  d.atualizar(espectro(200), dt);
  assert.equal(d.pico, 1);

  // *O tempo de queda e' `BATIDA_CAI_S`.*
  const quadrosParaCair = Math.ceil(BATIDA_CAI_S / dt);
  let pico = 1;
  for (let i = 0; i < quadrosParaCair; i++) {
    pico = d.atualizar(espectro(200), dt);
  }
  assert.equal(pico, 0, `o pico tem de ser 0 depois de ${quadrosParaCair} quadros`);
});

// ===========================================================================
// 5. O PISO *— e a razao de ele existir*
// ===========================================================================

test('o piso impede que o ruido de fundo dispare', () => {
  const d = criarDetetorDeBatida();
  const dt = 1 / 30;

  // ***UM SINAL FRACO E INSTAVEL*** — *o tipo de ruido que um limiar puramente
  // relativo (media x fator) leria como batida, porque a media tambem e' fraca.*
  for (let i = 0; i < 60; i++) {
    const b = new Uint8Array(48);
    // *Uma oscilacao de 1 a 2 niveis — *ruido de fundo.*
    b[0] = i % 2 ? 1 : 2;
    d.atualizar(b, dt);
  }
  assert.equal(
    d.batidas, 0,
    'uma oscilacao de 1 nivel esta\' abaixo do piso e nao e\' musica',
  );
  assert.ok(BATIDA_PISO > 1, 'e o piso tem de ser maior que o ruido');
});

// ===========================================================================
// 6. ZERAR ESQUECE O ESPECTRO ANTERIOR
// ===========================================================================

test('zerar esquece o espectro anterior — a proxima musica nao herda o da anterior', () => {
  const d = criarDetetorDeBatida();
  const dt = 1 / 30;

  // *Uma faixa alta.*
  for (let i = 0; i < 60; i++) d.atualizar(espectro(255), dt);

  // ***A TROCA DE FAIXA.*** *Sem o `zerar`, a primeira leitura da faixa nova
  // seria comparada com a ultima da antiga — *e daria um pico falso.*
  d.zerar();

  // *A faixa nova começa baixa. **Se ele herdasse o espectro antigo**, a
  // PRIMEIRA leitura seria lida como uma QUEDA (fluxo zero, sem pico) — e o
  // defeito apareceria no sentido oposto: a subida seguinte pareceria enorme.*
  const primeiro = d.atualizar(espectro(20), dt);
  assert.equal(primeiro, 0, 'o primeiro quadro e\' so\' a semente do espelho');
  assert.equal(d.batidas, 0);
  assert.equal(d.media, 0, 'e a media movel comeca do zero tambem');
});
