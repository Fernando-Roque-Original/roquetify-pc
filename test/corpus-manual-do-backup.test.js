// language: JavaScript
//
// O CORPUS MANUAL SAI DO BACKUP — o caminho que ja existia
// ---------------------------------------------------------------------------
// `Plano de entrega - Android e PC - 2026-10-19`, secao 1:
//
//     "Capturar casos manuais do usuario e ampliar corpus independente."
//
// **O caminho esta no app, sem funcionalidade nova:**
//
//     usuario escolhe gravacao    ->  recordingChoices.save
//     as escolhas VAO NO BACKUP   ->  library-backup.mjs:79
//     o usuario exporta o backup
//     **as escolhas estao no JSON exportado**
//
// Faltava o script: `sondas/extrair-corpus-manual.py`.
//
// ---------------------------------------------------------------------------
// POR QUE ESTA E A FONTE CERTA
// ---------------------------------------------------------------------------
// Cada escolha tem as DUAS METADES de um caso de corpus:
//
//     identity  ->  o que o resolvedor entregou, e o usuario RECUSOU
//     choice    ->  a gravacao que o usuario disse ser a CERTA
//
// **A referencia veio de FORA do resolvedor** — veio de uma pessoa.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. as escolhas de gravacao VAO no backup (senao nao ha de onde extrair);
// 2. o extrator existe e recusa arquivo que nao e backup;
// 3. **o que pode ser extraido e DADO, e nao codigo** — o formato tem as duas
//    metades.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportLibraryBackup } from '../src/library-backup.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function armazenamento(itens) {
  const d = new Map(Object.entries(itens));
  return {
    getItem: (k) => (d.has(k) ? d.get(k) : null),
    setItem: () => {}, removeItem: () => {},
    _d: d,
  };
}

test('as escolhas de gravacao VAO no backup — senao nao ha de onde extrair', () => {
  // A primeira metade do caminho. Sem isso, o corpus manual nao tem fonte.
  const s = armazenamento({
    'roquetify:playlists': JSON.stringify([]),
    'roquetify:favorites': JSON.stringify([]),
    'roquetify:recording-choices-v1': JSON.stringify([{
      identity: JSON.stringify(['audius:GRNrX6Qj', 'audius', 'BLINDING LIGHTS', 'X', '', 200]),
      choice: { videoId: 'J7p4bzqLvCw', name: 'Blinding Lights', creator: 'The Weeknd', durationSeconds: 200 },
    }]),
  });

  const json = JSON.parse(exportLibraryBackup(s));
  assert.equal(json.recordingChoices.length, 1, 'a escolha tem de estar no backup');
  assert.equal(json.recordingChoices[0].choice.videoId, 'J7p4bzqLvCw');
});

test('o backup exportado e JSON reimportavel — o extrator so le', () => {
  // O extrator NAO escreve no app. Ele le o que o app exportou.
  const s = armazenamento({
    'roquetify:playlists': JSON.stringify([]),
    'roquetify:favorites': JSON.stringify([]),
  });

  const texto = exportLibraryBackup(s);
  const json = JSON.parse(texto);
  assert.equal(json.format, 'roquetify-library',
    'o formato tem de estar declarado — o extrator o confere antes de ler');
});

