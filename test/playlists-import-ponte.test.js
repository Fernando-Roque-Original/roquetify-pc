// language: JavaScript
//
// O IMPORT VIRA PLAYLIST DA BIBLIOTECA
// ---------------------------------------------------------------------------
// O Jockie declara `collection import <url | attachment>`. O que isso significa,
// alem de "aceitar arquivo": **a lista importada vira DADO PROPRIO dele**, nao
// uma referencia viva a fonte.
//
// O Roquetify ja tinha as duas pontas:
//   - `parsePlaylistImport`  le JSON e CSV
//   - `fundirPlaylists`      funde duas listas
//
// Faltava a PONTE entre elas.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO RESOLVE O TETO DE 100
// ---------------------------------------------------------------------------
// O embed do Spotify entrega 100 faixas e nao declara quantas existem. Tres
// fontes confirmam o numero: o Roquetify mediu (`receivedCount: 100`), o
// `tarang` tem `EMBED_LIMIT = 100`, e o `--page` do Jockie existe por isso.
//
// Com o import virando playlist, o caminho deixa de ser "ler a fonte inteira" e
// passa a ser: **importar em pedacos e fundir.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o import vira um registro com id, nome, faixas e carimbo de procedencia;
// 2. o carimbo diz de ONDE veio e QUAO COMPLETA veio — sem inventar;
// 3. completude ausente fica AUSENTE, nunca promovida a "complete";
// 4. o registro e aceito por `sanearPlaylists` (a validacao que ja existe);
// 5. a cadeia inteira funciona: import -> playlist -> fundir -> 250 faixas.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  playlistDeImport,
  fundirVarias,
  sanearPlaylists,
  chavesDeEntrada,
} from '../src/playlists.mjs';
import { parsePlaylistImport } from '../src/playlist-import.mjs';

function faixa(id) {
  return { id, name: id, creator: 'X' };
}

// =========================================================================
// A PONTE
// =========================================================================

test('o resultado de um import vira registro de playlist', () => {
  const importado = {
    name: 'Rock importado',
    tracks: [faixa('a'), faixa('b')],
    warnings: [],
    importCompleteness: { status: 'complete', receivedCount: 2, sourceCount: 2 },
  };

  const p = playlistDeImport(importado, []);
  assert.equal(p.nome, 'Rock importado');
  assert.equal(p.faixas.length, 2);
  assert.ok(p.id, 'ganha id');
  assert.ok(p.criadaEm, 'ganha carimbo de data');
  // Sem `evidence` paginada, o status declarado NAO passa — vira `unknown`.
  // E a defesa contra completude declarada sem prova.
  assert.equal(p.importCompleteness.status, 'unknown');
});

test('os campos sao os que o app JA usa: origin e importCompleteness', () => {
  // Sete leitores desses dois nomes existem no projeto: `library-backup.mjs`,
  // `playlist-sync.mjs`, `playlist-import-providers.mjs` e o `qol-ui`.
  // Inventar `procedencia` criaria a SEGUNDA forma de guardar a mesma coisa.
  const p = playlistDeImport({
    name: 'X',
    tracks: [faixa('a')],
    origin: { provider: 'spotify', id: 'abc', url: 'https://open.spotify.com/playlist/abc' },
    importCompleteness: { status: 'partial', receivedCount: 100, sourceCount: null },
  }, []);

  assert.ok('origin' in p, 'o campo chama origin');
  assert.ok('importCompleteness' in p, 'o campo chama importCompleteness');
  assert.equal('procedencia' in p, false, 'nao existe campo novo');
  assert.equal(p.origin.provider, 'spotify');
});

test('playlist SEM origem nao ganha a chave (undefined quebraria o backup)', () => {
  // `library-backup.mjs:39` recusa o backup se `origin` estiver presente e
  // invalido. `{ origin: undefined }` cai exatamente nesse caso.
  const p = playlistDeImport({ name: 'Sem origem', tracks: [faixa('a')] }, []);
  assert.equal('origin' in p, false, 'a chave nao entra quando nao ha origem');
});

test('o carimbo de completude guarda o que veio, sem arredondar', () => {
  // A normalizacao EXIGE evidencia paginada para aceitar `partial`/`complete`:
  // sem `evidence` de paginacao, com `sourceCount` nulo, ou com contagem
  // divergente, o status cai para `unknown`. Isso e defesa contra completude
  // declarada sem prova — o teste tem de usar entrada que a satisfaca.
  const p = playlistDeImport({
    name: 'Do Spotify',
    tracks: [faixa('a'), faixa('b')],
    origin: {
      provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm',
      url: 'https://open.spotify.com/playlist/2Bu09mvyrvbfTGmcc6qKbm',
    },
    importCompleteness: {
      status: 'partial',
      receivedCount: 2,        // tem de bater com o numero de faixas
      sourceCount: 5,          // maior que o recebido -> partial
      evidence: 'provider-pagination',
    },
  }, []);

  assert.equal(p.importCompleteness.status, 'partial',
    'o status declarado e preservado quando ha prova');
  assert.equal(p.importCompleteness.sourceCount, 5, 'a contagem da origem fica');
  assert.equal(p.importCompleteness.receivedCount, 2, 'a contagem recebida fica');
});

test('completude DECLARADA sem prova cai para unknown', () => {
  // O outro lado da mesma defesa: quem diz "complete" sem paginacao comprovada
  // nao e levado a serio.
  const p = playlistDeImport({
    name: 'X',
    tracks: [faixa('a')],
    importCompleteness: { status: 'complete', receivedCount: 1, sourceCount: 1 },
  }, []);
  assert.equal(p.importCompleteness.status, 'unknown',
    'sem evidence paginada, o status declarado nao passa');
});

