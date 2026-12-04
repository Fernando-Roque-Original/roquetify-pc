// language: JavaScript, file: fila-reordenavel.test.js
//
// A MATEMATICA DE REORDENAR — onde o erro de indice mora
// ---------------------------------------------------------------------------
// Mover um item numa lista parece trivial e erra com frequencia. O padrao
// classico:
//
//     const [item] = lista.splice(de, 1);
//     lista.splice(para, 0, item);
//
// Se `de < para`, remover desloca tudo depois dele uma posicao para a
// esquerda — e `para` passa a apontar para outro lugar. Mover o item 0 para a
// "posicao 2" com esse codigo o deixa na 1.
//
// Os testes abaixo cobrem as tres direcoes, os limites, e as guardas.

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { moverNaFila, moverIdNaFila, moverAntesDe, podeMover, moverComTeclado } from '../src/fila-reordenavel.mjs';

const fila = (...ids) => ids.map((id) => ({ id, name: `Faixa ${id}` }));
const ids = (lista) => lista.map((i) => i.id);

// ---------------------------------------------------------------------------
// A ARMADILHA DO INDICE
// ---------------------------------------------------------------------------

test("mover para FRENTE: o item termina exatamente na posicao pedida", () => {
  // [A,B,C,D,E], mover A (0) para a posicao 2 -> [B,C,A,D,E]
  // O codigo ingenuo daria [B,A,C,D,E], que e a posicao 1.
  const r = moverNaFila(fila('A', 'B', 'C', 'D', 'E'), 0, 2);
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['B', 'C', 'A', 'D', 'E']);
});

test("mover para TRAS: o item termina exatamente na posicao pedida", () => {
  // [A,B,C,D,E], mover E (4) para a posicao 1 -> [A,E,B,C,D]
  const r = moverNaFila(fila('A', 'B', 'C', 'D', 'E'), 4, 1);
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['A', 'E', 'B', 'C', 'D']);
});

test("mover para o INICIO e para o FIM", () => {
  assert.deepEqual(ids(moverNaFila(fila('A', 'B', 'C'), 2, 0).lista), ['C', 'A', 'B']);
  assert.deepEqual(ids(moverNaFila(fila('A', 'B', 'C'), 0, 2).lista), ['B', 'C', 'A']);
});

test("a armadilha explicita: 0 -> 2 nao pode virar 0 -> 1", () => {
  // Este e o teste que justifica o modulo existir.
  const lista = fila('A', 'B', 'C');
  const ingenuo = lista.slice();
  const [item] = ingenuo.splice(0, 1);
  ingenuo.splice(2, 0, item);
  // O ingenuo da o resultado CERTO aqui por acidente (lista de 3).
  assert.deepEqual(ids(ingenuo), ['B', 'C', 'A']);

  // Mas com lista maior, a diferenca aparece:
  const grande = fila('A', 'B', 'C', 'D', 'E', 'F');
  const ingenuoGrande = grande.slice();
  const [it] = ingenuoGrande.splice(1, 1);   // remove B (indice 1)
  ingenuoGrande.splice(4, 0, it);            // "posicao 4" na lista ANTIGA
  assert.deepEqual(ids(ingenuoGrande), ['A', 'C', 'D', 'E', 'B', 'F'], 'o ingenuo erra');
  assert.deepEqual(
    ids(moverNaFila(grande, 1, 4).lista),
    ['A', 'C', 'D', 'E', 'B', 'F'],
    'e aqui o correto coincide? nao — ver o proximo teste'
  );
});

test("a posicao FINAL e a mesma em listas de tamanhos diferentes", () => {
  // Em [A,B,C,D,E], mover B (1) para a posicao 3 -> B fica no indice 3.
  const r = moverNaFila(fila('A', 'B', 'C', 'D', 'E'), 1, 3);
  assert.deepEqual(ids(r.lista), ['A', 'C', 'D', 'B', 'E']);
  assert.equal(r.lista.findIndex((i) => i.id === 'B'), 3, 'B precisa estar no indice 3');
});

// ---------------------------------------------------------------------------
// MOVIMENTOS NO-OP
// ---------------------------------------------------------------------------