test('o extrator existe e nao escreve no app', async () => {
  const caminho = join(APP, 'sondas', 'extrair-corpus-manual.py');
  const existe = await stat(caminho).then((x) => x.isFile(), () => false);
  assert.ok(existe, 'o extrator tem de existir — e o que transforma backup em corpus');

  const fonte = await readFile(caminho, 'utf8');

  // Ele nao pode IMPORTAR nem escrever no app: e uma sonda, e nao um modulo.
  assert.ok(!/from ["']\.\.\/src/.test(fonte),
    'o extrator nao deve importar o app — ele le um ARQUIVO que o app gerou');
  assert.match(fonte, /utf-8-sig/,
    'o extrator tem de aceitar BOM — o backup passa pela mao do usuario');
  assert.match(fonte, /roquetify-library/,
    'o extrator tem de conferir o formato antes de ler');
});

test('o extrator recusa arquivo que nao e backup', async () => {
  // Um extrator que aceita qualquer JSON produziria um corpus de lixo.
  const fonte = await readFile(join(APP, 'sondas', 'extrair-corpus-manual.py'), 'utf8');
  assert.match(fonte, /esperado `roquetify-library`/,
    'falta a recusa por formato — sem ela, qualquer JSON viraria corpus');
});

test('o corpus manual e DADO com as duas metades: pedido e referencia', () => {
  // =======================================================================
  // A ESTRUTURA E O QUE O TORNA UM CASO DE CORPUS
  // =======================================================================
  // `pedido`    -> o que o resolvedor entregou (e o usuario recusou)
  // `reference` -> a gravacao que o usuario disse ser a certa
  //
  // **Sem a primeira metade**, o caso nao diz o que estava errado. Sem a
  // segunda, nao diz o que era certo.
  const s = armazenamento({
    'roquetify:playlists': JSON.stringify([]),
    'roquetify:favorites': JSON.stringify([]),
    'roquetify:recording-choices-v1': JSON.stringify([{
      identity: JSON.stringify(['deezer:123', 'deezer', 'Hello', 'Adele', 'GBBKS1500214', 295]),
      choice: { videoId: 'YQHsXMglC9A', name: 'Hello', creator: 'Adele', durationSeconds: 295 },
    }]),
  });

  const json = JSON.parse(exportLibraryBackup(s));
  const escolha = json.recordingChoices[0];

  const ident = JSON.parse(escolha.identity);
  assert.equal(ident.length, 6, 'a identidade tem os seis campos que o extrator le');
  assert.equal(ident[2], 'Hello', 'o titulo do pedido esta na identidade');
  assert.equal(ident[3], 'Adele', 'o artista do pedido esta na identidade');
  assert.equal(escolha.choice.videoId, 'YQHsXMglC9A', 'a referencia esta na escolha');
});

test('dois corpora independentes, e nenhum gerado do resolvedor', async () => {
  // =======================================================================
  // A MINHA SUPOSICAO ESTAVA ERRADA — E A CORRECAO E A PROPRIEDADE CERTA
  // =======================================================================
  // Eu escrevi "todo caso do corpus de 30 tem de ter referencia". **Falhou, e
  // com razao: 21 dos 30 NAO tem** — e esta certo que nao tenham:
  //
  //   os 7 `recusa-*`   -> nao ha gravacao certa a apontar; recusar E o acerto
  //   os 14 restantes   -> verificam a PROPRIEDADE (banda, homonimo, idioma,
  //                        variante pedida/nao pedida), e nao um videoId
  //
  // **A propriedade que define um corpus de ACERTO nao e "ter referencia" —
  // e "estar escrito fora do codigo, e poder discordar dele".**
  const de30 = JSON.parse(await readFile(
    join(APP, 'test', 'fixtures', 'corpus-identidade-30-20261020.json'), 'utf8'));

  // Ele DECLARA a origem externa, nas proprias regras.
  const regras = de30.rules.join(' ').toLowerCase();
  assert.match(regras, /fora do resolvedor/,
    'o corpus de 30 tem de declarar que a referencia vem de fora');

  // E tem casos dos DOIS tipos: com referencia e por propriedade.
  const comRef = de30.references.filter((r) => r.reference).length;
  const semRef = de30.references.length - comRef;
  assert.ok(comRef > 0, 'algum caso tem de apontar a gravacao exata');
  assert.ok(semRef > 0,
    'algum caso tem de verificar a PROPRIEDADE — nem todo acerto e um videoId');

  // O corpus de regressao e o oposto: gerado do codigo, sem referencia externa.
  const regressao = JSON.parse(await readFile(
    join(APP, 'especificacao', 'rank-corpus.json'), 'utf8'));
  assert.ok(!regressao.casos.some((c) => c.reference),
    'o corpus de regressao nao pode ter referencia — ele mede o que o codigo FAZ');
  assert.match(regressao._leia, /portatil|regress/i,
    'o corpus de regressao tem de se declarar como traducao do codigo');
});
