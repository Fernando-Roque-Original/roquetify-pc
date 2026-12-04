// O CONTRATO DE TOCABILIDADE DA IMPORTACAO — a forma que faz a faixa TOCAR.
//
// ===========================================================================
// O DEFEITO QUE ESTE TESTE TRAVA
// ===========================================================================
// MEDIDO em 20/10/2026, na playlist real do operador (100 faixas do Spotify):
//
//     a playlist SALVAVA    100 faixas no storage, o saneador aceitava
//     a tela DESENHAVA      100 linhas
//     a playlist REABRIA    depois do reload
//     **e NENHUMA FAIXA TOCAVA**
//
//     clicar em "Ouvir"  ->  readyState 0,  duracao 0,  fontes 0
//     **sem erro nenhum, e com o botao HABILITADO**
//
// **A causa:** os dois caminhos de importacao produziam formas DIFERENTES —
//
//     arquivo exportado : streamUrl='resolve:...'  playbackType='youtube-resolve'  fullOnly=true
//     embed publico     : streamUrl=''             playbackType=''                 fullOnly=ausente
//
// — e o `playTrack` exigia `streamUrl` (`app.js:2799`). **A porta so abria por
// dentro:** a resolucao que produz o `streamUrl` acontecia DEPOIS da guarda.
//
// **Este teste compara os DOIS caminhos.** Um teste que olhasse so um deles
// teria passado o dia inteiro enquanto metade dos usuarios nao ouvia nada.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaylistImport } from '../src/playlist-import.mjs';
import { startRoquetifyServer } from '../server.mjs';

let BASE = (process.env.ROQUETIFY_TEST_BASE || '').replace(/\/$/, '');
let servidorProprio = null;

before(async () => {
  if (BASE) return;
  try {
    const r = await fetch('http://127.0.0.1:4173/api/providers', { signal: AbortSignal.timeout(1200) });
    if (r.ok) {
      BASE = 'http://127.0.0.1:4173';
      return;
    }
  } catch { /* sem servidor externo em 4173: sobe instancia efemera */ }
  const iniciado = await startRoquetifyServer({ port: 0, host: '127.0.0.1' });
  servidorProprio = iniciado.server;
  BASE = iniciado.origin;
});

after(async () => {
  if (!servidorProprio) return;
  await new Promise((resolve) => servidorProprio.close(() => resolve()));
  servidorProprio = null;
});

/**
 * A forma que faz a faixa tocar, derivada do `playlist-import.mjs:196-197`:
 *
 *   tem `videoId`  ->  `ytmusic:<id>`  + `audio`            (o audio ja esta pinado)
 *   so metadados   ->  `resolve:<id>`  + `youtube-resolve`  (o resolver busca)
 *   indisponivel   ->  `''`            + `metadata`         (nao ha o que tocar)
 */
function conferirFormaTocavel(track, rotulo) {
  assert.ok(track, `${rotulo}: a faixa existe`);

  if (track.unavailable) {
    assert.equal(track.streamUrl, '', `${rotulo}: indisponivel nao tem streamUrl`);
    assert.equal(track.playbackType, 'metadata', `${rotulo}: indisponivel e 'metadata'`);
    return;
  }

  // **ESTA E A ASSERCAO QUE FALTAVA.** Sem `streamUrl` o `playTrack` desiste.
  assert.ok(
    typeof track.streamUrl === 'string' && track.streamUrl.length > 0,
    `${rotulo}: uma faixa tocavel PRECISA de streamUrl — sem ele o playTrack desiste em silencio`,
  );
  assert.ok(
    ['audio', 'youtube-resolve'].includes(track.playbackType),
    `${rotulo}: playbackType tem de dizer COMO obter o audio (achei '${track.playbackType}')`,
  );

  // Os dois campos andam JUNTOS: `audio` exige a fonte pinada, `youtube-resolve`
  // exige a sentinela. Trocados, o app tenta tocar a string "resolve:" como URL.
  if (track.playbackType === 'audio') {
    assert.ok(track.videoId, `${rotulo}: 'audio' exige videoId`);
    assert.match(track.streamUrl, /^ytmusic:[A-Za-z0-9_-]{11}$/, `${rotulo}: 'audio' usa ytmusic:<id>`);
  } else {
    assert.match(track.streamUrl, /^resolve:/, `${rotulo}: 'youtube-resolve' usa a sentinela resolve:`);
  }

  // **O ADR-003.** Toda faixa de catalogo so toca se a resolucao devolver a
  // gravacao COMPLETA — e `app.js:2882` recusa previa quando isto esta ligado.
  assert.equal(track.fullOnly, true,
    `${rotulo}: faixa de catalogo PRECISA de fullOnly — o ADR-003 depende disto`);
}

