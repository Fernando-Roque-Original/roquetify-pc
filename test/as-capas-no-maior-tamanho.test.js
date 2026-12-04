/**
 * O `#1545` — *as capas no MAIOR tamanho que o provedor oferece.*
 *
 * ===========================================================================
 * A QUEIXA DO OPERADOR, e a medicao que a transformou em numero
 * ===========================================================================
 *     > ### ***"tente melhorar a qualidade das capas as capas estao meio
 *     > ### pixeladas na vitrine"***
 *
 * ***`sondas/a-resolucao-das-capas.py`, no `<img>` real:***
 *
 *     onde                    natural     css            razao    veredicto
 *     ---------------------------------------------------------------------
 *     a capa da vitrine       250x250     388.8x388.8     0.64x   *** PIXELADA ***
 *     o fundo da vitrine      250x250    2400.0x1290.0    0.10x   *** PIXELADA ***
 *     as capas dos cartoes    250x250     192.2x192.2     1.30x   OK
 *
 * ***Os cartoes estao BEM, com a MESMA URL.*** *E' isso que descarta a hipotese
 * «a URL esta' errada»: **o defeito e' o tamanho PEDIDO**, nao a fonte.*
 *
 * ===========================================================================
 * O DEFEITO — *uma linha repetida, e ela aceita o primeiro que serve*
 * ===========================================================================
 *     const artwork = images.find((i) => Number(i?.width) >= 200)?.url
 *                     ?? images[0]?.url ?? "";
 *
 * ***`find(>= 200)` nao pede a maior: pede a PRIMEIRA que chegue.***
 *
 * > ### ***"E' uma regra de SUFICIENCIA numa decisao de QUALIDADE."***
 *
 * *E as tres outras caras do mesmo erro:*
 *
 *     Deezer   `cover_medium ?? cover`      -> o SEGUNDO MENOR de seis
 *     iTunes   `.replace(..., '/300x300')`  -> um tamanho de CARTAO
 *     Spotify  `images.find(>= 200)`        -> a primeira, nao a maior
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  maiorCapa,
  maiorCapaDeezer,
  maiorCapaItunes,
  mapMusicBrainzRecording,
} from '../src/providers.js';

// ===========================================================================
// 1. O TESTE QUE FALTAVA — *a maior, e nao a primeira que serve*
// ===========================================================================
test('`maiorCapa` escolhe a MAIOR, e nao a primeira que passe do minimo', () => {
  // ***Este e' o teste que faltava.*** *A regra antiga (`find(width >= 200)`)
  // passaria neste caso por acidente* **se** *a lista viesse ordenada do maior
  // para o menor — *e a API nao promete ordem nenhuma.*
  //
  // > ### ***"Um teste que depende da ordem que a API nao promete esta' a
  // > ### testar a API, nao o codigo."***
  const imagens = [
    { url: 'pequena.jpg', width: 64 },
    { url: 'media.jpg', width: 300 },
    { url: 'grande.jpg', width: 640 },
  ];
  assert.equal(maiorCapa(imagens), 'grande.jpg',
    'devia escolher a de 640, e nao a primeira que passasse de 200');
});

test('a ORDEM da lista nao muda a resposta', () => {
  // ***E a segunda forma do mesmo contrato.*** *Se a resposta muda quando se
  // baralha a entrada, o codigo esta' a ler a posicao e nao o valor.*
  const base = [
    { url: 'a.jpg', width: 64 },
    { url: 'b.jpg', width: 640 },
    { url: 'c.jpg', width: 300 },
    { url: 'd.jpg', width: 1000 },
  ];
  const esperado = 'd.jpg';
  const permutacoes = [
    [base[0], base[1], base[2], base[3]],
    [base[3], base[2], base[1], base[0]],
    [base[1], base[3], base[0], base[2]],
    [base[2], base[0], base[3], base[1]],
  ];
  for (const p of permutacoes) {
    assert.equal(maiorCapa(p), esperado,
      `com a ordem [${p.map((i) => i.width).join(', ')}] devia dar ${esperado}`);
  }
});

// ===========================================================================
// 2. AS GARANTIAS QUE O CONSERTO NAO PODE PERDER
// ===========================================================================
test('uma lista vazia, ou sem URLs, devolve string vazia — *e nao lanca*', () => {
  // *O `?? images[0]?.url ?? ""` antigo tratava isto.* **A funcao nova tem de
  // o tratar tambem** — *senao a cura parte o caso que ja' funcionava.*
  for (const entrada of [
    [], null, undefined, 'nao-e-lista', 42,
    [null, undefined, {}],
    [{ url: '' }, { url: null }],
  ]) {
    assert.equal(maiorCapa(entrada), '',
      `${JSON.stringify(entrada)} devia dar string vazia`);
  }
});

test('uma capa SEM largura declarada nao ganha de uma que se declara', () => {
  // ***E o caso que a lista real tem.*** *O Deezer nem sempre manda `width`;
  // um item sem medida vale `0`, e **perde para qualquer um que se declare** —
  // *mesmo um pequeno.*
  //
  // > ### ***"Uma capa que nao diz o tamanho nao pode ser a escolhida por
  // > ### omissao: *escolher o desconhecido e' o mesmo que nao escolher."***
  const imagens = [
    { url: 'sem-medida.jpg' },
    { url: 'pequena.jpg', width: 64 },
  ];
  assert.equal(maiorCapa(imagens), 'pequena.jpg');
});

test('se TODAS ficarem abaixo do minimo, devolve a maior na mesma', () => {
  // ***A melhor que existe e' a resposta certa.*** *Recusar servir uma capa de
  // `150` porque o minimo e' `200` daria ao operador **nenhuma capa** — *que e'
  // pior do que uma capa pequena.*
  const imagens = [{ url: 'a.jpg', width: 150 }, { url: 'b.jpg', width: 120 }];
  assert.equal(maiorCapa(imagens), 'a.jpg');
});

// ===========================================================================
// 3. AS OUTRAS TRES CARAS
// ===========================================================================
test('o Deezer escolhe `cover_xl`, e nao `cover_medium`', () => {
  // ***O Deezer oferece SEIS campos e o app usava o segundo menor.***
  //
  //     cover_small 56 · cover_medium 250 · cover_big 500 · cover_xl 1000
  //
  // *O `cover_xl` ja' vinha na resposta: **nao era preciso nenhum pedido novo.***
  const album = {
    cover_small: 's.jpg',
    cover_medium: 'm.jpg',
    cover_big: 'b.jpg',
    cover_xl: 'xl.jpg',
    cover: 'c.jpg',
  };
  assert.equal(maiorCapaDeezer(album), 'xl.jpg');

  // *E a rede: se faltar o `xl`, cai no `big` — e nao no `medium`.*
  assert.equal(maiorCapaDeezer({ cover_medium: 'm.jpg', cover_big: 'b.jpg' }), 'b.jpg');
  assert.equal(maiorCapaDeezer({ cover_medium: 'm.jpg' }), 'm.jpg');
  assert.equal(maiorCapaDeezer(null), '');
  assert.equal(maiorCapaDeezer({}), '');
});

test('o iTunes pede `1000x1000`, e nao `300x300`', () => {
  // ***O `100` no fim do campo nao e' o tamanho real: e' so' um nome.***
  // *A URL deles e' um molde, e o sufixo diz o tamanho que se quer.*
  //
  // > ### ***"O app pedia `300` — *um numero escolhido para um cartao,
  // > ### aplicado tambem a vitrine, que mostra a capa a `388 px`."***
  assert.equal(
    maiorCapaItunes({ artworkUrl100: 'https://a.b/100x100bb.jpg' }),
    'https://a.b/1000x1000bb.jpg',
  );
  assert.equal(
    maiorCapaItunes({ artworkUrl100: 'https://a.b/60x60bb.jpg' }),
    'https://a.b/1000x1000bb.jpg',
  );
  // *E um `png` continua `png` — a extensao viaja.*
  assert.equal(
    maiorCapaItunes({ artworkUrl100: 'https://a.b/100x100bb.png' }),
    'https://a.b/1000x1000bb.png',
  );
  assert.equal(maiorCapaItunes(null), '');
  assert.equal(maiorCapaItunes({}), '');
  // *E uma URL que NAO case com o molde passa intacta — *nao inventamos um
  // sufixo num caminho que pode nao o aceitar.*
  assert.equal(maiorCapaItunes({ artworkUrl100: 'https://a.b/capa.jpg' }), 'https://a.b/capa.jpg');
});

test('o MusicBrainz pede o ORIGINAL da Cover Art Archive, e nao o `front-250`', () => {
  // ***A quinta cara do `#1545`, e a ultima a aparecer.***
  //
  // > ### ***"O `front` sem sufixo nao e' «o tamanho por omissao»: *e' o
  // > ### ficheiro ORIGINAL, e por isso o maior que aquela CDN tem."***
  //
  // *MEDIDO em 2026-10-26, no release `fcff2527-…`, com o `curl` a contar
  // bytes:*
  //
  //     front-250 .....  27.858 bytes
  //     front-500 .....  85.395 bytes
  //     front-1200 .... 120.305 bytes
  //     front ......... ** 145.800 bytes **   <- o maior
  //
  // *O app pedia o `250` e esticava-o a `388,8 px` na vitrine.*
  const faixa = mapMusicBrainzRecording({
    id: 'rec-1',
    title: 'Believer',
    'artist-credit': [{ name: 'Imagine Dragons' }],
    length: 204000,
    releases: [{ id: 'fcff2527-5b07-4918-8fba-5450128168e7', title: 'Evolve' }],
  }, { youtubeConfigured: true });

  assert.equal(
    faixa.artworkUrl,
    'https://coverartarchive.org/release/fcff2527-5b07-4918-8fba-5450128168e7/front',
    'devia pedir o ficheiro original, e nao o `front-250`',
  );
  // *E a regra em forma testavel: **nenhuma capa deste app pode ter sufixo de
  // tamanho na Cover Art Archive.*** *Se alguem voltar a escrever um, este
  // `assert` cai.*
  assert.ok(
    !/\/front-\d+$/.test(faixa.artworkUrl),
    'a Cover Art Archive nao deve ser consultada com sufixo de tamanho',
  );
});

test('sem `release` na resposta, o MusicBrainz nao inventa uma URL de capa', () => {
  // *A rede que ja' existia e nao pode partir:* *sem `releases[0].id` nao ha'
  // capa — e uma rota montada com `undefined` daria `404` em todas as faixas,
  // que e' pior do que uma capa vazia, porque **o `404` so' aparece no ecra do
  // operador, e a capa vazia aparece no codigo.***
  const semRelease = mapMusicBrainzRecording({
    id: 'rec-2', title: 'X', 'artist-credit': [{ name: 'A' }], length: 1000,
  }, { youtubeConfigured: true });
  assert.equal(semRelease.artworkUrl, '');
  assert.ok(!semRelease.artworkUrl.includes('undefined'));
});

// ===========================================================================
// 4. AS CARAS QUE FALTAVAM — *no caminho da IMPORTACAO*
// ===========================================================================
//
// ***O `#1545` foi corrigido no `providers.js`, e os testes acima ja' o
// exigiam.*** *Mas o `playlist-import-providers.mjs` tinha a sua PROPRIA regra
// — escrita duas vezes, e avariada nas duas:*
//
//     linha 101   images.find(i => i?.url)?.url      ->  ***a PRIMEIRA***
//     linha 181   album.cover_medium ?? album.cover  ->  ***o segundo menor***
//
// ***E' este caminho que a vitrine usa.*** *A home pede a faixa ao
// `providers.js`; a vitrine recebe a `artworkUrl` ja' importada — *e a
// importacao passava por aqui.*
//
// > ### ***"A correccao existia e estava a ser contornada. E um caminho que
// > ### contorna a cura e' um caminho que continua avariado."***
//
// *MEDIDO, antes da cura* (`sondas/_de-onde-vem-o-250x250.py`):
//
//     1000x1000 ... 13 imagens ...  #featured-art, .cover           3,31x  OK
//     250x250 ....  20 imagens ...  .cover, .sidebar-favorite,
//                                   .vitrine-faixa                   0,83x  PIXELADA
//
// ***O mesmo documento, duas resolucoes — logo dois caminhos.***
//
// *E este teste ataca pela PORTA PUBLICA — `fetchPlaylistImport` com um `fetch`
// falso — *e nao pela funcao interna.* **Porque o que interessa nao e' que a
// funcao escolha bem: e' que a faixa que SAI da importacao traga a capa boa.***

import { fetchPlaylistImport } from '../src/playlist-import-providers.mjs';

// ═══════════════════════════════════════════════════════════════════════════
// O `fetch` FALSO — *com a forma REAL de cada ponto da cadeia*
// ═══════════════════════════════════════════════════════════════════════════
//
// ***O Spotify público não é um pedido: são QUATRO.***
//
//     1. open.spotify.com/api/server-time   ->  o relógio deles
//     2. open.spotify.com/api/token         ->  o token anónimo (TOTP)
//     3. api-partner.../pathfinder          ->  a playlist INTEIRA
//     4. (reserva) open.spotify.com/embed   ->  só 100 faixas, e sem capa
//
// *Um `fetch` falso que só responda a UMA destas não testa o caminho: testa
// uma versão do caminho que não existe.* **Foi o que me aconteceu na primeira
// tentativa — o teste bateu no `embed`, que exige `__NEXT_DATA__`, e caiu.**
//
// > ### ***"Um instrumento que não distingue onde está a falhar não mediu o***
// > ### ***caminho — mediu a sua própria simplificação."***

import { createHmac } from 'node:crypto';

/** *Um `fetch` falso que responde a UM ponto só — para o Deezer.* */
function respostaFalsa(corpo, { status = 200 } = {}) {
  const pedidos = [];
  const fetchFalso = async (url) => {
    pedidos.push(String(url));
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: { get: () => 'application/json' },
      async json() { return corpo; },
      async text() { return JSON.stringify(corpo); },
    };
  };
  return { fetchFalso, pedidos };
}

