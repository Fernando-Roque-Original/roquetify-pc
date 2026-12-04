// language: JavaScript
//
// TROCA, ORDENACAO E ESCOPO — as tres capacidades que vieram do Jockie
// ---------------------------------------------------------------------------
// Medido em 20/10/2026 contra o mapa completo da API do Jockie
// (`commands.json`, 135.194 B, 17 categorias). O que ele declara e o Roquetify
// nao tinha:
//
//   `swap <track 1> <track 2>`      troca duas faixas de posicao
//   `sort <tipo> <start over>`      ordena por title / author / length
//   `order`                         added first / added last
//   `<start over>` / `--upcoming`   o ESCOPO da mudanca
//
// ---------------------------------------------------------------------------
// POR QUE O ESCOPO E O MAIS IMPORTANTE
// ---------------------------------------------------------------------------
// O Jockie repete a mesma frase em quase todo comando de fila:
//
//   "the queue will start over by the default, if you want it to continue
//    from the current song you can specify it in the argument"
//
// A fila do Roquetify guarda o HISTORICO: ha o que ja tocou e o que falta.
// Reordenar sem escolher escopo reescreve o passado junto com o futuro.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. `trocarNaFila` troca de verdade, e recusa os quatro casos invalidos;
// 2. `ordenarFila` e DETERMINISTICA e nao muda a quantidade de faixas;
// 3. item sem o campo pedido vai para o FIM, nos dois sentidos;
// 4. `reiniciarOrdemDeEntrada` devolve a ordem de entrada;
// 5. `aplicarComEscopo` respeita a fronteira: `proximas` nao toca o que passou;
// 6. toda funcao e PURA — a lista de entrada nunca e mutada.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  trocarNaFila,
  ordenarFila,
  restaurarOrdemDeEntrada,
  aplicarComEscopo,
  dividirPorEscopo,
  ESCOPO_FILA,
  CRITERIOS_ORDENACAO,
} from '../src/fila-reordenavel.mjs';

/** Uma fila de teste com os campos que o app usa. */
function fila(...itens) {
  return itens.map(([nome, autor, dur], i) => ({
    id: `t${i}`,
    name: nome,
    creator: autor,
    durationSeconds: dur,
  }));
}

const A = fila(
  ['Zebra', 'Anitta', 200],
  ['Abelha', 'Zeca', 100],
  ['Macaco', 'Bruno', 300],
);

// =========================================================================
// TROCA
// =========================================================================

test('trocarNaFila troca duas posicoes', () => {
  const r = trocarNaFila(A, 0, 2);
  assert.equal(r.mudou, true);
  assert.equal(r.lista[0].name, 'Macaco');
  assert.equal(r.lista[2].name, 'Zebra');
  // O do meio nao se mexe.
  assert.equal(r.lista[1].name, 'Abelha');
});

test('trocarNaFila nao muta a lista de entrada', () => {
  const antes = A.map((x) => x.name);
  trocarNaFila(A, 0, 1);
  assert.deepEqual(A.map((x) => x.name), antes,
    'a funcao tem de ser PURA: devolve lista nova, nao mexe na original');
});

test('trocarNaFila recusa os quatro casos invalidos', () => {
  assert.equal(trocarNaFila(A, 0, 0).mudou, false, 'mesma posicao');
  assert.equal(trocarNaFila(A, 0, 0).motivo, 'mesma-posicao');

  assert.equal(trocarNaFila(A, -1, 1).mudou, false, 'indice negativo');
  assert.equal(trocarNaFila(A, 0, 99).mudou, false, 'fora do intervalo');
  assert.equal(trocarNaFila(A, 0, 99).motivo, 'fora-do-intervalo');

  assert.equal(trocarNaFila(A, 1.5, 2).mudou, false, 'indice nao inteiro');
  assert.equal(trocarNaFila(A, 1.5, 2).motivo, 'indice-invalido');
});

// =========================================================================
// ORDENACAO
// =========================================================================

