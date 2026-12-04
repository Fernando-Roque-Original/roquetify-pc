// Os testes da INSERCAO na fila — o par `--insert`/`--now` que faltava.
//
// ===========================================================================
// O QUE ESTES TESTES PROTEGEM
// ===========================================================================
// Tres defeitos concretos, e os tres tem sintoma de usuario:
//
//   1. "A SEGUIR" que nao e a seguir — o item entra NO LUGAR da faixa que esta
//      tocando, e o usuario perde a musica no meio.
//   2. ORDEM INVERTIDA ao inserir uma playlist — a primeira faixa vira a ultima,
//      e a playlist inteira toca ao contrario.
//   3. "TOCAR AGORA" que DESCARTA a faixa atual — o usuario clica em "tocar
//      agora" numa musica e perde a que estava ouvindo.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POSICOES, inserirNaFila, inserirVariosNaFila, tocarAgora, aSeguir,
} from '../src/fila-insercao.mjs';

const A = { id: 'a', name: 'A' };
const B = { id: 'b', name: 'B' };
const C = { id: 'c', name: 'C' };
const NOVO = { id: 'novo', name: 'Novo' };
const fila = () => [A, B, C];
const ids = (l) => l.map((i) => i.id);

// ---------------------------------------------------------------------------
// 1. AS TRES POSICOES
// ---------------------------------------------------------------------------
test('FIM poe o item no fim — e e o padrao', () => {
  assert.deepEqual(ids(inserirNaFila(fila(), NOVO).lista), ['a', 'b', 'c', 'novo'],
    'sem posicao, o padrao e o fim');
  assert.deepEqual(ids(inserirNaFila(fila(), NOVO, { posicao: POSICOES.FIM }).lista),
    ['a', 'b', 'c', 'novo']);
});

test('INICIO poe o item antes de tudo', () => {
  assert.deepEqual(ids(inserirNaFila(fila(), NOVO, { posicao: POSICOES.INICIO }).lista),
    ['novo', 'a', 'b', 'c']);
});

test('A_SEGUIR poe o item DEPOIS de quem esta tocando', () => {
  // ESTE E O TESTE CENTRAL. Com `indiceAtual: 1` (tocando B), o item novo tem de
  // ficar entre B e C — nao no lugar de B.
  const r = inserirNaFila(fila(), NOVO, { posicao: POSICOES.A_SEGUIR, indiceAtual: 1 });
  assert.deepEqual(ids(r.lista), ['a', 'b', 'novo', 'c']);
  assert.equal(r.indice, 2, 'e o indice devolvido aponta para o item inserido');
});

test('A_SEGUIR na ULTIMA faixa poe no fim, sem estourar', () => {
  const r = inserirNaFila(fila(), NOVO, { posicao: POSICOES.A_SEGUIR, indiceAtual: 2 });
  assert.deepEqual(ids(r.lista), ['a', 'b', 'c', 'novo']);
});

test('A_SEGUIR com indice invalido cai no inicio — o pior caso e nao sumir', () => {
  // `indiceAtual` pode ser -1 (nada tocando) ou estar fora do intervalo (a fila
  // mudou entre a leitura e a insercao). O item TEM de entrar.
  for (const i of [-1, -5, NaN, undefined, null, 99]) {
    const r = inserirNaFila(fila(), NOVO, { posicao: POSICOES.A_SEGUIR, indiceAtual: i });
    assert.ok(ids(r.lista).includes('novo'), `indiceAtual ${i}: o item sumiu`);
    assert.equal(r.lista.length, 4, `indiceAtual ${i}: tamanho errado`);
  }
});

test('posicao DESCONHECIDA cai no fim — nunca some', () => {
  // O comentario do modulo diz: *"o pior caso tem de ser 'toca mais tarde',
  // nunca 'nao entra'"*.
  for (const p of ['qualquer', '', null, undefined, 42, {}]) {
    const r = inserirNaFila(fila(), NOVO, { posicao: p });
    assert.equal(r.lista.length, 4, `posicao ${JSON.stringify(p)}: o item sumiu`);
    assert.deepEqual(ids(r.lista), ['a', 'b', 'c', 'novo']);
  }
});

