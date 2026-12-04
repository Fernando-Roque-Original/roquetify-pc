// language: JavaScript
//
// A CAMADA DE COMPATIBILIDADE DO SPICETIFY — o contrato com o mundo de fora
// ---------------------------------------------------------------------------
// MEDIDO na varredura: **`spicetify-compat.js` nao tinha nenhuma funcao citada
// em teste** — e ele expoe **a API publica que uma extensao de terceiro usa**.
//
// > *Uma API publica sem teste e uma promessa sem testemunha.*
//
// ---------------------------------------------------------------------------
// O QUE A MEDICAO ENSINOU — QUATRO SUPOSICOES MINHAS QUE CAIRAM
// ---------------------------------------------------------------------------
// **1. "ela depende de `window`"** — ela PUBLICA em `window.Spicetify = api`.
//    O `window` e a publicacao, e nao a construcao.
//
// **2. "ela devolve a API"** — devolve `{ api, emit }`. **O app usa o `emit`;
//    o Spicetify usa o `api`.**
//
// **3. "o adaptador tem os metodos que eu imaginei"** — nao. MEDIDO: a camada
//    chama **22 metodos**, e os NOMES sao dela, e nao os do Spicetify.
//
// **4. "o progresso vem em segundos"** — MEDIDO:
//
//        getProgress:  () => Math.round(adapter.progress() * 1000)
//        getDuration:  () => Math.round(adapter.duration() * 1000)
//
//    **A camada converte segundos em milissegundos** — porque a API do
//    Spicetify trabalha em ms.
//
// ---------------------------------------------------------------------------
// A INTERFACE REAL, MEDIDA
// ---------------------------------------------------------------------------
//     Player         next · back · play · pause · togglePlay · seek
//                    getProgress · getProgressPercent · getDuration · isPlaying
//                    getVolume · setVolume · toggleHeart · playUri
//                    addEventListener · removeEventListener
//
//     LocalStorage   get · set · remove
//     History        push · replace · goBack · goForward
//
//     api            Player · LocalStorage · Platform{History, LibraryAPI, ...}
//                    Topbar · SVGIcons
//
// **O `History` mora sob `Platform`, e nao no topo.** E `back`, `toggleHeart`,
// `getProgress` **nao tem os nomes do Spicetify** — sao a traducao da camada.

import { test } from 'node:test';
import assert from 'node:assert/strict';

const janela = {};
const armazem = new Map();
globalThis.window = janela;
globalThis.localStorage = {
  getItem: (k) => (armazem.has(k) ? armazem.get(k) : null),
  setItem: (k, v) => armazem.set(k, String(v)),
  removeItem: (k) => armazem.delete(k),
};

const { createSpicetifyCompatibility } = await import('../src/spicetify-compat.js');

/** Os 22 metodos que a camada chama no adaptador — medidos no fonte. */
const METODOS = [
  'play', 'pause', 'togglePlay', 'next', 'previous', 'seek',
  'progress', 'duration', 'isPlaying', 'volume', 'setVolume',
  'toggleFavorite', 'playUri', 'currentTrack', 'navigate',
  'isFavoriteUri', 'addFavorites', 'removeFavorites',
  'addToQueue', 'removeFromQueue', 'notify', 'queueSnapshot',
];

function adaptador() {
  const chamadas = [];
  const a = { chamadas };
  for (const m of METODOS) a[m] = () => { chamadas.push(m); };
  a.progress = () => { chamadas.push('progress'); return 42; };
  a.duration = () => { chamadas.push('duration'); return 200; };
  a.isPlaying = () => true;
  a.volume = () => 0.5;
  a.currentTrack = () => ({ name: 'Teste', uri: 'x:1' });
  a.isFavoriteUri = () => false;
  a.queueSnapshot = () => ({ tracks: [] });
  return a;
}

test('a camada publica a API em `window.Spicetify`', () => {
  // =======================================================================
  // O CONTRATO COM O SPICETIFY
  // =======================================================================
  // **E assim que uma extensao de terceiro encontra a API.**
  const { api } = createSpicetifyCompatibility(adaptador());

  assert.equal(janela.Spicetify, api,
    'a camada nao publicou a API em `window.Spicetify` — uma extensao nao vai encontra-la');
});

test('a camada devolve as duas metades: `api` e `emit`', () => {
  const r = createSpicetifyCompatibility(adaptador());

  assert.ok(r.api, 'falta o `api`');
  assert.equal(typeof r.emit, 'function', 'falta o `emit` — o app depende dele em seis lugares');
});

test('a API publica tem Player, LocalStorage e Platform', () => {
  // **O `History` mora sob `Platform`.** A minha primeira versao procurava no
  // topo — e o teste acusou "falta o bloco History" sem ele faltar.
  const { api } = createSpicetifyCompatibility(adaptador());

  assert.ok(api.Player, 'falta o `Player`');
  assert.ok(api.LocalStorage, 'falta o `LocalStorage`');
  assert.ok(api.Platform, 'falta o `Platform` — e e ali que o `History` mora');
  assert.ok(api.Platform.History, 'falta o `History` dentro do `Platform`');
});

test('o `History` tem as quatro operacoes', () => {
  const { api } = createSpicetifyCompatibility(adaptador());
  const h = api.Platform.History;

  for (const op of ['push', 'replace', 'goBack', 'goForward']) {
    assert.equal(typeof h[op], 'function', `o \`History.${op}\` nao e uma funcao`);
  }
});