test('ordenarFila ordena pelos tres criterios que o Jockie declara', () => {
  assert.deepEqual(CRITERIOS_ORDENACAO, ['title', 'author', 'length'],
    'os criterios sao os que o Jockie declara, na ordem que ele declara');

  const porTitulo = ordenarFila(A, 'title');
  assert.deepEqual(porTitulo.lista.map((x) => x.name), ['Abelha', 'Macaco', 'Zebra']);

  const porAutor = ordenarFila(A, 'author');
  assert.deepEqual(porAutor.lista.map((x) => x.creator), ['Anitta', 'Bruno', 'Zeca']);

  const porDuracao = ordenarFila(A, 'length');
  assert.deepEqual(porDuracao.lista.map((x) => x.durationSeconds), [100, 200, 300]);
});

test('ordenarFila e deterministica: duas chamadas dao o mesmo resultado', () => {
  // Sem desempate por indice original, ordenar por autor deixaria as faixas do
  // mesmo autor em ordem arbitraria — e duas chamadas divergiriam.
  const B = fila(
    ['Um', 'Mesmo', 100],
    ['Dois', 'Mesmo', 100],
    ['Tres', 'Mesmo', 100],
  );
  const r1 = ordenarFila(B, 'author');
  const r2 = ordenarFila(B, 'author');
  assert.deepEqual(r1.lista.map((x) => x.name), r2.lista.map((x) => x.name));
  // Empate total: a ordem original e preservada.
  assert.deepEqual(r1.lista.map((x) => x.name), ['Um', 'Dois', 'Tres']);
});

test('ordenarFila nao muda a quantidade de faixas', () => {
  const r = ordenarFila(A, 'title');
  assert.equal(r.lista.length, A.length);
});

test('ordenarFila respeita reverse e nao muta a entrada', () => {
  const antes = A.map((x) => x.name);
  const r = ordenarFila(A, 'title', { reverse: true });
  assert.deepEqual(r.lista.map((x) => x.name), ['Zebra', 'Macaco', 'Abelha']);
  assert.deepEqual(A.map((x) => x.name), antes, 'a entrada continua intacta');
});

test('item sem o campo pedido vai para o FIM, nos dois sentidos', () => {
  // REGRA CENTRAL: empurrar desconhecido para o topo faria "ordenar por
  // duracao" comecar por faixas de tamanho ignorado — o oposto do pedido.
  const C = [
    { id: 'a', name: 'Com', creator: 'X', durationSeconds: 200 },
    { id: 'b', name: 'Sem', creator: 'Y' },                    // sem duracao
    { id: 'c', name: 'Curta', creator: 'Z', durationSeconds: 100 },
  ];

  const asc = ordenarFila(C, 'length');
  assert.deepEqual(asc.lista.map((x) => x.name), ['Curta', 'Com', 'Sem'],
    'o desconhecido fica no fim na ordem crescente');

  const desc = ordenarFila(C, 'length', { reverse: true });
  assert.deepEqual(desc.lista.map((x) => x.name), ['Com', 'Curta', 'Sem'],
    'o desconhecido continua no fim na ordem decrescente');
  assert.equal(desc.desconhecidos, 1, 'a funcao informa quantos ficaram de fora');
});

test('ordenarFila recusa criterio desconhecido em vez de adivinhar', () => {
  const r = ordenarFila(A, 'popularidade');
  assert.equal(r.mudou, false);
  assert.equal(r.motivo, 'criterio-desconhecido');
  assert.deepEqual(r.lista.map((x) => x.name), A.map((x) => x.name));
});

test('ordenarFila nao marca mudou quando ja esta ordenada', () => {
  const ja = ordenarFila(A, 'title').lista;
  const r = ordenarFila(ja, 'title');
  assert.equal(r.mudou, false, 'reordenar uma lista ja ordenada e no-op');
});

// =========================================================================
// ORDEM DE ENTRADA
// =========================================================================

test('restaurarOrdemDeEntrada devolve a ordem original', () => {
  const ordem = A.map((x) => x.id);                 // t0, t1, t2
  const embaralhada = [A[2], A[0], A[1]];
  const r = restaurarOrdemDeEntrada(embaralhada, ordem);
  assert.deepEqual(r.lista.map((x) => x.name), ['Zebra', 'Abelha', 'Macaco']);
  assert.equal(r.mudou, true);
});

test('restaurarOrdemDeEntrada poe quem nao esta na ordem no fim', () => {
  const ordem = [A[0].id, A[1].id];                  // t0, t1 — sem o t2
  const r = restaurarOrdemDeEntrada([A[1], A[2], A[0]], ordem);
  assert.deepEqual(r.lista.map((x) => x.name), ['Zebra', 'Abelha', 'Macaco'],
    'os dois conhecidos vem na ordem, o desconhecido fecha a lista');
});

