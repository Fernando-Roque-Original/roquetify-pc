// language: JavaScript
//
// TAGS ID3 — o que o Spotube faz e o Roquetify nao fazia
// ---------------------------------------------------------------------------
// O README do Spotube lista: *"Freely downloadable tracks with **tagged
// metadata**"*.
//
// O Roquetify baixa o arquivo (ADR-004, provado em runtime) e **nao escreve
// nada dentro dele**. Quem abrir o arquivo num player de terceiro ve "faixa sem
// artista".
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o inteiro SYNC SAFE — o detalhe que estraga tudo se ignorado;
// 2. o cabecalho ID3v2.4 com tamanho que NAO conta os proprios 10 bytes;
// 3. a estrutura de frame: id + tamanho + encoding + texto;
// 4. a escolha de formato pelo CONTEUDO, nao pela extensao;
// 5. as RECUSAS explicitas: Vorbis e MP4 exigem reescrever o container;
// 6. nunca sobrepor um ID3 que ja existe.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  syncsafe,
  frameDeTexto,
  blocoId3,
  familiaDeTag,
  podeEscreverTag,
  comTagId3,
  metadadosDoItem,
} from '../src/tags-de-audio.mjs';

/** Um MP3 minimo: frame sync 0xFFE + bytes quaisquer. */
function mp3(extra = 32) {
  return Buffer.concat([Buffer.from([0xFF, 0xFB, 0x90, 0x00]), Buffer.alloc(extra, 0x41)]);
}

/** Um Ogg minimo: "OggS" + resto. */
function ogg(extra = 32) {
  return Buffer.concat([Buffer.from('OggS', 'ascii'), Buffer.alloc(extra, 0x42)]);
}

// =========================================================================
// O SYNC SAFE — o detalhe que produz arquivo que "abre e mostra lixo"
// =========================================================================

test('syncsafe usa 7 bits por byte e nunca passa de 0x7F', () => {
  // O caso que importa: um tamanho cujo byte baixo tem o bit alto ligado.
  // Escrito normal (0x80), o player le o cabecalho errado.
  const v = syncsafe(0x80);
  assert.ok(v <= 0x7F || (v & 0xFF) <= 0x7F,
    `syncsafe(0x80) devolveu ${v.toString(16)} — o byte baixo nao pode ter o bit 7`);

  // Cada byte do resultado tem de caber em 7 bits.
  const bytes = [(v >> 21) & 0xFF, (v >> 14) & 0xFF, (v >> 7) & 0xFF, v & 0xFF];
  for (const b of bytes) {
    assert.ok(b <= 0x7F, `byte ${b.toString(16)} do syncsafe tem o bit 7 ligado`);
  }
});

test('syncsafe e a identidade para valores pequenos', () => {
  // Ate 7 bits uteis, o valor cabe no byte baixo e a codificacao e a identidade.
  for (const n of [0, 1, 0x7F, 100, 127]) {
    assert.equal(syncsafe(n), n, `syncsafe(${n}) devia ser o proprio valor`);
  }
  // A partir de 128 o valor PRECISA de dois bytes — e nao e mais a identidade.
  // (Este e o caso que um bug real quebrou: devolvia 0.)
  //
  // A CONTA, escrita para nao errar de novo:
  //     128 = 0b1000_0000
  //     grupo baixo (7 bits)  = 0b000_0000 = 0x00
  //     grupo seguinte        = 0b000_0001 = 0x01
  //     empacotado: 0x01 no byte do meio, 0x00 no byte baixo -> 0x0100 = 256
  assert.notEqual(syncsafe(128), 128, '128 nao cabe em 7 bits');
  assert.equal(syncsafe(128), 0x0100, '128 -> 0x0100 (256)');
});

test('syncsafe limita em vez de estourar', () => {
  assert.equal(syncsafe(-5), 0, 'negativo vira zero');
  // Acima do teto satura. O resultado e o **codificado** de 0x0FFFFFFF —
  // quatro bytes de 7 bits, nao o valor original.
  assert.equal(syncsafe(1e20), 0x7F7F7F7F,
    'satura em 28 bits, que codificados sao 0x7F7F7F7F');
  assert.equal(syncsafe(0x0FFFFFFF), 0x7F7F7F7F);
});