/** *Um `fetch` falso que responde à cadeia INTEIRA do Spotify público.* */
function servidorFalso({ faixas, total, nome = 'As Melhores' } = {}) {
  const pedidos = [];
  const fetchFalso = async (url) => {
    const u = String(url);
    pedidos.push(u);
    const ok = (corpo, tipo = 'application/json') => ({
      ok: true, status: 200,
      headers: { get: () => tipo },
      async json() { return typeof corpo === 'string' ? JSON.parse(corpo) : corpo; },
      async text() { return typeof corpo === 'string' ? corpo : JSON.stringify(corpo); },
    });

    if (u.includes('/api/server-time')) return ok({ serverTime: 1761600000 });
    if (u.includes('/api/token')) return ok({ accessToken: 'token-anonimo-de-teste' });
    if (u.includes('pathfinder')) {
      return ok({ data: { playlistV2: { name: nome,
        content: { totalCount: total ?? faixas.length, items: faixas } } } });
    }
    if (u.includes('/embed/')) {
      // ***A RESERVA — e ela NÃO tem capa nenhuma.*** *Se o teste bater aqui, a
      // faixa entra com `artworkUrl` vazio — e é isso que o teste deteta.*
      return ok('<html><body>sem __NEXT_DATA__</body></html>', 'text/html');
    }
    return { ok: false, status: 404, headers: { get: () => 'text/plain' },
      async json() { return {}; }, async text() { return 'nao encontrado'; } };
  };
  return { fetchFalso, pedidos };
}