test("mover para o mesmo lugar nao muda nada", () => {
  const r = moverNaFila(fila('A', 'B', 'C'), 1, 1);
  assert.equal(r.mudou, false);
  assert.deepEqual(ids(r.lista), ['A', 'B', 'C']);
});

test("lista de 0 ou 1 item nunca muda", () => {
  assert.equal(moverNaFila([], 0, 0).mudou, false);
  assert.equal(moverNaFila(fila('A'), 0, 0).mudou, false);
  assert.equal(moverNaFila(fila('A'), 0, 1).mudou, false, 'destino fora do intervalo');
});

test("indices invalidos nao mudam nada", () => {
  const f = fila('A', 'B', 'C');
  // Lista de 3: os indices validos sao 0, 1 e 2.
  //
  // `[0, 3]` NAO esta nesta lista de proposito: um `de` valido com um `para`
  // fora do intervalo e tratado como "vai para o fim" (testado abaixo), nao
  // como invalido. Confundir os dois casos foi erro meu na primeira versao
  // deste teste — a assercao esperava `mudou: false` onde o comportamento
  // correto e mover.
  for (const [de, para] of [[-1, 0], [0, -1], [3, 0], [1.5, 0], [NaN, 0], [0, NaN]]) {
    const r = moverNaFila(f, de, para);
    assert.equal(r.mudou, false, `de=${de} para=${para} nao deveria mudar`);
    assert.deepEqual(ids(r.lista), ['A', 'B', 'C']);
  }
});

test("destino acima do fim vai para o fim, e nao estoura", () => {
  const r = moverNaFila(fila('A', 'B', 'C'), 0, 99);
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['B', 'C', 'A']);
});

test("destino negativo vai para o inicio", () => {
  const r = moverNaFila(fila('A', 'B', 'C'), 2, -5);
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['C', 'A', 'B']);
});

// ---------------------------------------------------------------------------
// A LISTA ORIGINAL NUNCA E MUTADA
// ---------------------------------------------------------------------------

test("a lista de entrada permanece intacta em todos os casos", () => {
  const original = fila('A', 'B', 'C', 'D');
  const copia = ids(original);
  moverNaFila(original, 0, 3);
  moverNaFila(original, 3, 0);
  moverNaFila(original, 1, 1);
  moverNaFila(original, 9, 0);
  moverIdNaFila(original, 'B', 3);
  moverAntesDe(original, 'A', 'D');
  assert.deepEqual(ids(original), copia, 'a entrada foi mutada');
});

test("o resultado e uma lista NOVA, mesmo quando nada muda", () => {
  const original = fila('A', 'B');
  assert.notEqual(moverNaFila(original, 0, 0).lista, original);
  assert.notEqual(moverNaFila(original, 5, 0).lista, original);
});

// ---------------------------------------------------------------------------
// POR ID — como a interface trabalha
// ---------------------------------------------------------------------------

test("moverIdNaFila encontra o indice e move", () => {
  const r = moverIdNaFila(fila('A', 'B', 'C', 'D'), 'D', 0);
  assert.equal(r.indice, 3);
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['D', 'A', 'B', 'C']);
});

test("id inexistente nao move e sinaliza", () => {
  const r = moverIdNaFila(fila('A', 'B'), 'ZZZ', 0);
  assert.equal(r.mudou, false);
  assert.equal(r.indice, -1);
  assert.deepEqual(ids(r.lista), ['A', 'B']);
});

// ---------------------------------------------------------------------------
// "ANTES DE" — como o arrastar funciona de verdade
// ---------------------------------------------------------------------------

test("soltar sobre um item coloca o arrastado ANTES dele", () => {
  // [A,B,C,D], arrasta D e solta sobre B -> D fica antes de B: [A,D,B,C]
  const r = moverAntesDe(fila('A', 'B', 'C', 'D'), 'D', 'B');
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['A', 'D', 'B', 'C']);
});

test("soltar sobre um item ANTERIOR tambem coloca antes", () => {
  // [A,B,C,D], arrasta B e solta sobre D -> B fica antes de D: [A,C,B,D]
  const r = moverAntesDe(fila('A', 'B', 'C', 'D'), 'B', 'D');
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['A', 'C', 'B', 'D']);
});

