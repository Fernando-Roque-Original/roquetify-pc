// language: JavaScript
//
// AS FONTES CANDIDATAS DE UMA FAIXA — o diagnostico que hoje e invisivel
// ---------------------------------------------------------------------------
// O Nuclear tem uma tela "Stream sources for a queued track". O Roquetify faz a
// decisao a cada faixa e **nao mostra nada**: quando resolve errado, o usuario
// nao sabe por que e o relatorio de bug chega sem dado.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA — e a parte mais importante e o que ele PROIBE
// ---------------------------------------------------------------------------
// 1. a escolhida vem primeiro;
// 2. os motivos sao uma LISTA FECHADA, nao texto livre;
// 3. **URL assinada NAO entra** — nem token, nem cookie, nem chave;
// 4. duracao e pontuacao ausentes ficam `null`, nao viram 0;
// 5. o relatorio DIZ que nao carrega credencial;
// 6. o texto e o mesmo para a tela e para o log.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  relatorioDeFontes,
  idPublico,
  linhaDeTexto,
  MOTIVO,
  EXPLICACAO,
} from '../src/fontes-candidatas.mjs';

// =========================================================================
// O QUE NAO PODE VAZAR — a guarda principal
// =========================================================================

test('URL ASSINADA nao entra no relatorio', () => {
  // O cofre proibe. E ha razao pratica: uma URL assinada vaza credencial e
  // expira em minutos — guarda-la produziria um relatorio que nao serve nem
  // para reproduzir o problema.
  const r = relatorioDeFontes({
    pedido: { titulo: 'X', artista: 'Y' },
    candidatas: [{
      source: 'deezer',
      id: 'https://cdn-proxy-1.dzcdn.net/mobile/1/abc?hdnea=exp=123~acl=/x*~hmac=deadbeef',
      streamUrl: 'https://exemplo/audio.mp3?token=segredo',
      durationSeconds: 200,
    }],
    escolhida: null,
  });

  const texto = JSON.stringify(r);
  assert.ok(!texto.includes('hdnea'), 'nao pode conter hdnea');
  assert.ok(!texto.includes('hmac='), 'nao pode conter hmac');
  assert.ok(!texto.includes('token='), 'nao pode conter token');
  assert.ok(!texto.includes('cdn-proxy'), 'nao pode conter host de CDN assinado');
  assert.equal(r.candidatas[0].id, null, 'id que parece URL assinada vira null');
});

test('o relatorio DECLARA que nao carrega credencial nem URL assinada', () => {
  // Quem guarda o relatorio para um bug report precisa poder conferir.
  const r = relatorioDeFontes({ pedido: {}, candidatas: [] });
  assert.equal(r.contemCredencial, false);
  assert.equal(r.contemUrlAssinada, false);
});

test('idPublico aceita identificadores publicos', () => {
  assert.equal(idPublico({ videoId: 'dQw4w9WgXcQ' }), 'youtube:dQw4w9WgXcQ');
  assert.equal(idPublico({ isrc: 'BRXXX2000001' }), 'isrc:BRXXX2000001');
  assert.equal(idPublico({ remoteId: '12345' }), 'remoto:12345');
  assert.equal(idPublico({ id: 'abc123' }), 'id:abc123');
});

test('idPublico RECUSA o que parece segredo', () => {
  assert.equal(idPublico({ id: 'x?token=abc' }), null);
  assert.equal(idPublico({ id: 'https://host/x' }), null);
  assert.equal(idPublico({ id: 'x'.repeat(300) }), null, 'id absurdamente longo e recusado');
  assert.equal(idPublico(null), null);
});

test('a chave do videoId tem precedencia sobre o id generico', () => {
  // O `videoId` e o identificador publico mais direto do YouTube; o `id` pode
  // ser interno.
  assert.equal(idPublico({ id: 'interno', videoId: 'publico' }), 'youtube:publico');
});

// =========================================================================
// A ESTRUTURA
// =========================================================================

test('a escolhida vem SEMPRE primeiro', () => {
  const escolhida = { source: 'youtube-music', videoId: 'abc', durationSeconds: 200, matchScore: 655 };
  const r = relatorioDeFontes({
    pedido: { titulo: 'X', artista: 'Y', duracaoSegundos: 200 },
    candidatas: [
      { source: 'soundcloud', durationSeconds: 400, matchScore: 300 },
      escolhida,
      { source: 'audius', durationSeconds: 199, matchScore: 640 },
    ],
    escolhida,
  });
  assert.equal(r.candidatas[0].motivo, MOTIVO.ESCOLHIDA);
  assert.equal(r.candidatas[0].fonte, 'youtube-music');
  assert.equal(r.escolhida.fonte, 'youtube-music');
});