test('syncsafe e reversivel no que o ID3 aceita', () => {
  // O valor que um leitor extrai tem de voltar ao original. **Um bug real
  // morava aqui**: com a formula errada, `syncsafe(128)` devolvia 0.
  function dessincronizar(v) {
    return ((v >>> 24) & 0x7F) << 21 | ((v >>> 16) & 0x7F) << 14 | ((v >>> 8) & 0x7F) << 7 | (v & 0x7F);
  }
  for (const n of [0, 1, 127, 128, 300, 4096, 65535, 100000, 0x0FFFFFFF]) {
    assert.equal(dessincronizar(syncsafe(n)), n, `ida e volta falhou para ${n}`);
  }
});

// =========================================================================
// O FRAME
// =========================================================================

test('frameDeTexto monta id + tamanho + encoding + texto', () => {
  const f = frameDeTexto('TIT2', 'Blinding Lights');
  assert.ok(f, 'o frame tem de existir');
  assert.equal(f.subarray(0, 4).toString('ascii'), 'TIT2');

  const tamanho = ((f[4] << 21) | (f[5] << 14) | (f[6] << 7) | f[7]) >>> 0;
  assert.equal(tamanho, f.length - 10, 'o tamanho e o corpo, sem o cabecalho de 10');

  assert.equal(f[10], 0x03, 'encoding 3 = UTF-8 no ID3v2.4');
  assert.equal(f[11], 0x00, 'flags zeradas');
  assert.equal(f[12], 0x00, 'flags zeradas');
  assert.equal(f.subarray(13).toString('utf8'), 'Blinding Lights');
});

test('frameDeTexto aceita acento sem corromper', () => {
  // "Canção" com cedilha e til — se o encoding estivesse errado, sairia lixo.
  const f = frameDeTexto('TIT2', 'Canção de Amor');
  assert.equal(f.subarray(13).toString('utf8'), 'Canção de Amor');
});

test('frameDeTexto recusa id invalido e valor vazio', () => {
  assert.equal(frameDeTexto('tit2', 'x'), null, 'id minusculo nao e TXXX de texto');
  assert.equal(frameDeTexto('XX', 'x'), null, 'id curto demais');
  assert.equal(frameDeTexto('TIT2', ''), null, 'valor vazio nao vira frame');
  assert.equal(frameDeTexto('TIT2', '   '), null, 'so espaco tambem nao');
  assert.equal(frameDeTexto('TIT2', null), null);
});

test('frameDeTexto remove NUL do valor', () => {
  // Um NUL dentro do texto cortaria o campo no leitor.
  const f = frameDeTexto('TIT2', 'Antes\0Depois');
  assert.equal(f.subarray(13).toString('utf8'), 'AntesDepois');
});

// =========================================================================
// O BLOCO
// =========================================================================

test('blocoId3 monta o cabecalho de 10 bytes corretamente', () => {
  const b = blocoId3({ titulo: 'X', artista: 'Y' });
  assert.equal(b.subarray(0, 3).toString('ascii'), 'ID3');
  assert.equal(b[3], 0x04, 'versao maior 4');
  assert.equal(b[4], 0x00, 'versao menor 0');
  assert.equal(b[5], 0x00, 'sem flags');

  const tamanho = ((b[6] << 21) | (b[7] << 14) | (b[8] << 7) | b[9]) >>> 0;
  assert.equal(tamanho, b.length - 10,
    'o tamanho do cabecalho NAO conta os proprios 10 bytes');
});

test('blocoId3 sem campo util devolve null, nao cabecalho vazio', () => {
  // Cabecalho sem frame e tratado como arquivo danificado por alguns players.
  assert.equal(blocoId3({}), null);
  assert.equal(blocoId3(), null);
  assert.equal(blocoId3({ titulo: '' }), null);
  assert.equal(blocoId3({ titulo: '   ', artista: null }), null);
});

test('blocoId3 extrai o ano de formatos diferentes', () => {
  for (const entrada of ['2020-03-20', '2020', 'Remasterizado 2020', '']) {
    const b = blocoId3({ titulo: 'T', ano: entrada });
    const txt = b.toString('utf8');
    if (entrada) assert.ok(txt.includes('2020'), `devia conter 2020 em "${entrada}"`);
  }
});

// =========================================================================
// A ESCOLHA — pelo CONTEUDO, nao pela extensao
// =========================================================================

test('familiaDeTag reconhece MP3, Ogg, FLAC e MP4', () => {
  assert.equal(familiaDeTag(mp3()).familia, 'id3');
  assert.equal(familiaDeTag(ogg()).familia, 'vorbis');
  assert.equal(familiaDeTag(Buffer.concat([Buffer.from('fLaC'), Buffer.alloc(8)])).familia, 'vorbis');
  assert.equal(familiaDeTag(Buffer.concat([Buffer.alloc(4), Buffer.from('ftyp'), Buffer.alloc(8)])).familia, 'mp4');
});

