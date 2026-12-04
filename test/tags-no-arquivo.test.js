// language: JavaScript
//
// O ARQUIVO BAIXADO SAI COM TAG? — medido gravando um arquivo de verdade
// ---------------------------------------------------------------------------
// Os 22 testes do modulo provam a MATEMATICA dos bytes. Nao provam que o
// caminho de gravacao do Electron usa o modulo — que e o defeito que o cofre
// registra cinco vezes: funcao pronta, ninguem chama.
//
// Esta sonda grava um arquivo em disco, le de volta, e verifica o que esta
// DENTRO dele.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { comTagId3, metadadosDoItem, podeEscreverTag } from '../src/tags-de-audio.mjs';

/** Um MP3 minimo: frame sync 0xFFE + corpo reconhecivel. */
function mp3Minimo() {
  return Buffer.concat([Buffer.from([0xFF, 0xFB, 0x90, 0x00]), Buffer.alloc(2048, 0x41)]);
}

test('o arquivo gravado comeca com ID3 e o audio continua intacto no fim', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'roquetify-tag-'));
  try {
    const audio = mp3Minimo();
    const meta = metadadosDoItem(
      { name: 'Blinding Lights', creator: 'The Weeknd', artistNames: ['The Weeknd'],
        album: 'After Hours', releaseDate: '2020-03-20' },
      { comentario: 'youtube-music' },
    );

    const r = comTagId3(audio, meta);
    assert.equal(r.escreveu, true);

    const caminho = join(pasta, 'faixa.mp3');
    writeFileSync(caminho, r.bytes);
    const lido = readFileSync(caminho);

    // 1. O cabecalho
    assert.equal(lido.subarray(0, 3).toString('ascii'), 'ID3');
    assert.equal(lido[3], 0x04, 'versao 2.4');
    assert.equal(lido[4], 0x00);

    // 2. O audio original tem de estar no fim, BYTE A BYTE
    assert.equal(Buffer.compare(lido.subarray(lido.length - audio.length), audio), 0,
      'o audio nao pode ser alterado por causa da tag');

    // 3. Os campos chegaram ao arquivo
    const texto = lido.toString('utf8');
    for (const campo of ['Blinding Lights', 'The Weeknd', 'After Hours', '2020', 'youtube-music']) {
      assert.ok(texto.includes(campo), `o arquivo gravado devia conter "${campo}"`);
    }
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});

test('o tamanho declarado no cabecalho bate com o CORPO do ID3', () => {
  // Se o syncsafe estiver errado, o leitor nao acha frame nenhum — o arquivo
  // "tem tag" e nao mostra tag.
  //
  // A CONTA, escrita porque eu errei ela aqui: o tamanho do cabecalho ID3 conta
  // **so o corpo do ID3**, nao o arquivo inteiro. O audio que vem DEPOIS da
  // tag nao entra na conta.
  //
  // Medido: 28 !== 2080 na primeira versao deste teste. 2080 era
  // `lido.length - 10`, que inclui os 2048 bytes de audio. O certo e
  // `lido.length - 10 - audio.length`.
  const audio = mp3Minimo();
  const r = comTagId3(audio, { titulo: 'T', artista: 'A' });
  const lido = r.bytes;

  const declarado = ((lido[6] << 21) | (lido[7] << 14) | (lido[8] << 7) | lido[9]) >>> 0;
  const corpoDoId3 = lido.length - 10 - audio.length;

  assert.equal(declarado, corpoDoId3,
    'o tamanho do cabecalho e o corpo do ID3, SEM o audio e SEM os proprios 10 bytes');
  assert.ok(declarado > 0, 'um corpo de tamanho zero nao teria frame');
  // E o audio tem de comecar exatamente onde o ID3 termina.
  assert.equal(Buffer.compare(lido.subarray(10 + declarado), audio), 0,
    'o audio comeca logo depois do bloco de tag');
});

test('o arquivo COM tag nao comeca mais pelo frame de MPEG', () => {
  // O `0xFF` do frame de MPEG movido para depois do ID3 e o que faz o player
  // ler o metadado em vez de tratar o cabecalho como lixo.
  const audio = mp3Minimo();
  assert.equal(audio[0], 0xFF, 'o MP3 cru comeca com o frame sync');
  const r = comTagId3(audio, { titulo: 'T' });
  assert.notEqual(r.bytes[0], 0xFF);
  assert.equal(r.bytes[0], 0x49, '"I" de ID3');
});

test('Ogg e recusado com motivo, e o arquivo sai identico', () => {
  // Corromper o audio do usuario para "ter tag" seria trocar o certo pelo bonito.
  const ogg = Buffer.concat([Buffer.from('OggS', 'ascii'), Buffer.alloc(512, 0x42)]);
  const veredito = podeEscreverTag(ogg);
  assert.equal(veredito.pode, false);
  assert.equal(veredito.motivo, 'exigiria-reescrever-o-container');

  const r = comTagId3(ogg, { titulo: 'T' });
  assert.equal(r.escreveu, false);
  assert.equal(Buffer.compare(r.bytes, ogg), 0, 'o arquivo sai EXATAMENTE como entrou');
});

test('o caminho de gravacao do Electron usa o modulo de tag', async () => {
  // A ligacao e o que importa: modulo testado e nao chamado nao muda nada.
  const fonte = readFileSync(
    new URL('../electron/main.mjs', import.meta.url), 'utf8');

  assert.match(fonte, /from "\.\.\/src\/tags-de-audio\.mjs"/,
    'o main.mjs tem de importar o modulo de tag');
  assert.match(fonte, /comTagId3\(/,
    'o main.mjs tem de CHAMAR comTagId3 antes de gravar');
  // =========================================================================
  // 2026-10-28 — a variavel mudou de nome; a regra nao
  // =========================================================================
  // *Este assert prendia a REGRA a um nome de variavel:*
  //
  //     writeFile(destino, tag.bytes)
  //
  // ***E o `destino` passou a ser `destinoFinal`,*** *porque a extensao do
  // ficheiro tem de ser decidida ANTES do nome (era ela que fazia um MP3 sair
  // chamado `.m4a`).* *O nome da variavel e' detalhe; o que este teste guarda e'
  // outra coisa:*
  //
  //     o que se grava e' `tag.bytes`, e nunca `bytes` crus
  //
  // *Por isso a expressao olha para o SEGUNDO argumento, seja qual for o nome do
  // primeiro.*
  // =========================================================================
  assert.match(fonte, /writeFile\(\s*\w+,\s*tag\.bytes\s*\)/,
    'o que se grava tem de ser o resultado do modulo, nao os bytes crus');
  assert.doesNotMatch(fonte, /writeFile\(\s*\w+,\s*(original|bytes)\s*\)/,
    'ha uma gravacao a escrever os bytes CRUS — *e o arquivo sai sem metadado*');
  assert.match(fonte, /tag:\s*\{/,
    'a resposta tem de dizer se a tag foi escrita — silencio viraria "o app nao marca"');
});

test('o app.js manda os metadados que o nome do arquivo nao usa', async () => {
  // `artista` e `titulo` ja viajavam pelo NOME. Album, ano, genero e a lista de
  // artistas nao tinham por que viajar — e sem eles o arquivo sai com o nome
  // certo e sem metadado dentro.
  const fonte = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  const bloco = fonte.slice(fonte.indexOf('salvarDownload({'));
  const trecho = bloco.slice(0, 1400);

  for (const campo of ['artistNames', 'album', 'ano', 'comentario']) {
    assert.ok(trecho.includes(campo),
      `o pedido de download tem de mandar "${campo}"`);
  }
});
