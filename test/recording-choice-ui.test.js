// language: JavaScript
//
// A ESCOLHA DA GRAVACAO — o `update` testado com um DOM minimo
// ---------------------------------------------------------------------------
// Era **o ultimo dos 52 modulos sem nenhuma funcao citada em teste**.
//
// E ele parecia exigir o navegador inteiro: usa **9 elementos do DOM** e chama
// `fetch`. Mas medindo, ele tem **duas partes separaveis:**
//
//     update()   le `getTrack()`, habilita/desabilita os botoes   -> SEM fetch
//     open()     chama `/api/music-candidates`                     -> com fetch
//
// E o **`update` esta no retorno publico** (`return { cancel, update }`).
//
// > *Um modulo que depende do DOM nao e um modulo que exige um navegador — e um
// > modulo que exige os ELEMENTOS.*
//
// ---------------------------------------------------------------------------
// A REGRA DO `update`, LEVE E VERIFICAVEL
// ---------------------------------------------------------------------------
//     button.disabled = !track?.name || !track?.creator
//                       || track.isLive
//                       || track.playbackType === 'spotify-embed';
//
// **Quatro condicoes, e cada uma tem um motivo:**
//
//   - **sem nome ou sem artista** — nao ha o que buscar
//   - **`isLive`** — radio ao vivo nao tem "gravacao" a escolher
//   - **`spotify-embed`** — o embed nao da a gravacao; so a previa
//
// **O botao certo e o `disabled`, e nao o `hidden`:** o usuario ve que a acao
// existe e nao esta disponivel.

import { test } from 'node:test';
import assert from 'node:assert/strict';

// ===========================================================================
// O DOM MINIMO — so os elementos que o modulo pega
// ===========================================================================
// **Nao e um navegador: sao 9 objetos com as propriedades que o modulo usa.**
// Um stub que fornece mais que isso esconderia dependencias.
const ELEMENTOS = [
  'recording-dialog', 'recording-choose', 'recording-choose-mobile',
  'recording-results', 'recording-status', 'recording-reset',
  'source-dialog', 'recording-track', 'recording-close',
];

function domMinimo() {
  const nos = new Map();
  for (const id of ELEMENTOS) {
    nos.set(id, {
      id,
      disabled: false,
      open: false,
      hidden: false,
      textContent: '',
      dataset: {},
      children: [],
      addEventListener: () => {},
      append: () => {},
      replaceChildren: () => {},
      querySelector: () => null,
      close: () => { nos.get(id).open = false; },
      showModal: () => { nos.get(id).open = true; },
      classList: { add: () => {}, remove: () => {}, contains: () => false },
    });
  }
  return nos;
}

const nos = domMinimo();
globalThis.document = {
  getElementById: (id) => nos.get(id) ?? null,
  createElement: () => ({
    style: {}, dataset: {}, classList: { add: () => {} },
    append: () => {}, addEventListener: () => {}, setAttribute: () => {},
  }),
};

const { setupRecordingChoice } = await import('../src/recording-choice-ui.mjs');

/** Um setup com tudo falso, e a faixa que o teste quiser. */
function comFaixa(track) {
  const avisos = [];
  const escolhas = [];
  const setup = setupRecordingChoice({
    getTrack: () => track,
    getChoice: () => null,
    choose: (c) => escolhas.push(c),
    reset: () => {},
    notify: (m) => avisos.push(m),
  });
  return { setup, avisos, escolhas };
}

test('o setup devolve `cancel` e `update`', () => {
  const { setup } = comFaixa(null);
  assert.equal(typeof setup?.cancel, 'function', 'falta o `cancel`');
  assert.equal(typeof setup?.update, 'function', 'falta o `update`');
});

