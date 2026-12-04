// language: JavaScript
//
// A GALERIA DE VISUAIS — o modelo do Spicetify, e o catalogo local
// ---------------------------------------------------------------------------
// O `spicetify/marketplace` monta a galeria assim:
//
//     1. busca repositorios no GitHub
//     2. baixa o `manifest.json` de cada um
//     3. valida com o `manifestSchema` (zod)
//     4. o card mostra `preview`, `name`, `authors`, `tags`
//
// **O cofre ja decidiu o que NAO trazer:** *"Nao importar marketplace de JS
// remoto. Para nós, começar com presets declarativos locais."*
//
// **O modelo e o mesmo. A origem e outra:**
//
//     o catalogo deles .... busca no GitHub
//     o nosso ............ os visuais que voce guardou
//
// > *Roubar o modelo, e nao o catalogo.*
//
// ---------------------------------------------------------------------------
// E A GUARDA QUE DEFINE ESTA GALERIA
// ---------------------------------------------------------------------------
// **Nao ha rede.** Sem `fetch`, sem `http`, sem imagem remota.
//
// *Uma galeria que busca na internet e uma galeria que conta para quem a hospeda
// o que voce escolheu.*

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CHAVE_DOS_VISUAIS, lerVisuais, gravarVisuais, guardarVisual, removerVisual, visuaisProntos,
} from '../src/galeria-de-visuais.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Um `localStorage` de mentira que pode RECUSAR a escrita. */
function armazemFalso({ recusar = false } = {}) {
  const dados = new Map();
  return {
    dados,
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => {
      if (recusar) { const e = new Error('cheio'); e.name = 'QuotaExceededError'; throw e; }
      dados.set(k, String(v));
    },
  };
}

const PRESET = (nome, theme = 'dark') => ({
  formato: 1, nome, aparencia: { theme, accent: 'green', density: 'comfortable' }, tags: [],
});

test('a galeria NAO usa a rede — nem `fetch`, nem URL', async () => {
  // =======================================================================
  // ESTA E A GUARDA
  // =======================================================================
  // **Uma galeria que busca na internet conta para quem a hospeda o que voce
  // escolheu.** A decisao foi um catalogo LOCAL.
  const fonte = await readFile(join(APP, 'src', 'galeria-de-visuais.mjs'), 'utf8');
  const semComentarios = fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

  for (const proibido of ['fetch(', 'http://', 'https://', 'XMLHttpRequest', 'new Image']) {
    assert.ok(!semComentarios.includes(proibido),
      `o modulo usa \`${proibido}\` — a galeria e local`);
  }
});

test('a galeria vazia e um estado VALIDO', () => {
  // **O app quebrado nao e um estado valido.** Um `localStorage` vazio, nulo ou
  // corrompido vira lista vazia — e nunca uma excecao.
  const vazio = armazemFalso();
  assert.deepEqual(lerVisuais(vazio), []);

  const corrompido = armazemFalso();
  corrompido.dados.set(CHAVE_DOS_VISUAIS, '{ isso não é json');
  assert.deepEqual(lerVisuais(corrompido), [], 'o JSON corrompido derrubou a leitura');

  const naoLista = armazemFalso();
  naoLista.dados.set(CHAVE_DOS_VISUAIS, '{"nao":"é lista"}');
  assert.deepEqual(lerVisuais(naoLista), []);

  // **A forma guardada e o PRESET direto.** Uma entrada sem `nome` e lixo.
  const comLixo = armazemFalso();
  comLixo.dados.set(CHAVE_DOS_VISUAIS, JSON.stringify([null, {}, { nada: 1 }, PRESET('Bom')]));
  assert.equal(lerVisuais(comLixo).length, 1, 'as entradas sem nome nao foram descartadas');
  assert.equal(lerVisuais(comLixo)[0].nome, 'Bom');
});

test('guardar e ler devolve o mesmo visual', () => {
  const a = armazemFalso();
  const r = guardarVisual(a, PRESET('Meu escuro', 'midnight'));
  assert.ok(r.ok);
  assert.equal(r.substituiu, false);

  const lidos = lerVisuais(a);
  assert.equal(lidos.length, 1);
  assert.equal(lidos[0].nome, 'Meu escuro');
  assert.equal(lidos[0].aparencia.theme, 'midnight');
});