test('completude AUSENTE vira unknown, nunca complete', () => {
  const p = playlistDeImport({ name: 'X', tracks: [faixa('a')] }, []);
  assert.equal(p.importCompleteness.status, 'unknown',
    'sem dado de completude, o status e unknown — nunca "complete"');
});

test('import sem nome ganha um nome padrao em vez de vazio', () => {
  const p = playlistDeImport({ tracks: [faixa('a')] }, []);
  assert.equal(p.nome, 'Playlist importada');
});

test('o nome pode ser sobrescrito, e passa pela normalizacao', () => {
  const p = playlistDeImport({ name: 'Original', tracks: [] }, [], { nome: '  Escolhido  ' });
  assert.equal(p.nome, 'Escolhido', 'o nome e normalizado como qualquer outro');
});

test('import sem faixas devolve playlist vazia, nao excecao', () => {
  assert.deepEqual(playlistDeImport({}, []).faixas, []);
  assert.deepEqual(playlistDeImport(null, []).faixas, []);
});

test('o registro gerado passa pela validacao que ja existe', () => {
  // O ponto da ponte: o que ela produz tem de ser aceito por `sanearPlaylists`,
  // senao a playlist morre ao recarregar a pagina.
  const p = playlistDeImport({ name: 'Valida', tracks: [faixa('a')] }, []);
  const saneadas = sanearPlaylists([p]);
  assert.equal(saneadas.length, 1, 'o registro sobrevive ao saneamento');
  assert.equal(saneadas[0].nome, 'Valida');
  assert.equal(saneadas[0].faixas.length, 1);
});

test('ids nao colidem com os que ja existem', () => {
  const existente = playlistDeImport({ name: 'A', tracks: [] }, []);
  const nova = playlistDeImport({ name: 'B', tracks: [] }, [existente]);
  assert.notEqual(nova.id, existente.id);
});

test('o id pode ser dado de fora, para reimportar no mesmo lugar', () => {
  const p = playlistDeImport({ name: 'X', tracks: [] }, [], { id: 'p-fixo' });
  assert.equal(p.id, 'p-fixo');
});

// =========================================================================
// A CADEIA INTEIRA
// =========================================================================

test('a cadeia: import de arquivo -> playlist -> fundir -> 250 faixas', () => {
  // ESTE E O TESTE QUE RESOLVE O TETO DE 100.
  // O embed entrega 100 por leitura. Importando tres arquivos e fundindo, o
  // teto deixa de ser a fonte e passa a ser o que o app guarda.

  // Um arquivo JSON no formato que o app exporta.
  const arquivo = JSON.stringify({
    format: 'roquetify-playlist',
    version: 1,
    name: 'Rock parte 1',
    faixas: Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, name: `Faixa ${i}` })),
  });

  const importado = parsePlaylistImport(arquivo, { filename: 'parte1.json' });
  assert.equal(importado.tracks.length, 100, 'o parser leu as 100');

  const p1 = playlistDeImport(importado, []);
  assert.equal(p1.faixas.length, 100, 'virou playlist com 100');

  // Uma segunda e uma terceira, com ids distintos.
  const p2 = playlistDeImport({
    name: 'Rock parte 2',
    tracks: Array.from({ length: 100 }, (_, i) => faixa(`s${i}`)),
  }, [p1]);
  const p3 = playlistDeImport({
    name: 'Rock parte 3',
    tracks: Array.from({ length: 50 }, (_, i) => faixa(`t${i}`)),
  }, [p1, p2]);

  const r = fundirVarias([p1, p2, p3], p1.id, [p2.id, p3.id]);
  assert.equal(r.playlists.length, 1, 'sobrou uma playlist');
  assert.equal(r.playlists[0].faixas.length, 250,
    '250 faixas — o teto de 100 virou 250, sem tocar na fonte');
  assert.equal(r.repetidas, 0);
  assert.equal(r.falhas.length, 0);
  assert.equal(r.playlists[0].importCompleteness.status, 'unknown',
    'a completude sobrevive a fusao');
});

test('fundir dois imports DO MESMO arquivo nao duplica', () => {
  const importado = { name: 'Igual', tracks: [faixa('a'), faixa('b')] };
  const p1 = playlistDeImport(importado, []);
  const p2 = playlistDeImport(importado, [p1]);   // mesmas faixas, outro id

  const r = fundirVarias([p1, p2], p1.id, [p2.id]);
  assert.equal(r.playlists[0].faixas.length, 2, 'as duas faixas entram uma vez');
  assert.equal(r.repetidas, 2, 'as duas repetidas foram contadas');
});

// =========================================================================
// ORDEM DE ENTRADA
// =========================================================================

test('chavesDeEntrada usa ocorrencia quando existe, id quando nao', () => {
  // A fila e a playlist trabalham com OCORRENCIAS: a mesma musica pode estar
  // duas vezes. A chave precisa distinguir as duas.
  const p = {
    faixas: [
      { id: 'x', entryId: 'occ:1' },
      { id: 'x', entryId: 'occ:2' },
      { id: 'y' },
    ],
  };
  const chaves = chavesDeEntrada(p);
  assert.deepEqual(chaves, ['x::occ:1', 'x::occ:2', 'y'],
    'as duas ocorrencias de x sao chaves distintas');
});

test('chavesDeEntrada aceita lista crua e seletor proprio', () => {
  const crua = [{ id: 'a' }, { id: 'b' }];
  assert.deepEqual(chavesDeEntrada(crua), ['a', 'b']);
  assert.deepEqual(chavesDeEntrada(crua, (f) => f.id.toUpperCase()), ['A', 'B']);
});