test('o `Player` delega ao adaptador — com os nomes DELE', () => {
  // =======================================================================
  // A TRADUCAO E O VALOR DA CAMADA
  // =======================================================================
  // **`back` chama `adapter.previous`**, `toggleHeart` chama
  // `adapter.toggleFavorite`. **Os nomes sao do Spicetify, e os metodos sao do
  // app** — e a camada e a ponte.
  const a = adaptador();
  const { api } = createSpicetifyCompatibility(a);

  api.Player.back();
  api.Player.toggleHeart();

  const acoes = a.chamadas.join(',');
  assert.match(acoes, /previous/,
    'o `Player.back` nao chamou `adapter.previous` — a traducao quebrou');
  assert.match(acoes, /toggleFavorite/,
    'o `Player.toggleHeart` nao chamou `adapter.toggleFavorite`');
});

test('o progresso e a duracao sao convertidos para MILISSEGUNDOS', () => {
  // =======================================================================
  // A CONVERSAO E O CONTRATO
  // =======================================================================
  // MEDIDO: `getProgress: () => Math.round(adapter.progress() * 1000)`.
  //
  // **O app trabalha em segundos; a API do Spicetify, em milissegundos.**
  // *Sem a conversao, uma faixa de 3 minutos apareceria com 180 ms.*
  const { api } = createSpicetifyCompatibility(adaptador());

  assert.equal(api.Player.getProgress(), 42000,
    'o `getProgress` nao converteu para milissegundos — 42s virou 42ms');
  assert.equal(api.Player.getDuration(), 200000,
    'o `getDuration` nao converteu para milissegundos');
});

test('o `getProgressPercent` devolve a fracao, e nao o tempo', () => {
  // 42 de 200 = 0,21. **Um percentual entre 0 e 1** — e nao 21 nem "21%".
  const { api } = createSpicetifyCompatibility(adaptador());

  assert.equal(api.Player.getProgressPercent(), 0.21,
    'o `getProgressPercent` nao devolveu a fracao');
});

test('o `LocalStorage` usa o prefixo da extensao', () => {
  // =======================================================================
  // O PREFIXO E O QUE SEPARA A EXTENSAO DO APP
  // =======================================================================
  // O codigo declara `roquetify:extension:`. **Sem ele, uma extensao escreveria
  // no espaco de nomes do app** — e poderia sobrescrever uma playlist.
  armazem.clear();
  const { api } = createSpicetifyCompatibility(adaptador());

  api.LocalStorage.set('teste', 'valor');

  const chaves = [...armazem.keys()];
  assert.ok(chaves.length > 0, 'o `LocalStorage.set` nao escreveu nada');
  assert.ok(chaves.every((k) => k.startsWith('roquetify:extension:')),
    'a extensao escreveria no espaco de nomes do app');
});

test('o `emit` nao quebra ao despachar', () => {
  const { emit } = createSpicetifyCompatibility(adaptador());

  assert.doesNotThrow(() => emit('queue_update', { tracks: [] }),
    'o `emit` quebrou ao despachar um evento');
});

test('a camada nao quebra com um adaptador vazio', () => {
  // **Se a camada exigir um metodo que o adaptador nao tem, ela quebra o app
  // inteiro ao carregar.** Criar com um adaptador vazio tem de funcionar.
  assert.doesNotThrow(() => createSpicetifyCompatibility({}),
    'a camada quebra ao ser criada com um adaptador incompleto — e o app inteiro cai junto');
});

test('o app FORNECE os 22 metodos que a camada chama', async () => {
  // =======================================================================
  // A INTERFACE, NOS DOIS LADOS
  // =======================================================================
  // **Se a camada chamar um metodo que o app nao fornece, a extensao quebra em
  // tempo de execucao** — e nao aqui.
  //
  // MEDIDO: o adaptador do app usa **a forma curta** em dois deles —
  // `queueSnapshot,` e `notify,` — e a minha primeira versao do regex exigia
  // `:` ou `(`. *Uma propriedade escrita na forma curta nao casa um padrao que
  // pede dois-pontos.*
  const { readFile } = await import('node:fs/promises');
  const { join, dirname, resolve } = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

  const app = await readFile(join(APP, 'src', 'app.js'), 'utf8');
  const i = app.indexOf('createSpicetifyCompatibility({');
  const trecho = app.slice(i, app.indexOf('\n});', i));

  // =======================================================================
  // A ULTIMA PROPRIEDADE NAO TEM VIRGULA
  // =======================================================================
  // A forma curta e `nome,` — **mas a ULTIMA propriedade de um objeto nao leva
  // virgula.** MEDIDO: o adaptador termina com
  //
  //     queueSnapshot,
  //     notify
  //
  // **O `notify` nao tem virgula, e o meu padrao exigia uma.**
  //
  // > *A ultima propriedade nao tem virgula — e um padrao que a exige nao a ve.*
  //
  // As tres formas, agora:
  //     `nome: ...`     forma longa
  //     `nome(...)`     forma de metodo
  //     `nome`          forma curta — com ou sem virgula
  const fornece = new Set([
    ...[...trecho.matchAll(/(\w+)\s*[:(]/g)].map((m) => m[1]),
    ...[...trecho.matchAll(/^\s{2,6}(\w+)\s*,?$/gm)].map((m) => m[1]),
  ]);

  const naoFornecidos = METODOS.filter((m) => !fornece.has(m));
  assert.deepEqual(naoFornecidos, [],
    'o app nao fornece: ' + naoFornecidos.join(', ') + ' — a extensao quebra em tempo de execucao');
});