// ---------------------------------------------------------------------------
// 1. O CAMINHO DO ARQUIVO EXPORTADO — o que sempre funcionou
// ---------------------------------------------------------------------------
test('o caminho do arquivo exportado produz faixas tocaveis', () => {
  const parsed = parsePlaylistImport(JSON.stringify([
    { title: 'So metadados', artist: 'Banda' },
    { title: 'Com video', artist: 'Banda', videoId: 'dQw4w9WgXcQ' },
  ]));

  conferirFormaTocavel(parsed.tracks[0], 'arquivo/metadados');
  assert.equal(parsed.tracks[0].playbackType, 'youtube-resolve');

  conferirFormaTocavel(parsed.tracks[1], 'arquivo/video');
  assert.equal(parsed.tracks[1].playbackType, 'audio');
  assert.equal(parsed.tracks[1].streamUrl, 'ytmusic:dQw4w9WgXcQ');
});

// ---------------------------------------------------------------------------
// 2. O CAMINHO DO EMBED PUBLICO — o que NAO funcionava
// ---------------------------------------------------------------------------
test('o caminho do embed publico produz a MESMA forma tocavel', async () => {
  // A prova direta contra o servidor. Se ele nao estiver no ar, o teste DIZ
  // isso — nao passa por omissao.
  //
  // **A playlist e a do operador** (`2Bu09mvyrvbfTGmcc6qKbm`), a mesma que
  // revelou o defeito. Uma fixture sintetica nao teria pego o caso real.
  let resposta;
  try {
    resposta = await fetch(`${BASE}/api/playlist-import`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (erro) {
    assert.fail(`o servidor nao respondeu em ${BASE} (${erro.message}) — `
      + 'suba com `node server.mjs` em APP/ antes de rodar a suite');
  }

  assert.equal(resposta.status, 200, 'a importacao publica responde 200');
  const dados = await resposta.json();
  assert.ok(dados.tracks?.length > 0, 'a importacao devolve faixas');

  // **TODAS as faixas**, nao uma amostra — o defeito era sistematico.
  for (const [i, track] of dados.tracks.entries()) {
    conferirFormaTocavel(track, `embed/${i + 1} (${track.name})`);
  }

  // E a prova positiva de que o defeito nao volta:
  const semFonte = dados.tracks.filter((t) => !t.streamUrl);
  assert.deepEqual(semFonte.map((t) => t.name), [],
    'nenhuma faixa importada pode ficar sem streamUrl — e a que fica NAO TOCA');
});

// ---------------------------------------------------------------------------
// 3. A FORMA DOS DOIS CAMINHOS E A MESMA
// ---------------------------------------------------------------------------
test('os dois caminhos de importacao produzem as MESMAS chaves tocaveis', async () => {
  // A causa-raiz do defeito foi **divergencia**: cada caminho montava a faixa
  // do seu jeito. Este teste compara os CONJUNTOS de chaves, nao os valores.
  const doArquivo = parsePlaylistImport(JSON.stringify([
    { title: 'X', artist: 'B', name: 'X' },
  ])).tracks[0];

  let doEmbed;
  try {
    const r = await fetch(`${BASE}/api/playlist-import`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'spotify', id: '2Bu09mvyrvbfTGmcc6qKbm', publicPreview: true }),
      signal: AbortSignal.timeout(30000),
    });
    doEmbed = (await r.json()).tracks[0];
  } catch {
    assert.fail('o servidor nao respondeu — suba com `node server.mjs` em APP/');
  }

  // As quatro chaves que decidem se a faixa TOCA.
  const decisivas = ['streamUrl', 'playbackType', 'fullOnly'];
  for (const chave of decisivas) {
    assert.ok(chave in doArquivo, `o caminho do arquivo tem '${chave}'`);
    assert.ok(chave in doEmbed, `o caminho do embed tem '${chave}' — era isto que faltava`);
    assert.equal(typeof doEmbed[chave], typeof doArquivo[chave],
      `'${chave}' tem o mesmo TIPO nos dois caminhos`);
  }
});