// ---------------------------------------------------------------------------
// 2. LISTA NOVA, NUNCA MUTACAO — a convencao do `moverNaFila`
// ---------------------------------------------------------------------------
test('a lista ORIGINAL nao e mutada', () => {
  // `fila-reordenavel.mjs:65-67`: *"devolve copia, nao a mesma referencia.
  // Assim quem chama nao corre o risco de mutar o estado por engano."*
  const original = fila();
  const copia = original.slice();
  inserirNaFila(original, NOVO);
  assert.deepEqual(original, copia, 'a lista de entrada foi mutada');
});

test('a lista devolvida e uma referencia NOVA', () => {
  const original = fila();
  const r = inserirNaFila(original, NOVO);
  assert.notEqual(r.lista, original, 'a mesma referencia foi devolvida');
});

test('entradas invalidas devolvem copia e nao lancam', () => {
  for (const lista of [null, undefined, 'texto', 42, {}]) {
    assert.doesNotThrow(() => inserirNaFila(lista, NOVO));
    const r = inserirNaFila(lista, NOVO);
    assert.equal(r.lista.length, 1, `lista ${JSON.stringify(lista)}: o item nao entrou`);
  }
});

test('item nulo nao entra e nao lanca', () => {
  for (const item of [null, undefined]) {
    const r = inserirNaFila(fila(), item);
    assert.equal(r.mudou, false, 'nada mudou');
    assert.equal(r.lista.length, 3, 'e a fila ficou intacta');
  }
});

// ---------------------------------------------------------------------------
// 3. O BLOCO — a ordem que o "um a um" inverteria
// ---------------------------------------------------------------------------
test('inserir VARIOS mantem a ordem do bloco', () => {
  // ESTE E O TESTE QUE IMPEDE A PLAYLIST AO CONTRARIO.
  // Inserir um a um com posicao A_SEGUIR inverteria: o segundo item entraria
  // antes do primeiro, porque o indice atual nao muda.
  const r = inserirVariosNaFila(fila(), [NOVO, { id: 'x' }, { id: 'y' }], {
    posicao: POSICOES.A_SEGUIR, indiceAtual: 1,
  });
  assert.deepEqual(ids(r.lista), ['a', 'b', 'novo', 'x', 'y', 'c']);
  assert.equal(r.inseridos, 3);
});

test('e a prova de que o "um a um" inverteria', () => {
  // Documenta a ARMADILHA, com o resultado errado ao lado do certo.
  const umAUm = fila();
  let indice = 1;
  for (const item of [NOVO, { id: 'x' }, { id: 'y' }]) {
    const r = inserirNaFila(umAUm, item, { posicao: POSICOES.A_SEGUIR, indiceAtual: indice });
    umAUm.length = 0;
    umAUm.push(...r.lista);
    // `indice` NAO avanca — e esse e o erro. Quem chama teria de incrementa-lo.
  }
  // Sem avancar o indice, os tres entram na MESMA posicao 2, na ordem inversa:
  assert.deepEqual(ids(umAUm), ['a', 'b', 'y', 'x', 'novo', 'c'],
    'o "um a um" sem avancar o indice INVERTE — por isso `inserirVariosNaFila` existe');

  const bloco = inserirVariosNaFila(fila(), [NOVO, { id: 'x' }, { id: 'y' }], {
    posicao: POSICOES.A_SEGUIR, indiceAtual: 1,
  });
  assert.deepEqual(ids(bloco.lista), ['a', 'b', 'novo', 'x', 'y', 'c'], 'a versao em bloco preserva');
});

test('bloco vazio ou invalido nao muda nada', () => {
  for (const itens of [[], null, undefined, 'texto', [null, undefined]]) {
    const r = inserirVariosNaFila(fila(), itens);
    assert.equal(r.mudou, false, `itens ${JSON.stringify(itens)}`);
    assert.equal(r.lista.length, 3);
  }
});

test('o bloco filtra nulos mas mantem os validos', () => {
  const r = inserirVariosNaFila(fila(), [NOVO, null, { id: 'x' }, undefined]);
  assert.deepEqual(ids(r.lista), ['a', 'b', 'c', 'novo', 'x']);
  assert.equal(r.inseridos, 2, 'so os dois validos entraram');
});