/** *O `hmacSha1` que o servidor passa por PARÂMETRO — *o TOTP real.** */
const hmacSha1 = (chave, msg) =>
  new Uint8Array(createHmac('sha1', Buffer.from(chave)).update(Buffer.from(msg)).digest());

/** *Um item do `pathfinder` — *a forma real, com `albumOfTrack.coverArt`.** */
function itemDoPathfinder(fontes) {
  return {
    itemV2: { data: {
      uri: 'spotify:track:' + 'a'.repeat(22),
      name: 'Believer',
      trackDuration: { totalMilliseconds: 204000 },
      artists: { items: [{ profile: { name: 'Imagine Dragons' } }] },
      albumOfTrack: { coverArt: { sources: fontes } },
    } },
  };
}

const ID_SPOTIFY = '37i9dQZF1DXcBWIGoYBM5M';

// ═══════════════════════════════════════════════════════════════════════════
// 4. AS CARAS QUE FALTAVAM — *no caminho da IMPORTAÇÃO*
// ═══════════════════════════════════════════════════════════════════════════
//
// ***O `#1545` foi corrigido no `providers.js`, e os testes acima já o
// exigiam.*** *Mas o `playlist-import-providers.mjs` tinha as suas próprias
// regras — e avariadas nas duas:*
//
//     images.find(i => i?.url)?.url       ->  ***a PRIMEIRA***
//     album.cover_medium ?? album.cover   ->  ***o segundo menor***
//
// ***E é este caminho que a vitrine usa.*** *A home pede a faixa ao
// `providers.js`; a vitrine recebe a `artworkUrl` já importada — *e a
// importação passava por aqui.*
//
// > ### ***"A correção existia e estava a ser contornada. E um caminho que***
// > ### ***contorna a cura é um caminho que continua avariado."***
//
// *MEDIDO, antes da cura* (`sondas/_de-onde-vem-o-250x250.py`):
//
//     1000x1000 ... 13 imagens ...  #featured-art, .cover           3,31x  OK
//     250x250 ....  20 imagens ...  .cover, .sidebar-favorite,
//                                   .vitrine-faixa                   0,83x  PIXELADA
//
// ***O mesmo documento, duas resoluções — logo dois caminhos.***

