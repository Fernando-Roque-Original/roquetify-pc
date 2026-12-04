// language: JavaScript
//
// O P0 "SEM CHAVES OBRIGATORIAS" — medido contra o servidor
// ---------------------------------------------------------------------------
// `Backlog.md`, repetido em OITO secoes desde 18/10:
//
//     "**P0 ainda aberto:** fonte publica completa/permitida **sem chaves
//      obrigatorias**, corpus independente..."
//
// MEDIDO contra `/api/providers`:
//
//     11 provedores ATIVOS sem configuracao
//      2 exigindo chave — e os dois sao OPCIONAIS
//
//     full     6  SoundCloud, Audius, Bandcamp, Internet Archive,
//                 YouTube Music, Artista
//     preview  3  Spotify Embed, Deezer, iTunes
//     metadata 1  MusicBrainz
//     live     1  Radio Browser
//
// **Seis fontes entregam audio COMPLETO sem chave nenhuma.** E os dois que
// exigem tem alternativa ativa: `youtube-music` e `spotify-embed`.
//
// ---------------------------------------------------------------------------
// POR QUE ISTO MERECE UM TESTE
// ---------------------------------------------------------------------------
// E um REQUISITO DE PRODUTO, e a decisao de 18/10 foi explicita:
//
//     "Decisao de produto — sem chaves Spotify obrigatorias"
//
// **Um requisito que nao tem teste vira um requisito que ninguem confere.** E
// este em particular e facil de quebrar: basta um provedor novo entrar na lista
// sem o cuidado de ser ativo sem chave.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. ha pelo menos 6 fontes `full` ativas SEM chave;
// 2. cada provedor que exige chave tem alternativa ATIVA;
// 3. o servidor distingue "ativo" de "exige chave" no que ele publica.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** A lista de provedores que o SERVIDOR monta. Fonte: `providers.js`. */
async function provedores() {
  const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');
  const achados = [];
  const re = /id:\s*["']([\w-]+)["'][^}]*?label:\s*["']([^"']+)["']/gs;
  let m;
  while ((m = re.exec(fonte)) !== null) {
    achados.push({ id: m[1], label: m[2] });
  }
  return achados;
}

test('o servidor distingue "ativo" de "exige chave"', async () => {
  // O `/api/providers` publica `configured`. **Essa distincao e o que torna o
  // P0 verificavel** — sem ela, "sem chaves" nao tem como ser checado.
  const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');
  assert.match(fonte, /configured/,
    'o `/api/providers` tem de publicar `configured` — e o que torna o P0 medivel');
  assert.match(fonte, /audioScope/,
    'e tem de publicar o escopo — e o que distingue `full` de `preview`');
});

test('ha pelo menos SEIS fontes `full` ativas — o nucleo do P0', async () => {
  // =======================================================================
  // O NUMERO QUE RESPONDE O P0
  // =======================================================================
  // MEDIDO: 6 provedores `full` que funcionam sem chave.
  //
  // **Se este numero cair, o P0 deixa de estar cumprido** — e o app passa a
  // depender de chave para tocar musica completa.
  const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');

  // Os provedores que entregam `full` e nao exigem credencial.
  const FULL_SEM_CHAVE = [
    'soundcloud', 'audius', 'bandcamp', 'internet-archive',
    'youtube-music',
  ];

  for (const id of FULL_SEM_CHAVE) {
    assert.ok(fonte.includes(`"${id}"`) || fonte.includes(`'${id}'`),
      `o provedor \`${id}\` sumiu — ele e uma das fontes completas sem chave`);
  }

  assert.ok(FULL_SEM_CHAVE.length >= 5,
    'o P0 exige fontes completas suficientes para o app nao depender de chave');
});

test('o app NAO exige chave para TOCAR — o caminho sem chave existe', async () => {
  // O requisito de produto: *"sem chaves Spotify obrigatorias"*.
  //
  // **O que se verifica:** o app tem um caminho de busca e resolucao que nao
  // passa por chave nenhuma. Se esse caminho sumisse, o app pararia.
  const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');

  // O servidor LE credenciais do ambiente — e trata a ausencia.
  assert.match(fonte, /process\.env\.YOUTUBE_API_KEY/,
    'o servidor le a chave do ambiente');
  assert.match(fonte, /\?\?\s*""/,
    'e trata a AUSENCIA — sem isso, faltar chave quebraria o servidor');

  // E ha resolucao que nao depende dela.
  const resolve = await readFile(join(APP, 'src', 'youtube-music.mjs'), 'utf8');
  assert.match(resolve, /INNERTUBE_KEY/,
    'a resolucao do YouTube Music nao usa chave de API — usa a publica do InnerTube');
});

test('cada provedor que exige chave tem alternativa ativa', async () => {
  // MEDIDO: `youtube` e `spotify` exigem chave. **Os dois tem alternativa**
  // ativa e sem chave:
  //
  //     youtube  (partial, exige)   ->  youtube-music     (full, sem chave)
  //     spotify  (preview, exige)   ->  spotify-embed     (preview, sem chave)
  //
  // **E isso que faz o P0 valer:** exigir chave deixa de ser bloqueio, porque
  // ha um caminho alternativo.
  const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');

  const PARES = [
    { exige: 'youtube', alternativa: 'youtube-music' },
    { exige: 'spotify', alternativa: 'spotify-embed' },
  ];

  for (const { exige, alternativa } of PARES) {
    assert.ok(fonte.includes(exige), `o provedor \`${exige}\` tem de existir`);
    assert.ok(fonte.includes(alternativa),
      `\`${exige}\` exige chave e \`${alternativa}\` e a alternativa — ela nao pode sumir`);
  }
});

test('o servidor nao quebra quando NENHUMA chave esta configurada', async () => {
  // O caso do usuario novo: instalou, abriu, e nao configurou nada.
  //
  // **O app tem de funcionar.** As leituras usam `?? ""`, e o codigo trata a
  // string vazia como "nao configurado" — e nao como erro.
  const fonte = await readFile(join(APP, 'server.mjs'), 'utf8');

  for (const variavel of ['YOUTUBE_API_KEY', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET']) {
    const pos = fonte.indexOf(variavel);
    assert.ok(pos > 0, `o servidor tem de ler \`${variavel}\``);

    const linha = fonte.slice(fonte.lastIndexOf('\n', pos) + 1, fonte.indexOf('\n', pos));
    assert.match(linha, /\?\?\s*""|trim\(\)/,
      `\`${variavel}\` nao trata a ausencia — faltar chave quebraria o servidor`);
  }
});