test('restaurarOrdemDeEntrada sem ordem original nao inventa uma', () => {
  const r = restaurarOrdemDeEntrada(A, []);
  assert.equal(r.mudou, false);
  assert.equal(r.motivo, 'sem-ordem-original');
});

// =========================================================================
// ESCOPO — a distincao que o Jockie expoe e o Roquetify nao tinha
// =========================================================================

test('dividirPorEscopo inclui a faixa ATUAL no que ja passou', () => {
  const d = dividirPorEscopo(A, 1);
  assert.deepEqual(d.antes.map((x) => x.name), ['Zebra', 'Abelha'],
    'a faixa tocando agora e passado imediato');
  assert.deepEqual(d.proximas.map((x) => x.name), ['Macaco']);
  assert.equal(d.temAtual, true);
});

test('dividirPorEscopo sem faixa atual trata tudo como proximas', () => {
  const d = dividirPorEscopo(A, -1);
  assert.deepEqual(d.antes, []);
  assert.deepEqual(d.proximas.map((x) => x.name), ['Zebra', 'Abelha', 'Macaco']);
  assert.equal(d.temAtual, false, 'supor uma faixa atual que nao existe seria pior');
});

test('ESCOPO proximas NAO toca o que ja tocou', () => {
  // ESTE E O TESTE QUE IMPORTA. Reordenar sem escopo reescreveria o historico.
  const r = aplicarComEscopo(A, 0, ESCOPO_FILA.PROXIMAS, (lista) => {
    // ordena so as proximas, invertendo
    return lista.slice().reverse();
  });
  assert.equal(r.mudou, true);
  assert.deepEqual(r.lista.map((x) => x.name), ['Zebra', 'Macaco', 'Abelha'],
    'a posicao 0 (a atual) fica onde esta; so o que vem depois muda');
});

test('ESCOPO toda atinge a fila inteira', () => {
  const r = aplicarComEscopo(A, 1, ESCOPO_FILA.TODA, (lista) => lista.slice().reverse());
  assert.deepEqual(r.lista.map((x) => x.name), ['Macaco', 'Abelha', 'Zebra']);
});

test('aplicarComEscopo RECUSA transformacao que muda a quantidade', () => {
  // Trocar ou ordenar nunca muda o tamanho. Aceitar isso em silencio
  // esconderia um defeito de quem chamou.
  const r = aplicarComEscopo(A, 0, ESCOPO_FILA.TODA, () => [A[0]]);
  assert.equal(r.mudou, false);
  assert.equal(r.motivo, 'tamanho-mudou');
  assert.equal(r.lista.length, A.length, 'a lista original e devolvida inteira');

  const r2 = aplicarComEscopo(A, 0, ESCOPO_FILA.PROXIMAS, () => []);
  assert.equal(r2.mudou, false);
  assert.equal(r2.motivo, 'tamanho-mudou');
});

test('aplicarComEscopo avisa quando nao ha faixa atual', () => {
  const r = aplicarComEscopo(A, -1, ESCOPO_FILA.PROXIMAS, (l) => l.slice().reverse());
  assert.equal(r.motivo, 'sem-faixa-atual',
    'o chamador precisa saber que o escopo caiu no caso de fila toda');
});

test('aplicarComEscopo nao muta a entrada, em nenhum escopo', () => {
  const antes = A.map((x) => x.name);
  aplicarComEscopo(A, 0, ESCOPO_FILA.TODA, (l) => l.slice().reverse());
  aplicarComEscopo(A, 0, ESCOPO_FILA.PROXIMAS, (l) => l.slice().reverse());
  assert.deepEqual(A.map((x) => x.name), antes);
});

test('o caso de uso real: trocar duas faixas so entre as proximas', () => {
  // Juntando as tres pecas como o app vai usar: swap + escopo.
  const r = aplicarComEscopo(A, 0, ESCOPO_FILA.PROXIMAS, (lista) =>
    trocarNaFila(lista, 0, 1).lista);
  assert.deepEqual(r.lista.map((x) => x.name), ['Zebra', 'Macaco', 'Abelha'],
    'a atual fica; as duas seguintes trocam entre si');
});