test('o SPOTIFY traz a MAIOR imagem, e não a primeira da lista', async () => {
  // ***O `coverArt.sources` do Spotify vem da MENOR para a maior.*** *É esse
  // o contrato da resposta deles — e é o que torna `.find(i => i?.url)` uma
  // escolha deliberada da pior.*
  //
  // > ### ***"Um `find` sem critério não escolhe: *aceita.* E aceitar a***
  // > ### ***primeira é aceitar a de `64 px`, sempre."***
  const { fetchFalso, pedidos } = servidorFalso({
    faixas: [itemDoPathfinder([
      { url: 'https://i.scdn.co/image/pequena64', width: 64, height: 64 },
      { url: 'https://i.scdn.co/image/media300', width: 300, height: 300 },
      { url: 'https://i.scdn.co/image/grande640', width: 640, height: 640 },
    ])],
  });
  const r = await fetchPlaylistImport(
    { provider: 'spotify', id: ID_SPOTIFY, publicPreview: true }, fetchFalso, hmacSha1,
  );
  assert.equal(r.tracks.length, 1, 'a importação tinha de trazer uma faixa');
  assert.equal(
    r.tracks[0].artworkUrl,
    'https://i.scdn.co/image/grande640',
    'devia escolher a de 640 — *não a primeira da lista, que é a de 64*',
  );
  // *E a prova de que passou pelo `pathfinder`, e não pela reserva:*
  assert.ok(pedidos.some((u) => u.includes('pathfinder')),
    'o caminho tinha de ser o pathfinder — *a reserva não traz capa*');
  assert.ok(!pedidos.some((u) => u.includes('/embed/')),
    'não devia ter caído para a reserva');
});