test('O NOME E A IDENTIDADE — guardar o mesmo nome substitui', () => {
  // =======================================================================
  // E UMA LISTA DE ESCOLHAS, E NAO UM HISTORICO
  // =======================================================================
  // Guardar dois "Meu visual" deixaria o usuario sem saber **qual** ele esta
  // aplicando.
  const a = armazemFalso();
  guardarVisual(a, PRESET('Meu visual', 'dark'));
  const r = guardarVisual(a, PRESET('meu VISUAL', 'soft'));

  assert.equal(r.substituiu, true, 'o mesmo nome (com outra caixa) criou uma copia');
  assert.equal(lerVisuais(a).length, 1, 'ficaram dois visuais com o mesmo nome');
  assert.equal(lerVisuais(a)[0].aparencia.theme, 'soft', 'a versao antiga venceu');
});

test('o mais novo entra NA FRENTE', () => {
  const a = armazemFalso();
  guardarVisual(a, PRESET('Primeiro'));
  guardarVisual(a, PRESET('Segundo'));
  guardarVisual(a, PRESET('Terceiro'));
  assert.deepEqual(lerVisuais(a).map((v) => v.nome), ['Terceiro', 'Segundo', 'Primeiro']);
});

test('remover tira o visual certo, e so ele', () => {
  const a = armazemFalso();
  guardarVisual(a, PRESET('A'));
  guardarVisual(a, PRESET('B'));
  guardarVisual(a, PRESET('C'));

  const r = removerVisual(a, 'B');
  assert.ok(r.ok);
  assert.deepEqual(lerVisuais(a).map((v) => v.nome), ['C', 'A']);
  // Remover o que nao existe nao quebra.
  assert.ok(removerVisual(a, 'NaoExiste').ok);
  assert.equal(lerVisuais(a).length, 2);
});

test('o armazenamento que RECUSA vira `false`, e nao excecao', () => {
  // **O usuario merece um aviso, e nao uma tela quebrada.** Um `localStorage`
  // cheio (`QuotaExceededError`) e um estado previsivel.
  const cheio = armazemFalso({ recusar: true });
  assert.equal(gravarVisuais(cheio, [PRESET('X')]), false);

  const r = guardarVisual(cheio, PRESET('X'));
  assert.equal(r.ok, false, 'a recusa do armazenamento nao chegou a quem chama');
  assert.equal(r.visuais.length, 1, 'o visual nem chegou a ser montado');
});

test('ha um TETO de visuais — a galeria nao vira um arquivo', () => {
  const a = armazemFalso();
  for (let i = 0; i < 70; i += 1) guardarVisual(a, PRESET(`Visual ${i}`));
  assert.ok(lerVisuais(a).length <= 60, `a galeria guardou ${lerVisuais(a).length} visuais`);
  // E o mais novo continua na frente.
  assert.equal(lerVisuais(a)[0].nome, 'Visual 69');
});

test('os QUATRO temas do app aparecem como visuais prontos', () => {
  // **Eles nao ficam guardados:** sao derivados. *Guardar uma copia criaria duas
  // verdades sobre o mesmo tema.*
  const n = (x) => x;
  const prontos = visuaisProntos(n);

  assert.equal(prontos.length, 4);
  assert.deepEqual(prontos.map((p) => p.aparencia.theme), ['dark', 'black', 'midnight', 'soft']);
  assert.deepEqual(prontos.map((p) => p.nome), ['Escuro', 'Preto puro', 'Azul noturno', 'Painel suave']);
  // Todos com autor e descricao — o card precisa dos dois.
  assert.ok(prontos.every((p) => p.autor === 'Roquetify' && p.descricao?.length > 10));
  // E marcados como prontos, para a galeria saber que nao da para apagar.
  assert.ok(prontos.every((p) => p.origem === 'pronto'));
});

test('os prontos passam pelo validador de verdade do app', async () => {
  const fonte = await readFile(join(APP, 'src', 'theme-bootstrap.js'), 'utf8');
  const sandbox = { globalThis: {} };
  new Function('globalThis', `${fonte}\nreturn globalThis.RoquetifyAppearance;`)(sandbox.globalThis);
  const n = sandbox.globalThis.RoquetifyAppearance.normalizeThemePreferences;

  const prontos = visuaisProntos(n);
  assert.equal(prontos.length, 4, 'um tema pronto foi recusado pelo proprio app');
  for (const p of prontos) {
    assert.ok(p.aparencia.theme, `o visual "${p.nome}" perdeu o tema na validacao`);
  }
});