test('a escolhida e reconhecida por CONTEUDO, nao por referencia', () => {
  // =====================================================================
  // ESTE TESTE EXISTE POR CAUSA DE UM DEFEITO MEDIDO NO SERVIDOR REAL
  // =====================================================================
  // A primeira versao comparava com `c === escolhida`. No `resolveMusic`, a
  // escolhida e o item da lista sao objetos DIFERENTES com os mesmos dados —
  // construidos em dois lugares do codigo.
  //
  // O resultado, medido com `GET /api/music-resolve`:
  //
  //     "escolhida": null
  //     "candidatas": [{ "motivo": "pontuacao-menor",
  //                      "explicacao": "pontuou menos que a escolhida" }]
  //
  // **O relatorio dizia que a faixa que estava TOCANDO foi recusada.**
  //
  // Um relatorio que afirma o contrario do que aconteceu e pior que nenhum:
  // manda o usuario procurar o problema no lugar errado.
  const naLista = { source: 'youtube-music', videoId: 'J7p4bzqLvCw', durationSeconds: 202 };
  const outraReferencia = { source: 'youtube-music', videoId: 'J7p4bzqLvCw', durationSeconds: 202 };

  // Sao objetos DIFERENTES — e por isso a comparacao por `===` falhava.
  assert.notEqual(naLista, outraReferencia);

  const r = relatorioDeFontes({
    pedido: { titulo: 'Blinding Lights', artista: 'The Weeknd', duracaoSegundos: 200 },
    candidatas: [naLista],
    escolhida: outraReferencia,
  });

  assert.ok(r.escolhida, 'a escolhida tem de ser reconhecida');
  assert.equal(r.escolhida.id, 'youtube:J7p4bzqLvCw');
  assert.equal(r.escolhida.motivo, MOTIVO.ESCOLHIDA);
  assert.equal(r.recusadas, 0, 'a escolhida nao pode ser contada como recusada');
});

test('duas fontes DIFERENTES com a mesma origem nao se confundem', () => {
  // Duas candidatas do YouTube Music sao coisas diferentes. Sem identificador
  // dos dois lados, nao da para afirmar que sao a mesma — e assumir seria o
  // erro oposto, igualmente ruim.
  const r = relatorioDeFontes({
    pedido: {},
    candidatas: [{ source: 'youtube-music', videoId: 'aaa' }, { source: 'youtube-music', videoId: 'bbb' }],
    escolhida: { source: 'youtube-music', videoId: 'bbb' },
  });
  assert.equal(r.escolhida.id, 'youtube:bbb');
  assert.equal(r.recusadas, 1, 'a outra continua recusada');
});

test('a escolhida AUSENTE da lista entra, e nao some', () => {
  const r = relatorioDeFontes({
    pedido: {},
    candidatas: [{ source: 'soundcloud', videoId: 'x' }],
    escolhida: { source: 'youtube-music', videoId: 'y' },
  });
  assert.equal(r.total, 2, 'a escolhida entra na lista');
  assert.equal(r.candidatas[0].motivo, MOTIVO.ESCOLHIDA);
  assert.equal(r.escolhida.id, 'youtube:y');
});

test('as recusadas vem depois, e sao contadas', () => {
  // As candidatas carregam IDENTIFICADOR: duas fontes sem identificador comum
  // nao podem ser afirmadas como a mesma, e o modulo se recusa a supor.
  const escolhida = { source: 'audius', remoteId: 'esc', durationSeconds: 200 };
  const r = relatorioDeFontes({
    pedido: {},
    candidatas: [escolhida, { source: 'b', remoteId: 'b1' }, { source: 'c', remoteId: 'c1' }],
    escolhida,
  });
  assert.equal(r.total, 3);
  assert.equal(r.recusadas, 2);
  assert.equal(r.escolhida.fonte, 'audius');
});