test('a ORDEM das imagens não muda a resposta da importação', async () => {
  // ***E a segunda forma do mesmo contrato.*** *Se a resposta muda quando se
  // baralha a entrada, o código está a ler **a posição** e não **o valor**.*
  const fontes = [
    { url: 'a64', width: 64 }, { url: 'b300', width: 300 }, { url: 'c640', width: 640 },
  ];
  for (const ordem of [[0, 1, 2], [2, 1, 0], [1, 2, 0], [1, 0, 2]]) {
    const { fetchFalso } = servidorFalso({
      faixas: [itemDoPathfinder(ordem.map((i) => fontes[i]))],
    });
    const r = await fetchPlaylistImport(
      { provider: 'spotify', id: ID_SPOTIFY, publicPreview: true }, fetchFalso, hmacSha1,
    );
    assert.equal(r.tracks[0].artworkUrl, 'c640',
      'com a ordem [' + ordem.map((i) => fontes[i].width).join(', ') + '] devia dar c640');
  }
});

test('o DEEZER traz o `cover_xl`, e não o `cover_medium`', async () => {
  // ***O Deezer manda SEIS campos de capa, e o app usava o segundo menor.***
  //
  //     cover_small   56x56
  //     cover_medium 250x250   <- ***o que o app pedia***
  //     cover_big    500x500
  //     cover_xl    1000x1000  <- ***o que já vinha na resposta***
  //
  // *O `cover_xl` não exigia pedido nenhum: **o pixel já vinha, e o app
  // escolhia o tamanho que não lhe servia.*** *A `250x250` na vitrine vem
  // daqui.*
  const CDN = 'https://e-cdns-images.dzcdn.net/images/cover/ab/';
  const { fetchFalso } = respostaFalsa({
    data: [{
      id: 1234567, title: 'Believer', duration: 204, readable: true,
      artist: { name: 'Imagine Dragons' },
      album: {
        cover_small: CDN + '56x56-000000-80-0-0.jpg',
        cover_medium: CDN + '250x250-000000-80-0-0.jpg',
        cover_big: CDN + '500x500-000000-80-0-0.jpg',
        cover_xl: CDN + '1000x1000-000000-80-0-0.jpg',
      },
    }],
    total: 1,
  });
  const r = await fetchPlaylistImport({ provider: 'deezer', id: '908622995' }, fetchFalso);
  assert.equal(r.tracks.length, 1);
  assert.equal(
    r.tracks[0].artworkUrl,
    CDN + '1000x1000-000000-80-0-0.jpg',
    'devia escolher o `cover_xl` — *e nunca o `cover_medium` de 250*',
  );
  // *E a prova em forma de regra: **nenhuma capa importada pode ter `250x250`
  // no caminho.*** *Foi isso que a sonda mediu a `0,83x`.*
  assert.ok(
    !/\/250x250-/.test(r.tracks[0].artworkUrl),
    'a capa importada não pode trazer o sufixo de 250 — *é o que a vitrine mostrava pixelado*',
  );
});

