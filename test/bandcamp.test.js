// language: JavaScript
//
// O BANDCAMP — a funcao PURA que mapeia a busca, e que nao tinha teste
// ---------------------------------------------------------------------------
// MEDIDO na varredura: **3 dos 52 modulos nao tem nenhuma funcao citada em
// teste.** E um deles e o `bandcamp.mjs`, com 6 exports.
//
// **A funcao mais importante dele e PURA:** `mapBandcampTrack(track)` recebe o
// item da busca e devolve o formato do app. **Sem rede, sem estado, sem
// browser** — da para testar direto.
//
// ---------------------------------------------------------------------------
// O QUE O CODIGO DOCUMENTA, E QUE ESTE TESTE VERIFICA
// ---------------------------------------------------------------------------
// Dois comentarios no proprio codigo dizem o que NAO pode mudar:
//
//     "O `band_id` PRECISA viajar junto: a API de detalhe recusa `band_id=0`,
//      e sem ele nao ha como chegar ao `mp3-128`. Vai no item para o servidor
//      nao ter de refazer a busca."
//
//     "O player reconhece o prefixo `bandcamp:` e chama a rota de audio."
//
// **Os dois sao contratos:** um com a API do Bandcamp, outro com o player.
// **E contrato sem teste e contrato que se perde.**

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mapBandcampTrack, isBandcampConfigured } from '../src/bandcamp.mjs';

/** Um item de busca do Bandcamp, no formato que a API devolve. */
const ITEM = {
  id: 1234567,
  name: 'Faixa de Teste',
  band_id: 987,
  band_name: 'A Banda',
  album_name: 'O Album',
  art_id: 555,
};

test('o mapeamento devolve o formato do app', () => {
  const t = mapBandcampTrack(ITEM);
  assert.ok(t, 'o mapeamento devolveu null para um item valido');

  assert.equal(t.id, 'bandcamp:1234567', 'o id tem de ter o prefixo do provedor');
  assert.equal(t.remoteId, '1234567');
  assert.equal(t.type, 'tracks');
  assert.equal(t.name, 'Faixa de Teste');
  assert.equal(t.creator, 'A Banda');
  assert.equal(t.playbackType, 'audio');
  assert.equal(t.externalUrl, 'https://bandcamp.com/track/1234567');
});

test('o `bandId` VIAJA junto — o contrato com a API de detalhe', () => {
  // =======================================================================
  // A API RECUSA `band_id=0`
  // =======================================================================
  // **Sem o `bandId`, o servidor teria de refazer a busca** para descobri-lo —
  // e a busca e a parte caria.
  const t = mapBandcampTrack(ITEM);

  assert.equal(t.bandId, '987',
    'o `bandId` nao viajou — o servidor vai ter de refazer a busca para chegar ao `mp3-128`');
  assert.equal(typeof t.bandId, 'string', 'o `bandId` tem de ser string, e nao numero');
});

test('o `streamUrl` tem o prefixo que o PLAYER reconhece', () => {
  // =======================================================================
  // O OUTRO CONTRATO: COM O PLAYER
  // =======================================================================
  // O player reconhece `bandcamp:` e chama a rota de audio. **O formato e
  // `bandcamp:<band_id>:<track_id>`** — e a ORDEM importa.
  const t = mapBandcampTrack(ITEM);

  assert.equal(t.streamUrl, 'bandcamp:987:1234567',
    'o `streamUrl` mudou de forma — o player nao vai reconhecer o prefixo');
});

test('a duracao vem ZERO, e o comentario diz por que', () => {
  // *"a busca nao devolve duracao; vem no detalhe"*.
  //
  // **Zero aqui e o certo** — e o teste registra, para ninguem tratar o zero
  // como ausencia de dado.
  const t = mapBandcampTrack(ITEM);
  assert.equal(t.durationSeconds, 0,
    'a duracao deixou de vir zero — se a busca passou a devolve-la, atualize o comentario');
});

test('o mapeamento RECUSA o que nao da para tocar', () => {
  // =======================================================================
  // OS TRES CAMPOS OBRIGATORIOS
  // =======================================================================
  // Sem `id`, sem `name` ou sem `band_id`, **nao ha como montar o `streamUrl`**
  // — e devolver um item quebrado seria pior que devolver nada.
  assert.equal(mapBandcampTrack(null), null, 'deveria recusar `null`');
  assert.equal(mapBandcampTrack(undefined), null, 'deveria recusar `undefined`');
  assert.equal(mapBandcampTrack({}), null, 'deveria recusar objeto vazio');

  assert.equal(mapBandcampTrack({ name: 'X', band_id: 1 }), null,
    'deveria recusar item SEM id');
  assert.equal(mapBandcampTrack({ id: 1, band_id: 1 }), null,
    'deveria recusar item SEM name');
  assert.equal(mapBandcampTrack({ id: 1, name: 'X' }), null,
    'deveria recusar item SEM band_id — sem ele nao ha `streamUrl`');
  assert.equal(mapBandcampTrack({ id: 1, name: 'X', band_id: 0 }), null,
    'deveria recusar `band_id: 0` — a API de detalhe recusa esse valor');
});

test('a capa usa o `art_id`, e o formato e o do Bandcamp', () => {
  const t = mapBandcampTrack(ITEM);
  assert.ok(t.artworkUrl, 'o item valido tem de ter capa');
  assert.match(t.artworkUrl, /art|bcbits|\d+/, 'a capa nao parece uma URL do Bandcamp');
});

test('o criador cai para o album, e depois para "Bandcamp"', () => {
  // =======================================================================
  // A CADEIA DE FALLBACK, MEDIDA
  // =======================================================================
  // **Uma busca do Bandcamp nem sempre traz o nome da banda** — mas sempre
  // traz o nome do album, ou nada.
  assert.equal(mapBandcampTrack({ ...ITEM, band_name: undefined }).creator, 'O Album',
    'sem o nome da banda, devia cair para o album');
  assert.equal(
    mapBandcampTrack({ ...ITEM, band_name: undefined, album_name: undefined }).creator,
    'Bandcamp',
    'sem banda e sem album, devia cair para "Bandcamp"');
});

test('o `isBandcampConfigured` responde, e nao quebra', () => {
  // O Bandcamp **nao exige chave** — e faz parte dos 11 provedores ativos sem
  // configuracao, medidos no P0. Este teste so confirma que a funcao existe e
  // devolve um booleano.
  const v = isBandcampConfigured();
  assert.equal(typeof v, 'boolean',
    '`isBandcampConfigured` tem de devolver booleano');
});