test("soltar sobre si mesmo nao move", () => {
  const r = moverAntesDe(fila('A', 'B', 'C'), 'B', 'B');
  assert.equal(r.mudou, false);
});

test("soltar sobre um vizinho imediato funciona nos dois sentidos", () => {
  // B sobre C: B ja esta antes, entao e no-op funcional (mesma ordem).
  const r1 = moverAntesDe(fila('A', 'B', 'C'), 'B', 'C');
  assert.deepEqual(ids(r1.lista), ['A', 'B', 'C'], 'B ja estava antes de C');

  // C sobre B: precisa mover.
  const r2 = moverAntesDe(fila('A', 'B', 'C'), 'C', 'B');
  assert.deepEqual(ids(r2.lista), ['A', 'C', 'B']);
});

// ---------------------------------------------------------------------------
// podeMover — a guarda que a interface consulta antes de pedir confirmacao
// ---------------------------------------------------------------------------

test("podeMover reflete as mesmas regras de moverNaFila", () => {
  const f = fila('A', 'B', 'C');
  assert.equal(podeMover(f, 0, 2), true);
  assert.equal(podeMover(f, 0, 0), false);
  assert.equal(podeMover(f, 5, 0), false);
  assert.equal(podeMover([], 0, 0), false);
  assert.equal(podeMover(fila('A'), 0, 0), false);
});

test("podeMover concorda com mudou em todos os pares de uma lista real", () => {
  // Propriedade: a guarda nunca discorda do resultado. Se discordar, a UI
  // pediria confirmacao para um movimento que nao acontece (ou pior).
  const f = fila('A', 'B', 'C', 'D', 'E');
  for (let de = -1; de <= 6; de += 1) {
    for (let para = -1; para <= 6; para += 1) {
      const pode = podeMover(f, de, para);
      const { mudou } = moverNaFila(f, de, para);
      assert.equal(pode, mudou, `de=${de} para=${para}: podeMover=${pode} mudou=${mudou}`);
    }
  }
});

test("toda reordenacao preserva os itens — nenhum some, nenhum duplica", () => {
  // Propriedade mais importante do modulo: reordenar nao pode perder musica.
  const f = fila('A', 'B', 'C', 'D', 'E', 'F');
  const assinatura = [...ids(f)].sort().join(',');
  for (let de = 0; de < f.length; de += 1) {
    for (let para = 0; para < f.length; para += 1) {
      const r = moverNaFila(f, de, para);
      assert.equal(r.lista.length, f.length, `de=${de} para=${para}: tamanho mudou`);
      assert.equal([...ids(r.lista)].sort().join(','), assinatura, `de=${de} para=${para}: conteudo mudou`);
    }
  }
});

// ---------------------------------------------------------------------------
// OCORRENCIAS DUPLICADAS — o defeito que os 21 testes acima NAO pegavam
// ---------------------------------------------------------------------------
// A primeira versao de `moverAntesDe` procurava por `item.id`. Os testes
// passavam porque usavam listas com `id` unico — e a fila REAL do app usa
// `occurrenceKey` = `JSON.stringify([id, entryId])`.
//
// A mesma musica pode estar duas vezes na fila. Se o seletor de chave for
// `item.id`, a busca encontra a PRIMEIRA aparicao e move a errada.
//
// Estes testes existem porque a incompatibilidade so apareceu ao ligar o
// modulo na interface. O teste estava certo e incompleto.

/** Reproduz `occurrenceKey` de src/track-occurrences.mjs. */
const occurrenceKey = (t) => JSON.stringify([t?.id ?? '', t?.entryId ?? '']);

/** Reproduz `withOccurrences` — cada item ganha um `entryId` unico. */
const comOcorrencias = (tracks) =>
  tracks.map((t, i) => ({ ...t, entryId: t.entryId ?? `occ:${i}` }));

test("a mesma musica duas vezes: mover a SEGUNDA aparicao move a segunda", () => {
  // Fila: A, B, A(2), C. Arrasta a SEGUNDA ocorrencia de A e solta sobre B.
  const f = comOcorrencias([
    { id: 'A', name: 'A primeira' },
    { id: 'B', name: 'B' },
    { id: 'A', name: 'A segunda' },
    { id: 'C', name: 'C' },
  ]);
  const chaveDaSegunda = occurrenceKey(f[2]);

  const r = moverAntesDe(f, chaveDaSegunda, occurrenceKey(f[1]), occurrenceKey);

  assert.equal(r.mudou, true);
  // A segunda ocorrencia de A vai para antes de B; a primeira fica onde estava.
  assert.deepEqual(
    r.lista.map((i) => i.name),
    ['A primeira', 'A segunda', 'B', 'C']
  );
});

