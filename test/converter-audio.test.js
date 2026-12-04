/**
 * language: JavaScript (ESM) — a conversao do audio baixado, antes do modulo existir
 * file: test/converter-audio.test.js
 *
 * ===========================================================================
 * O DEFEITO, medido com `ffprobe`
 * ===========================================================================
 * *O operador:* ***«alguns downloads estao vindo em m4a e ai nao da pra escutar
 * as musicas baixadas se nao vir em mp3».***
 *
 * ***E os ficheiros estao PERFEITOS:***
 *
 *     Djonga - MELHOR-QUE-ONTEM.m4a ... codec=aac · 210.57 s · sem um erro
 *     Felipe-e-Rodrigo - Pos-Ao-Vivo .... codec=aac · 174.57 s · sem um erro
 *
 * ***Logo o defeito nao esta no download — esta no leitor DELE.*** *E a cura e'
 * um ficheiro pior:*
 *
 *     m4a -> mp3 192k ... 3,25 MB -> 4,82 MB  (+48%)  · e' 2.a geracao de perda
 *
 * *Por isso o formato passa a ser **escolhido**:* *MP3 por omissao (o operador
 * precisa), e M4A remuxado (`-c copy`, sem perda) para quem quiser.
 *
 * ===========================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FORMATOS_DE_AUDIO,
  normalizarFormato,
  argumentosDoFfmpeg,
  extensaoDoFormato,
} from '../electron/converter-audio.mjs';

// ---------------------------------------------------------------------------
// OS DOIS FORMATOS
// ---------------------------------------------------------------------------
test('***ha exactamente DOIS formatos — mp3 e m4a***', () => {
  assert.deepEqual([...FORMATOS_DE_AUDIO], ['mp3', 'm4a']);
});

test('***a omissao e' + "'" + ' o MP3 — *e' + "'" + ' o que o operador pediu***', () => {
  // *o defeito era ele nao conseguir ouvir; *o MP3 e' o que abre em tudo*
  assert.equal(normalizarFormato(undefined), 'mp3');
  assert.equal(normalizarFormato(''), 'mp3');
  assert.equal(normalizarFormato(null), 'mp3');
});

test('***aceita maiusculas e o nome antigo `aac`***', () => {
  assert.equal(normalizarFormato('MP3'), 'mp3');
  assert.equal(normalizarFormato('  M4a '), 'm4a');
  assert.equal(normalizarFormato('aac'), 'm4a');
});

test('***um formato estranho cai no MP3***', () => {
  // *o utilizador ja' nao consegue ouvir o m4a — *nao lhe negamos o mp3 por engano*
  for (const podre of ['wav', 'flac', 42, {}, []]) {
    assert.equal(normalizarFormato(podre), 'mp3', `«${JSON.stringify(podre)}»`);
  }
});

// ---------------------------------------------------------------------------
// A LINHA DE COMANDO
// ---------------------------------------------------------------------------
test('***o MP3 transcodifica com o libmp3lame a 192k***', () => {
  const { args, extensao } = argumentosDoFfmpeg('mp3');
  assert.equal(extensao, 'mp3');
  assert.ok(args.includes('libmp3lame'), 'sem o encoder o ffmpeg nao produz mp3');
  assert.ok(args.includes('-b:a'), 'sem o bitrate o mp3 sai com o padrao');
  assert.ok(args.includes('192k'));
  assert.equal(args[args.indexOf('-b:a') + 1], '192k');
});

test('***o M4A e' + "'" + ' REMUX — `-c copy`, sem tocar no audio***', () => {
  // *o ficheiro ja' esta' bom; *so' se reescreve o indice*
  const { args, extensao } = argumentosDoFfmpeg('m4a');
  assert.equal(extensao, 'm4a');
  assert.ok(args.includes('copy'), 'o m4a tem de ser `-c copy`, nunca recomprimir');
  assert.ok(!args.includes('libmp3lame'), 'o m4a nao pode passar pelo encoder de mp3');
});

test('***os dois removem o video (`-vn`) — senao sai um ficheiro maior***', () => {
  for (const formato of FORMATOS_DE_AUDIO) {
    assert.ok(argumentosDoFfmpeg(formato).args.includes('-vn'),
      `«${formato}» sem -vn pode trazer a imagem do video`);
  }
});

test('***os dois pedem para sobrescrever (`-y`) — senao o ffmpeg pergunta***', () => {
  // *o ffmpeg sem `-y` espera por uma resposta num stdin que nao existe, e trava*
  for (const formato of FORMATOS_DE_AUDIO) {
    assert.ok(argumentosDoFfmpeg(formato).args.includes('-y'),
      `«${formato}» sem -y pode ficar a espera de resposta`);
  }
});

test('***a extensao acompanha o formato, sem maiusculas***', () => {
  assert.equal(extensaoDoFormato('mp3'), 'mp3');
  assert.equal(extensaoDoFormato('m4a'), 'm4a');
  assert.equal(extensaoDoFormato('MP3'), 'mp3');
  assert.equal(extensaoDoFormato('lixo'), 'mp3');
});

// ---------------------------------------------------------------------------
// A REGRA QUE O OPERADOR SENTIU
// ---------------------------------------------------------------------------
test('***o MP3 NUNCA e' + "'" + ' `copy` — seria um mp3 falso com conteudo aac***', () => {
  // *A armadilha: o ffmpeg aceita `-c copy` e escreve AAC dentro de um `.mp3`.
  // O ficheiro chama-se mp3, o leitor do utilizador tenta descodificar mp3,
  // e o resultado e' exactamente o defeito que ele reportou.*
  const { args } = argumentosDoFfmpeg('mp3');
  assert.ok(!args.includes('copy'),
    'um `.mp3` com `-c copy` tem AAC por dentro — *o mesmo defeito com outro nome*');
});