test('os motivos sao uma LISTA FECHADA, com explicacao em portugues', () => {
  // Motivo em texto livre vira "outro" em 90% dos casos, e "outro" nao
  // diagnostica nada.
  for (const chave of Object.keys(MOTIVO)) {
    assert.ok(EXPLICACAO[MOTIVO[chave]],
      `o motivo "${chave}" precisa de explicacao legivel`);
  }
  const r = relatorioDeFontes({
    pedido: {},
    candidatas: [{ source: 'a', motivo: MOTIVO.PREVIA }, { source: 'b', motivo: MOTIVO.TRUNCADA }],
    escolhida: null,
  });
  assert.equal(r.candidatas.find((l) => l.fonte === 'a').explicacao, 'so entrega previa, nao a gravacao');
  assert.equal(r.candidatas.find((l) => l.fonte === 'b').explicacao, 'entrega truncada');
});

test('motivo nao catalogado nao derruba o relatorio', () => {
  const r = relatorioDeFontes({
    pedido: {},
    candidatas: [{ source: 'a', motivo: 'motivo-inventado' }],
    escolhida: null,
  });
  assert.equal(r.candidatas[0].explicacao, 'motivo nao catalogado');
});

// =========================================================================
// NULOS QUE NAO VIRAM ZERO
// =========================================================================

test('duracao e pontuacao ausentes ficam null, nao 0', () => {
  // `0` seria uma afirmacao falsa: "esta fonte declarou duracao zero".
  const r = relatorioDeFontes({
    pedido: { titulo: 'X' },
    candidatas: [{ source: 'a' }],
    escolhida: null,
  });
  assert.equal(r.candidatas[0].duracaoSegundos, null);
  assert.equal(r.candidatas[0].pontuacao, null);
  assert.equal(r.pedido.duracaoSegundos, null);
});

test('fonte sem nome vira "desconhecida" em vez de undefined', () => {
  const r = relatorioDeFontes({ pedido: {}, candidatas: [{}], escolhida: null });
  assert.equal(r.candidatas[0].fonte, 'desconhecida');
});

test('o pedido carrega o que foi PEDIDO, nao o que veio', () => {
  const r = relatorioDeFontes({
    pedido: { titulo: 'Blinding Lights', artista: 'The Weeknd', duracaoSegundos: 200 },
    candidatas: [],
  });
  assert.equal(r.pedido.titulo, 'Blinding Lights');
  assert.equal(r.pedido.duracaoSegundos, 200);
});

// =========================================================================
// O TEXTO
// =========================================================================

test('linhaDeTexto diz a fonte e quantas foram recusadas', () => {
  const escolhida = { source: 'audius', remoteId: 'esc', durationSeconds: 200 };
  const r = relatorioDeFontes({
    pedido: { titulo: 'X', duracaoSegundos: 200 },
    candidatas: [escolhida, { source: 'b', remoteId: 'b1' }],
    escolhida,
  });
  const t = linhaDeTexto(r);
  assert.ok(t.includes('audius'), 'diz de onde esta tocando');
  assert.ok(t.includes('1 recusada'), 'diz quantas foram recusadas');
  assert.ok(t.includes('200s'), 'diz a duracao pedida');
});

test('sem escolhida, o texto diz isso em vez de ficar vazio', () => {
  const r = relatorioDeFontes({ pedido: {}, candidatas: [{ source: 'a' }], escolhida: null });
  assert.match(linhaDeTexto(r), /Nenhuma fonte entregou/i);
});

test('sem candidatas, o texto tambem diz — nao devolve string vazia', () => {
  const r = relatorioDeFontes({ pedido: {}, candidatas: [] });
  assert.equal(linhaDeTexto(r), 'Nenhuma fonte foi consultada para esta faixa.');
});

test('o texto NAO contem segredo, mesmo com candidata suja', () => {
  const r = relatorioDeFontes({
    pedido: { titulo: 'X' },
    candidatas: [{ source: 'a', id: 'https://x/y?token=zzz' }],
    escolhida: null,
  });
  const t = linhaDeTexto(r);
  assert.ok(!t.includes('token'), 'o texto tambem nao pode vazar');
  assert.ok(!t.includes('https://'), 'nem host');
});

// =========================================================================
// ENTRADA INVALIDA
// =========================================================================

test('entrada invalida devolve relatorio vazio, nao excecao', () => {
  for (const entrada of [undefined, null, {}, { candidatas: null }]) {
    const r = relatorioDeFontes(entrada ?? {});
    assert.equal(r.total, 0);
    assert.equal(r.escolhida, null);
    assert.equal(r.candidatas.length, 0);
  }
});