// ---------------------------------------------------------------------------
// 4. TOCAR AGORA — e o que ele NAO pode fazer
// ---------------------------------------------------------------------------
test('tocarAgora poe a nova em primeiro e PRESERVA a atual', () => {
  // ESTE E O TESTE DA DIFERENCA ENTRE "TOCAR AGORA" E "PULAR".
  // Pular descarta a atual — o usuario escolheu sair dela.
  // Tocar agora PRESERVA — e a diferenca importa para quem esta no meio.
  const r = tocarAgora(fila(), NOVO, { indiceAtual: 1 });   // tocando B
  assert.equal(r.lista[0].id, 'novo', 'a nova toca primeiro');
  assert.equal(r.lista[1].id, 'b', 'e a que estava tocando fica logo depois');
  assert.ok(ids(r.lista).includes('c'), 'e o resto da fila sobrevive');
  assert.equal(r.lista.length, 4, 'ninguem foi descartado');
});

test('tocarAgora com nada tocando so poe em primeiro', () => {
  const r = tocarAgora(fila(), NOVO, { indiceAtual: -1 });
  assert.equal(r.lista[0].id, 'novo');
  assert.equal(r.lista.length, 4, 'e a fila inteira continua');
});

test('tocarAgora NAO duplica a faixa atual', () => {
  // A armadilha: montar `[item, ...lista]` deixaria a atual DUAS vezes (uma no
  // inicio, outra na posicao original). Tocar isso daria a mesma musica em
  // sequencia, e o usuario acharia que a fila esta quebrada.
  const r = tocarAgora(fila(), NOVO, { indiceAtual: 1 });
  const quantosB = r.lista.filter((i) => i.id === 'b').length;
  assert.equal(quantosB, 1, `a faixa atual aparece ${quantosB} vez(es)`);
  assert.equal(new Set(ids(r.lista)).size, r.lista.length, 'e nao ha id repetido');
});

test('tocarAgora com item nulo nao muda nada', () => {
  const r = tocarAgora(fila(), null);
  assert.equal(r.mudou, false);
  assert.equal(r.lista.length, 3);
});

// ---------------------------------------------------------------------------
// 5. A SEGUIR — leitura, sem tirar nada
// ---------------------------------------------------------------------------
test('aSeguir devolve a proxima sem mexer na fila', () => {
  const original = fila();
  const copia = original.slice();
  assert.equal(aSeguir(original, { indiceAtual: 0 }).id, 'b');
  assert.equal(aSeguir(original, { indiceAtual: 1 }).id, 'c');
  assert.deepEqual(original, copia, 'a fila nao foi tocada');
});

test('aSeguir devolve null na ultima e com indice invalido', () => {
  assert.equal(aSeguir(fila(), { indiceAtual: 2 }), null, 'na ultima nao ha proxima');
  assert.equal(aSeguir(fila(), { indiceAtual: 99 }), null);
  assert.equal(aSeguir([], { indiceAtual: 0 }), null);
  assert.equal(aSeguir(null, { indiceAtual: 0 }), null);
});

// ---------------------------------------------------------------------------
// 6. A GARANTIA DO ADR-003 — este modulo NAO trunca
// ---------------------------------------------------------------------------
test('o modulo nao mexe em duracao, inicio ou fim de faixa', async () => {
  // O Jockie oferece `play --start` e `--end` (*"make the track start/end at the
  // specified time"*) — **ele trunca por comando**, e isso conflita com o
  // ADR-003 por construcao.
  //
  // Este teste garante que a insercao na fila mexe em POSICAO e em nada mais.
  const { readFile } = await import('node:fs/promises');
  const fonte = await readFile(new URL('../src/fila-insercao.mjs', import.meta.url), 'utf8');
  const codigo = fonte.replace(/^\s*\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');

  for (const proibido of ['startAt', 'endAt', 'truncatedAt', 'durationSeconds', 'playbackScope', 'currentTime']) {
    assert.doesNotMatch(codigo, new RegExp(`\\b${proibido}\\b`),
      `"${proibido}" apareceu no codigo — este modulo so mexe em POSICAO na fila`);
  }
});