test('sem faixa, os botoes ficam DESABILITADOS', () => {
  const { setup } = comFaixa(null);
  nos.get('recording-choose').disabled = false;
  nos.get('recording-choose-mobile').disabled = false;

  setup.update();

  assert.equal(nos.get('recording-choose').disabled, true,
    'sem faixa, o botao de escolher gravacao ficou ativo');
  assert.equal(nos.get('recording-choose-mobile').disabled, true,
    'o botao do celular nao acompanhou o do desktop');
});

test('com faixa completa, os botoes ficam HABILITADOS', () => {
  // O caso normal: nome, artista, e audio.
  const { setup } = comFaixa({
    name: 'Blinding Lights', creator: 'The Weeknd', playbackType: 'audio',
  });
  nos.get('recording-choose').disabled = true;
  nos.get('recording-choose-mobile').disabled = true;

  setup.update();

  assert.equal(nos.get('recording-choose').disabled, false,
    'com faixa completa, o botao devia estar ativo');
  assert.equal(nos.get('recording-choose-mobile').disabled, false,
    'o botao do celular nao acompanhou');
});

test('as QUATRO condicoes que desabilitam', () => {
  // =======================================================================
  // CADA CONDICAO TEM UM MOTIVO
  // =======================================================================
  // **Sem nome ou sem artista** — nao ha o que buscar.
  // **`isLive`** — radio ao vivo nao tem gravacao a escolher.
  // **`spotify-embed`** — o embed da so a previa, e nao a gravacao.
  const casos = [
    { faixa: { creator: 'A', playbackType: 'audio' }, porque: 'sem nome' },
    { faixa: { name: 'X', playbackType: 'audio' }, porque: 'sem artista' },
    { faixa: { name: 'X', creator: 'A', isLive: true }, porque: 'radio ao vivo' },
    { faixa: { name: 'X', creator: 'A', playbackType: 'spotify-embed' }, porque: 'spotify embed' },
  ];

  for (const { faixa, porque } of casos) {
    const { setup } = comFaixa(faixa);
    nos.get('recording-choose').disabled = false;
    setup.update();

    assert.equal(nos.get('recording-choose').disabled, true,
      `o botao devia estar desabilitado com ${porque}`);
  }
});

test('o botao usa `disabled`, e nao `hidden`', () => {
  // =======================================================================
  // A DIFERENCA ENTRE ESCONDER E DESABILITAR
  // =======================================================================
  // **Um botao escondido e um botao que o usuario nao sabe que existe.** Um
  // botao desabilitado **diz que a acao existe e nao esta disponivel.**
  //
  // E o modulo escolhe `disabled` — *e o proprio codigo do app usa essa regra
  // noutro lugar: "uma seta que nao faz nada parece defeito".*
  const { setup } = comFaixa(null);
  nos.get('recording-choose').hidden = false;
  setup.update();

  assert.equal(nos.get('recording-choose').hidden, false,
    'o modulo escondeu o botao em vez de desabilita-lo — o usuario nao vai saber que a acao existe');
});

test('o `cancel` nao quebra com o dialogo fechado', () => {
  // **O cancelar e chamado em varios caminhos** — inclusive quando nada esta
  // aberto. Um `cancel()` que quebra ali vira um erro de console a cada troca
  // de faixa.
  const { setup } = comFaixa(null);
  assert.doesNotThrow(() => setup.cancel(),
    'o `cancel` quebrou com o dialogo ja fechado');
});

test('o modulo pega os elementos por ID — e nao por classe', async () => {
  // =======================================================================
  // O CONTRATO COM O HTML
  // =======================================================================
  // **Se alguem trocar os IDs no `index.html`, o modulo devolve `null` nos
  // elementos** — e o `update` quebra na primeira faixa.
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const html = await readFile(join(APP, 'index.html'), 'utf8');

  const faltando = ELEMENTOS.filter((id) => !html.includes(`id="${id}"`));

  assert.deepEqual(faltando, [],
    `elemento(s) que o modulo procura e o HTML nao tem: ${faltando.join(', ')} — o \`update\` quebra na primeira faixa`);
});