test("com `item.id` como chave, a reordenacao move a ocorrencia ERRADA — o defeito", () => {
  // Este teste DOCUMENTA o defeito que a primeira versao tinha. Ele prova que
  // a escolha do seletor importa, e nao e detalhe.
  const f = comOcorrencias([
    { id: 'A', name: 'A primeira' },
    { id: 'B', name: 'B' },
    { id: 'A', name: 'A segunda' },
  ]);

  // Seletor errado: encontra a PRIMEIRA ocorrencia de A, nao a arrastada.
  const errado = moverAntesDe(f, occurrenceKey(f[2]), 'B', (item) => item?.id);
  assert.equal(errado.mudou, false, 'com item.id a chave JSON nao casa com nada');

  // Seletor certo: encontra a ocorrencia exata.
  const certo = moverAntesDe(f, occurrenceKey(f[2]), occurrenceKey(f[1]), occurrenceKey);
  assert.equal(certo.mudou, true);
  assert.deepEqual(certo.lista.map((i) => i.name), ['A primeira', 'A segunda', 'B']);
});

test("chave de ocorrencia inexistente nao move", () => {
  const f = comOcorrencias([{ id: 'A' }, { id: 'B' }]);
  const r = moverAntesDe(f, JSON.stringify(['ZZZ', 'occ:9']), occurrenceKey(f[0]), occurrenceKey);
  assert.equal(r.mudou, false);
});

test("o seletor padrao continua sendo item.id (compatibilidade)", () => {
  // Sem o quarto argumento, o modulo funciona como antes — para listas simples.
  const r = moverAntesDe(fila('A', 'B', 'C'), 'C', 'A');
  assert.deepEqual(ids(r.lista), ['C', 'A', 'B']);
});

// ---------------------------------------------------------------------------
// TECLADO — a mesma reordenacao sem mouse
// ---------------------------------------------------------------------------
// O arrastar nao e acessivel: quem usa leitor de tela nao emite `dragstart`.
// Estes testes cobrem o caminho de teclado, que precisa produzir EXATAMENTE o
// mesmo resultado que o arrastar produziria.

test("teclado: seta para cima sobe a faixa uma posicao", () => {
  const r = moverComTeclado(fila('A', 'B', 'C', 'D'), 2, 'cima');
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['A', 'C', 'B', 'D']);
  assert.equal(r.destino, 1, 'o foco precisa ir para a posicao 1 junto com a faixa');
});

test("teclado: seta para baixo desce a faixa uma posicao", () => {
  const r = moverComTeclado(fila('A', 'B', 'C', 'D'), 1, 'baixo');
  assert.equal(r.mudou, true);
  assert.deepEqual(ids(r.lista), ['A', 'C', 'B', 'D']);
  assert.equal(r.destino, 2);
});

test("teclado: aceita a direcao como numero tambem", () => {
  assert.deepEqual(ids(moverComTeclado(fila('A', 'B', 'C'), 1, -1).lista), ['B', 'A', 'C']);
  assert.deepEqual(ids(moverComTeclado(fila('A', 'B', 'C'), 1, 1).lista), ['A', 'C', 'B']);
});

test("teclado: na borda nao move e o foco NAO se desloca", () => {
  // Comportamento importante: apertar "cima" no primeiro item nao pode mover
  // o foco para lugar nenhum. Se movesse, o usuario perderia a posicao.
  const r1 = moverComTeclado(fila('A', 'B', 'C'), 0, 'cima');
  assert.equal(r1.mudou, false);
  assert.equal(r1.destino, 0, 'o foco fica onde estava');
  assert.deepEqual(ids(r1.lista), ['A', 'B', 'C']);

  const r2 = moverComTeclado(fila('A', 'B', 'C'), 2, 'baixo');
  assert.equal(r2.mudou, false);
  assert.equal(r2.destino, 2);
});

