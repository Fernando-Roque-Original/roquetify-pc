/**
 * language: JavaScript (ESM) — os modos de download, em dois nomes nao em tres
 * file: test/modo-de-download.test.js
 *
 * ===========================================================================
 * A CORRECCAO DO OPERADOR, e ela manda embora um dos tres modos
 * ===========================================================================
 * *Depois de testar a app, ele disse:*
 *
 * > ### ***«local era para poder escutar offline e em cache tbm entao nao faz
 * > ### sentido ai»***
 *
 * ***Ele tem razao, e o erro foi meu:*** *eu inventei uma tabela em que «local»
 * significava «arquivo em disco **e nao** toca offline».*
 *
 *     ANTES (inventado por mim)          AGORA (o que o operador pediu)
 *     ---------------------------------  ---------------------------------
 *     cache ..... toca offline, no file   o mesmo
 *     local ..... arquivo, NAO offline    *** DEIXA DE EXISTIR ***
 *     ambos ..... os dois                 «cache + arquivo» = tudo
 *
 * ***Um ficheiro que se pode ouvir sem rede e' o OBJETIVO, nao um efeito
 * colateral.*** *Separar as duas coisas criou um estado («local») que nao serve
 * para nada: *o utilizador quer o ficheiro **e** quer que toque.*
 *
 * ===========================================================================
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MODOS_DE_DOWNLOAD,
  normalizarModoDeDownload,
  oQueGravar,
  fraseDoModo,
  ROTULOS_DE_MODO,
} from '../src/modo-de-download.mjs';

// ---------------------------------------------------------------------------
// DOIS MODOS, E ACABOU
// ---------------------------------------------------------------------------
test('***ha exactamente DOIS modos — «local» sozinho deixou de existir***', () => {
  assert.deepEqual([...MODOS_DE_DOWNLOAD], ['cache', 'arquivo']);
});

test('***«cache» grava o cache e NAO o arquivo***', () => {
  // *e o modo leve — *toca sem rede, mas nao ha ficheiro para levar*
  assert.deepEqual(oQueGravar('cache'), { cache: true, arquivo: false });
});

test('***«arquivo» grava OS DOIS — o cache e o ficheiro***', () => {
  // *O `ponytail`: «local era para poder escutar offline e em cache tbm».*
  // ***Logo gravar o ficheiro implica gravar o cache.***
  assert.deepEqual(oQueGravar('arquivo'), { cache: true, arquivo: true });
});

test('***o valor «local» antigo cai em «arquivo» — e nao perde o offline***', () => {
  // *quem tiver `roquetify:download-modo = "local"` guardado de ontem*
  // *passa a receber os dois — *nunca um ficheiro que nao toca*
  assert.equal(normalizarModoDeDownload('local'), 'arquivo');
  assert.deepEqual(oQueGravar('local'), { cache: true, arquivo: true });
});

test('***o valor «ambos» antigo tambem cai em «arquivo»***', () => {
  assert.equal(normalizarModoDeDownload('ambos'), 'arquivo');
});

// ---------------------------------------------------------------------------
// A ENTRADA PODRE NAO PODE PERDER O OFFLINE
// ---------------------------------------------------------------------------
test('***um valor estranho cai em «arquivo» — nunca em «cache» sozinho***', () => {
  // *NOTA: `'CACHE '` NAO entra aqui.* *Este teste ja' o teve na lista **e** o
  // teste seguinte exigia que maiusculas fossem aceites — *duas exigencias
  // contrarias sobre a mesma entrada. E' o mesmo erro que a versao anterior
  // deste ficheiro teve.*
  for (const podre of ['', 'nenhum', 'local ', 42, {}, [], true, false, 'caché']) {
    const modo = normalizarModoDeDownload(podre);
    assert.equal(modo, 'arquivo', `«${JSON.stringify(podre)}» devia cair em arquivo`);
    assert.deepEqual(oQueGravar(modo), { cache: true, arquivo: true });
  }
});

test('***aceita maiusculas e espacos a' + ' volta***', () => {
  assert.equal(normalizarModoDeDownload('  Cache  '), 'cache');
  assert.equal(normalizarModoDeDownload('ARQUIVO'), 'arquivo');
});

// ---------------------------------------------------------------------------
// AS FRASES — e nenhuma diz «nao toca offline»
// ---------------------------------------------------------------------------
test('***nenhuma frase promete um download que nao toca sem rede***', () => {
  // *era o defeito do modo «local»: a frase avisava que nao tocava offline*
  for (const modo of MODOS_DE_DOWNLOAD) {
    const frase = fraseDoModo(modo);
    assert.doesNotMatch(frase, /n[aã]o toca/i,
      `a frase de «${modo}» ainda diz que nao toca offline: ${frase}`);
  }
});

test('***e cada frase diz o que fica gravado***', () => {
  // *a frase diz «nao ha arquivo em disco» — *o teste procurava «sem arquivo».*
  // ***O sentido e' o que se verifica, nao a palavra.***
  assert.match(fraseDoModo('cache'), /cache/i);
  assert.match(fraseDoModo('cache'), /n[aã]o h[aá] arquivo|sem arquivo|sem ficheiro/i,
    'a frase de «cache» tem de dizer que nao ha arquivo');
  assert.match(fraseDoModo('arquivo'), /Downloads/i);
  assert.match(fraseDoModo('arquivo'), /cache/i);
  assert.notEqual(fraseDoModo('cache'), fraseDoModo('arquivo'));
});

test('***os rotulos do menu e das Preferencias sao os mesmos***', () => {
  assert.equal(ROTULOS_DE_MODO.cache, 'Só no cache (toca offline, sem arquivo)');
  assert.match(ROTULOS_DE_MODO.arquivo, /cache.*Downloads|Downloads.*cache/i,
    'o rotulo de «arquivo» tem de dizer que grava os DOIS');
});

// ---------------------------------------------------------------------------
// O CONTRATO COM O `app.js`
// ---------------------------------------------------------------------------
test('***nenhum modo devolve os dois a `false`***', () => {
  for (const modo of [...MODOS_DE_DOWNLOAD, 'lixo', '', null, 'local']) {
    const r = oQueGravar(modo);
    assert.ok(r.cache || r.arquivo, `«${modo}» nao gravaria NADA`);
  }
});

test('***gravar arquivo IMPLICA gravar cache, sempre***', () => {
  // *a invariante que impede o regresso do defeito:*
  // *nao ha' download de ficheiro que deixe a faixa sem rede*
  for (const modo of [...MODOS_DE_DOWNLOAD, 'lixo', '', null, 'local', 'ambos']) {
    const r = oQueGravar(modo);
    if (r.arquivo) assert.ok(r.cache, `«${modo}» gravaria o arquivo e NAO o cache`);
  }
});