test('a importação continua a aguentar as entradas que já serviam', async () => {
  // ***A cura não pode partir o que funcionava.*** *Estas são as formas que a
  // resposta real tem quando a faixa não traz capa nenhuma.*
  const { fetchFalso } = respostaFalsa({
    data: [{ id: 1, title: 'Sem capa', duration: 100, readable: true,
      artist: { name: 'A' }, album: {} }],
    total: 1,
  });
  const r = await fetchPlaylistImport({ provider: 'deezer', id: '908622995' }, fetchFalso);
  assert.equal(r.tracks.length, 1, 'a faixa tem de continuar a entrar');
  assert.equal(r.tracks[0].artworkUrl, '', 'sem capa nenhuma, string vazia — e não lançar');
});

test('uma imagem SEM medida declarada não ganha de uma que se declara', async () => {
  // ***É o caso que a lista real do Spotify tem.*** *Alguns itens vêm sem
  // `width` — e um item sem medida vale `0`, **logo perde para qualquer um que
  // se declare**, mesmo um pequeno.*
  //
  // > ### ***"Escolher o desconhecido é o mesmo que não escolher."***
  const { fetchFalso } = servidorFalso({
    faixas: [itemDoPathfinder([
      { url: 'sem-medida.jpg' }, { url: 'pequena64.jpg', width: 64 },
    ])],
  });
  const r = await fetchPlaylistImport(
    { provider: 'spotify', id: ID_SPOTIFY, publicPreview: true }, fetchFalso, hmacSha1,
  );
  assert.equal(r.tracks[0].artworkUrl, 'pequena64.jpg');
});

// ═══════════════════════════════════════════════════════════════════════════
// O CONTROLE — *a prova de que este teste distingue a cura do defeito*
// ═══════════════════════════════════════════════════════════════════════════
test('O CONTROLE: a regra ANTIGA falha estes mesmos casos', () => {
  // ***Um teste que passa dos dois lados não mediu nada.*** *Aqui estão as
  // duas regras antigas, escritas tal como estavam — a correr contra os MESMOS
  // dados que as curas tratam.*
  //
  // > ### ***"E uma cura só é cura se o defeito voltar quando ela sai."***
  //
  // *Se algum dia alguém apagar a correção do `playlist-import-providers.mjs`,
  // são estes `assert` que explicam **porque é que os testes de cima caem** —
  // em vez de deixar só um «esperado 640, veio 64».*
  const primeiraQueServe = (images) =>
    (Array.isArray(images) ? images : []).find((i) => i?.url)?.url ?? '';
  const segundoMenorDeezer = (album) =>
    album?.cover_medium ?? album?.cover ?? '';

  const fontes = [
    { url: 'pequena64', width: 64 },
    { url: 'media300', width: 300 },
    { url: 'grande640', width: 640 },
  ];
  assert.equal(primeiraQueServe(fontes), 'pequena64',
    'o controlo tem de reproduzir o defeito do Spotify — *senão não é controlo*');
  assert.notEqual(maiorCapa(fontes, 0), primeiraQueServe(fontes),
    'a cura tem de dar resposta DIFERENTE da regra antiga');

  const album = { cover_medium: '250x250.jpg', cover_xl: '1000x1000.jpg' };
  assert.equal(segundoMenorDeezer(album), '250x250.jpg',
    'o controlo tem de reproduzir o defeito do Deezer');
  assert.notEqual(maiorCapaDeezer(album), segundoMenorDeezer(album),
    'a cura tem de dar o `cover_xl`, e não o `cover_medium`');
});