test('familiaDeTag NAO sobrepoe um ID3 que ja existe', () => {
  // Reescrever apagaria o metadado que ja esta la.
  const comId3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(16)]);
  const r = familiaDeTag(comId3);
  assert.equal(r.familia, null);
  assert.equal(r.motivo, 'ja-tem-id3');
});

test('familiaDeTag recusa arquivo curto em vez de adivinhar', () => {
  assert.equal(familiaDeTag(Buffer.alloc(3)).familia, null);
  assert.equal(familiaDeTag(null).familia, null);
  assert.equal(familiaDeTag(Buffer.alloc(0)).motivo, 'curto-demais');
});

test('podeEscreverTag diz SIM para MP3 e NAO para os que exigem reescrever', () => {
  assert.equal(podeEscreverTag(mp3()).pode, true);

  const o = podeEscreverTag(ogg());
  assert.equal(o.pode, false);
  assert.equal(o.motivo, 'exigiria-reescrever-o-container',
    'a recusa tem de ser explicita, com motivo — nao um silencio');

  const m = podeEscreverTag(Buffer.concat([Buffer.alloc(4), Buffer.from('ftyp'), Buffer.alloc(8)]));
  assert.equal(m.pode, false);
  assert.equal(m.motivo, 'exigiria-reescrever-o-container');
});

// =========================================================================
// A MONTAGEM
// =========================================================================

test('comTagId3 poe o bloco NA FRENTE e preserva o audio inteiro', () => {
  const audio = mp3(64);
  const r = comTagId3(audio, { titulo: 'T', artista: 'A' });

  assert.equal(r.escreveu, true);
  assert.equal(r.bytes.subarray(0, 3).toString('ascii'), 'ID3',
    'o bloco vai no inicio, antes do primeiro frame');
  // O audio original tem de estar intacto no fim, byte a byte.
  assert.deepEqual(r.bytes.subarray(r.bytes.length - audio.length), audio);
});

test('comTagId3 NAO corrompe Ogg nem MP4', () => {
  // Corromper o audio do usuario para "ter tag" seria trocar o certo pelo bonito.
  const o = ogg();
  const r = comTagId3(o, { titulo: 'T' });
  assert.equal(r.escreveu, false);
  assert.deepEqual(r.bytes, o, 'o arquivo tem de sair EXATAMENTE como entrou');
  assert.equal(r.motivo, 'exigiria-reescrever-o-container');
});

test('comTagId3 nao escreve quando nao ha campo', () => {
  const audio = mp3();
  const r = comTagId3(audio, {});
  assert.equal(r.escreveu, false);
  assert.equal(r.motivo, 'sem-campo-util');
  assert.deepEqual(r.bytes, audio);
});

test('o arquivo com tag continua comecando por ID3, nao por 0xFF', () => {
  const r = comTagId3(mp3(), { titulo: 'T' });
  assert.notEqual(r.bytes[0], 0xFF, 'o 0xFF do frame de MPEG nao pode vir primeiro');
  assert.equal(r.bytes[0], 0x49, 'tem de comecar por "I" de ID3');
});

// =========================================================================
// OS METADADOS DO ITEM
// =========================================================================

test('metadadosDoItem junta artistas com ponto e virgula', () => {
  // Ponto e virgula e o separador do ID3 para multiplos artistas. Usar virgula
  // faria "Travis Scott, Playboi Carti" virar dois artistas errados — o MESMO
  // defeito que a correcao do `creator` do app resolveu.
  const m = metadadosDoItem({ name: 'Feat', creator: 'A', artistNames: ['A', 'B'] });
  assert.equal(m.artista, 'A; B');
  assert.equal(m.titulo, 'Feat');
});

test('metadadosDoItem cai para o creator quando nao ha lista', () => {
  const m = metadadosDoItem({ name: 'X', creator: 'So Um' });
  assert.equal(m.artista, 'So Um');
});

test('metadadosDoItem aceita extra e nao inventa campo', () => {
  const m = metadadosDoItem({ name: 'X' }, { genero: 'Rock' });
  assert.equal(m.genero, 'Rock');
  assert.equal(m.album, undefined, 'campo ausente continua ausente');
  assert.deepEqual(metadadosDoItem(), { titulo: undefined, artista: undefined,
    album: undefined, faixa: undefined, ano: undefined, genero: undefined,
    compositor: undefined });
});