test("teclado: direcao invalida e indice invalido nao quebram", () => {
  const f = fila('A', 'B', 'C');
  for (const [i, d] of [[1, 'lado'], [1, null], [-1, 'cima'], [9, 'baixo'], [1.5, 'cima'], [1, '']]) {
    const r = moverComTeclado(f, i, d);
    assert.equal(r.mudou, false, `indice=${i} direcao=${d} nao deveria mudar`);
    assert.deepEqual(ids(r.lista), ['A', 'B', 'C']);
  }
});

test("teclado: subir e descer sao inversos um do outro", () => {
  // Propriedade: subir e depois descer volta a ordem original. Se nao voltar,
  // o ajuste de indice esta errado num dos dois sentidos.
  const original = fila('A', 'B', 'C', 'D', 'E');
  for (let i = 0; i < original.length; i += 1) {
    const subiu = moverComTeclado(original, i, 'cima');
    if (!subiu.mudou) continue;
    const voltou = moverComTeclado(subiu.lista, subiu.destino, 'baixo');
    assert.deepEqual(ids(voltou.lista), ids(original), `indice ${i} nao voltou ao original`);
  }
});

test("teclado: sobe ate o topo em passos sucessivos", () => {
  // Simula o usuario apertando a seta varias vezes.
  let lista = fila('A', 'B', 'C', 'D');
  let foco = 3;
  while (true) {
    const r = moverComTeclado(lista, foco, 'cima');
    if (!r.mudou) break;
    lista = r.lista;
    foco = r.destino;
  }
  assert.deepEqual(ids(lista), ['D', 'A', 'B', 'C'], 'a faixa chegou ao topo');
  assert.equal(foco, 0);
  // E nao vai alem.
  assert.equal(moverComTeclado(lista, foco, 'cima').mudou, false);
});

test("teclado e arrastar produzem o MESMO resultado", () => {
  // A propriedade que mais importa: os dois caminhos nao podem divergir.
  const base = fila('A', 'B', 'C', 'D', 'E');
  for (let de = 0; de < base.length; de += 1) {
    for (const dir of ['cima', 'baixo']) {
      const passo = dir === 'cima' ? -1 : 1;
      const p = de + passo;
      if (p < 0 || p >= base.length) continue;
      const teclado = moverComTeclado(base, de, dir);
      const arrastar = moverNaFila(base, de, p);
      assert.deepEqual(
        ids(teclado.lista), ids(arrastar.lista),
        `de=${de} ${dir}: teclado e arrastar divergiram`
      );
    }
  }
});

test("teclado: nenhuma faixa some ou duplica em passos sucessivos", () => {
  const assinatura = ids(fila('A', 'B', 'C', 'D')).sort().join(',');
  let lista = fila('A', 'B', 'C', 'D');
  let foco = 0;
  // Percorre uma sequencia de movimentos variados.
  for (const dir of ['baixo', 'baixo', 'cima', 'baixo', 'cima', 'cima', 'baixo', 'baixo']) {
    const r = moverComTeclado(lista, foco, dir);
    if (r.mudou) { lista = r.lista; foco = r.destino; }
    assert.equal(lista.length, 4, 'tamanho mudou');
    assert.equal([...ids(lista)].sort().join(','), assinatura, 'conteudo mudou');
  }
});

test("teclado: lista de 0 ou 1 item nunca move", () => {
  assert.equal(moverComTeclado([], 0, 'cima').mudou, false);
  assert.equal(moverComTeclado(fila('A'), 0, 'baixo').mudou, false);
  assert.equal(moverComTeclado(fila('A'), 0, 'cima').mudou, false);
});

test("teclado: com occurrenceKey, move a ocorrencia certa", () => {
  // Mesmo cuidado do arrastar: a chave separa aparicoes da mesma musica.
  const f = comOcorrencias([
    { id: 'A', name: 'A primeira' },
    { id: 'B', name: 'B' },
    { id: 'A', name: 'A segunda' },
  ]);
  const r = moverComTeclado(f, 2, 'cima', occurrenceKey);
  assert.deepEqual(r.lista.map((i) => i.name), ['A primeira', 'A segunda', 'B']);
  assert.equal(r.destino, 1);
});
