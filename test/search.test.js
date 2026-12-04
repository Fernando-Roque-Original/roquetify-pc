import test from "node:test";
import assert from "node:assert/strict";
import { catalog } from "../src/data.js";
import { SearchCache, mergeSearchResults, normalizeText, searchCatalog, similarityScore } from "../src/search.js";
import {
  chooseYouTubeMatch, duracaoHonesta, mapAudiusPlaylist, mapAudiusTrack, mapAudiusUser,
  mapDeezerAlbum, mapDeezerArtist, mapDeezerPlaylist, mapDeezerTrack,
  mapInternetArchiveTrack, mapItunesTrack, mapMusicBrainzRecording,
  mapRadioStation, mapSpotifyEmbed, mapYouTubeVideo, parseSpotifyReference,
  rankYouTubeMatches
} from "../src/providers.js";

test("normaliza acentos e pontuação", () => {
  assert.equal(normalizeText("Órbita—Baixa!"), "orbita baixa");
});

test("prioriza correspondência exata no nome", () => {
  const result = searchCatalog(catalog, "Lina Prado");
  assert.equal(result.topResult.id, "a1");
});

test("tolera pequenas diferenças de escrita", () => {
  const result = searchCatalog(catalog, "Lna Prdo");
  assert.equal(result.topResult.id, "a1");
  assert.ok(similarityScore("Lna Prdo", "Lina Prado") > 0.5);
});

test("encontra por tag e agrupa por categoria", () => {
  const result = searchCatalog(catalog, "mar");
  assert.ok(result.total > 4);
  assert.ok(result.sections.tracks.total > 0);
  assert.ok(result.sections.podcasts.total > 0);
});

test("filtra e pagina uma categoria", () => {
  const first = searchCatalog(catalog, "a", { category: "tracks", limit: 3 });
  assert.equal(first.items.length, 3);
  assert.equal(first.nextOffset, 3);
  assert.ok(first.items.every((item) => item.type === "tracks"));
});

test("cache expira pelo TTL", () => {
  const cache = new SearchCache(-1);
  cache.set("query", { ok: true });
  assert.equal(cache.get("query"), null);
});

test("mapeia apenas faixa pública reproduzível da Audius", () => {
  const item = mapAudiusTrack({
    id: "abc123",
    title: "Faixa real",
    duration: 180,
    permalink: "/artista/faixa-real",
    genre: "Rock",
    is_stream_gated: false,
    access: { stream: true },
    artwork: { "480x480": "https://example.com/cover.jpg" },
    user: { name: "Artista real" }
  });
  assert.equal(item.streamUrl, "/api/music-stream/abc123");
  assert.equal(item.source, "audius");
  assert.equal(mapAudiusTrack({ id: "x", title: "Bloqueada", is_stream_gated: true, user: { name: "A" } }), null);
});

test("mapeia artistas e playlists reais da Audius", () => {
  const artist = mapAudiusUser({ id: "u1", name: "Banda", handle: "banda", profile_picture: { "480x480": "cover" } });
  const playlist = mapAudiusPlaylist({ id: "p1", playlist_name: "Seleção", is_album: false, permalink: "/banda/playlist/selecao", user: { name: "Banda" }, artwork: {} });
  assert.equal(artist.type, "artists");
  assert.equal(artist.externalUrl, "https://audius.co/banda");
  assert.equal(playlist.type, "playlists");
});

test("resultados remotos aparecem antes do fallback local", () => {
  const local = searchCatalog(catalog, "rock", { limit: 8 });
  const remote = { items: [{ id: "audius:1", type: "tracks", name: "Rock público", creator: "Banda", tags: ["rock"] }], nextOffset: null };
  const merged = mergeSearchResults(local, remote, { category: "all", limit: 8 });
  assert.equal(merged.topResult.id, "audius:1");
  assert.equal(merged.remoteAvailable, true);
  assert.equal(merged.allItems.some((item) => !item.id.startsWith("audius:")), false);
});

test("mapeia somente áudio Creative Commons do Internet Archive", () => {
  const document = { identifier: "show-1", title: "Show livre", creator: "Banda livre" };
  const file = { name: "musica.mp3", title: "Música livre", length: "123" };
  const item = mapInternetArchiveTrack(document, file, { licenseurl: "https://creativecommons.org/licenses/by/4.0/" });
  assert.equal(item.source, "internet-archive");
  assert.match(item.streamUrl, /music-stream\/archive/);
  assert.equal(mapInternetArchiveTrack(document, file, {}), null);
});

test("mapeia estação ao vivo e rejeita estação quebrada", () => {
  const station = mapRadioStation({
    stationuuid: "radio-1", name: "Rádio Teste", country: "Brasil",
    url_resolved: "https://example.test/live", lastcheckok: 1, codec: "MP3"
  });
  assert.equal(station.type, "stations");
  assert.equal(station.isLive, true);
  assert.equal(mapRadioStation({ stationuuid: "x", name: "Quebrada", url: "https://example.test", lastcheckok: 0 }), null);
});

// O teste de mapJamendoTrack foi removido junto com o provedor: a API do
// Jamendo está suspensa (responde `code: 11` em toda consulta), a função
// saiu de providers.js e o provedor saiu da lista de /api/providers.

test("mapeia gravação MusicBrainz sempre resolvível ao tocar", () => {
  const recording = {
    id: "recording-id", title: "Canção conhecida", length: 201000, isrcs: ["BRABC2600001"],
    "artist-credit": [{ name: "Artista" }], releases: [{ id: "release-id", title: "Álbum" }]
  };
  const item = mapMusicBrainzRecording(recording, { youtubeConfigured: true });
  assert.equal(item.playbackType, "youtube-resolve");
  assert.equal(item.streamUrl, "resolve:BRABC2600001");
  assert.equal(item.isrc, "BRABC2600001");
  const semIsrc = mapMusicBrainzRecording({ ...recording, isrcs: [] });
  assert.equal(semIsrc.streamUrl, "resolve:recording-id");
});

test("mapeia faixa da Deezer com prévia e ISRC", () => {
  const item = mapDeezerTrack({
    id: 528330441, readable: true, title: "Believer", isrc: "USUM71700626", rank: 946141,
    duration: 202, link: "https://www.deezer.com/track/528330441",
    preview: "https://cdns-preview.example/api/preview.mp3",
    artist: { name: "Imagine Dragons" },
    album: { title: "Evolve", cover_medium: "https://e-cdns.example/cover.jpg" }
  });
  assert.equal(item.id, "deezer:528330441");
  assert.equal(item.streamUrl, "resolve:USUM71700626");
  assert.equal(item.playbackType, "youtube-resolve");
  assert.equal(item.isrc, "USUM71700626");
  const semPrevia = mapDeezerTrack({ id: 1, title: "X", artist: { name: "A" } });
  assert.equal(semPrevia.streamUrl, "resolve:1");
  assert.equal(mapDeezerTrack({ id: "ruim", title: "X", artist: { name: "A" } }), null);
});

test("mapeia artista, álbum e playlist da Deezer com remoteId prefixado", () => {
  const artist = mapDeezerArtist({ id: 416239, name: "Imagine Dragons", nb_fan: 4837558, link: "https://www.deezer.com/artist/416239" });
  assert.equal(artist.type, "artists");
  assert.equal(artist.remoteId, "deezer:416239");
  const album = mapDeezerAlbum({ id: 103248, title: "Evolve", artist: { name: "Imagine Dragons" } });
  assert.equal(album.type, "albums");
  const playlist = mapDeezerPlaylist({ id: 1995487362, title: "Top Brasil", user: { name: "Deezer" } });
  assert.equal(playlist.type, "playlists");
});

test("mapeia prévia do iTunes", () => {
  const item = mapItunesTrack({
    trackId: 1411628233, trackName: "Believer", artistName: "Imagine Dragons",
    collectionName: "Evolve", primaryGenreName: "Alternative", trackTimeMillis: 204345,
    previewUrl: "https://audio-ssl.itunes.example/preview.m4a",
    artworkUrl100: "https://is1.example/100x100bb.jpg"
  });
  assert.equal(item.id, "itunes:1411628233");
  assert.equal(item.streamUrl, "resolve:1411628233");
  // ***O `#1545` — antes aqui se lia `300x300bb.jpg`.***
  //
  // > ### ***"Aquele `300` nao era um contrato: era o DEFEITO escrito como se
  // > ### fosse expectativa. Um teste que afirma o defeito tranca o defeito."***
  //
  // *O sufixo da URL do iTunes e' um MOLDE — o numero diz o tamanho que se
  // quer, nao o tamanho que veio.* **O app pedia `300`, que e' um tamanho de
  // cartao, e mostrava a mesma capa a `388 px` na vitrine.** *A sonda mediu
  // `0,64x` de pixelagem; o `1000x1000` ja' era servivel e nao custava pedido
  // novo. Ver `test/as-capas-no-maior-tamanho.test.js` e `#1545`.*
  assert.equal(item.artworkUrl, "https://is1.example/1000x1000bb.jpg");
  assert.equal(mapItunesTrack({ trackId: 1, trackName: "X", artistName: "A" }), null);
});

test("reaproveita o ranking de correspondência para prévias da Deezer", () => {
  const candidates = ["Believer (Karaoke)", "Believer", "Believer (Ao vivo)"]
    .map((title, index) => mapDeezerTrack({
      id: 100 + index, title, duration: 200, preview: `https://preview.example/${index}.mp3`,
      artist: { name: "Imagine Dragons" }
    }));
  assert.equal(chooseYouTubeMatch(candidates, { title: "Believer", artist: "Imagine Dragons" }), candidates[1]);
});

test("mapeia somente vídeos válidos do YouTube", () => {
  const item = mapYouTubeVideo({
    id: { videoId: "dQw4w9WgXcQ" },
    snippet: { title: "Vídeo", channelTitle: "Canal", thumbnails: { high: { url: "https://example.test/thumb.jpg" } } }
  });
  assert.equal(item.playbackType, "youtube");
  assert.equal(item.streamUrl, "youtube:dQw4w9WgXcQ");
  assert.equal(mapYouTubeVideo({ id: { videoId: "inválido" }, snippet: { title: "X" } }), null);
});

test("decodifica títulos e prefere correspondência oficial sem versões indesejadas", () => {
  const candidates = [
    { name: "Canção &amp; Saudade (Karaoke)", creator: "Canal aleatório" },
    { name: "Canção & Saudade (Official Audio)", creator: "Artista - Topic" },
    { name: "Canção & Saudade (Ao vivo)", creator: "Artista" }
  ].map((item, index) => mapYouTubeVideo({
    id: { videoId: `videoid000${index}` },
    snippet: { title: item.name, channelTitle: item.creator }
  }));
  assert.equal(candidates[0].name, "Canção & Saudade (Karaoke)");
  assert.equal(chooseYouTubeMatch(candidates, { title: "Canção & Saudade", artist: "Artista" }), candidates[1]);
});

test("valida links e URIs do Spotify antes de criar um embed oficial", () => {
  const url = parseSpotifyReference("https://open.spotify.com/intl-pt/track/0Lr4kGOYn9l83EjuK6cZFQ?si=abc");
  const uri = parseSpotifyReference("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(url.uri, "spotify:track:0Lr4kGOYn9l83EjuK6cZFQ");
  assert.equal(uri.url, "https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(parseSpotifyReference("https://evil.example/track/0Lr4kGOYn9l83EjuK6cZFQ"), null);
  const item = mapSpotifyEmbed(url, { title: "Faixa oficial", provider_name: "Spotify", thumbnail_url: "https://i.scdn.co/image/example" });
  assert.equal(item.playbackType, "spotify-embed");
  assert.equal(item.streamUrl, url.uri);
});

test("paginação remota não recorta novamente a página recebida", () => {
  const local = searchCatalog(catalog, "rock", { category: "tracks", offset: 16, limit: 16 });
  const remote = {
    items: [{ id: "archive:page-2", type: "tracks", name: "Página dois", creator: "Artista" }],
    nextOffset: 32
  };
  const merged = mergeSearchResults(local, remote, { category: "tracks", offset: 16, limit: 16 });
  assert.equal(merged.items.length, 1);
  assert.equal(merged.nextOffset, 32);
});

// ============================================================================
// A DEDUPLICAÇÃO DO CLIENTE — o mesmo defeito do servidor, no outro lugar
// ============================================================================
//
// O `mergeSearchResults` tem a sua própria chave de deduplicação, e ela era
// `nome|artista` — sem o `type`. O mesmo defeito que existia em
// `deduplicarPorIdentidade`, no `rank.mjs`, escrito de novo aqui.
//
// Estes testes travam a chave. O par que os motiva é REAL e está medido: um
// PERFIL chamado "Envolver" e uma FAIXA chamada "Envolver", os dois creditados
// a "Anitta". Fundi-los esconde um dos dois do usuário.

test("DEDUP DO CLIENTE: um artista e uma faixa de mesmo nome não são fundidos", () => {
  const local = searchCatalog(catalog, "envolver", { category: "all", offset: 0, limit: 8 });
  const remote = {
    items: [
      { id: "audius:art", type: "artists", name: "Envolver", creator: "Anitta" },
      { id: "deezer:trk", type: "tracks", name: "Envolver", creator: "Anitta" }
    ]
  };
  const merged = mergeSearchResults(local, remote, { category: "all" });
  const tipos = merged.items.map((i) => i.type);
  assert.ok(tipos.includes("artists"), "o perfil foi fundido com a faixa");
  assert.ok(tipos.includes("tracks"), "a faixa foi fundida com o perfil");
});

test("DEDUP DO CLIENTE: a MESMA faixa vinda de duas fontes ainda é fundida", () => {
  // A correção não pode ter desligado a deduplicação de verdade: quando o
  // tipo É o mesmo, a mesma gravação continua sendo uma só.
  const local = searchCatalog(catalog, "blinding lights", { category: "all", offset: 0, limit: 8 });
  const remote = {
    items: [
      { id: "deezer:trk", type: "tracks", name: "Blinding Lights", creator: "The Weeknd" },
      { id: "audius:trk", type: "tracks", name: "Blinding Lights", creator: "The Weeknd" }
    ]
  };
  const merged = mergeSearchResults(local, remote, { category: "all" });
  const iguais = merged.items.filter(
    (i) => i.type === "tracks" && normalizeText(i.name) === "blinding lights" && normalizeText(i.creator) === "the weeknd"
  );
  assert.equal(iguais.length, 1, "a mesma faixa deixou de ser fundida");
});

test("DEDUP DO CLIENTE: o artista e a faixa sobrevivem ao filtro de categoria", () => {
  // A consequência prática: com o filtro em "tracks", a faixa tem de aparecer
  // mesmo tendo vindo depois de um perfil homônimo.
  const local = searchCatalog(catalog, "envolver", { category: "tracks", offset: 0, limit: 8 });
  const remote = {
    items: [
      { id: "audius:art", type: "artists", name: "Envolver", creator: "Anitta" },
      { id: "deezer:trk", type: "tracks", name: "Envolver", creator: "Anitta" }
    ]
  };
  const merged = mergeSearchResults(local, remote, { category: "tracks" });
  assert.ok(
    merged.items.some((i) => i.type === "tracks" && i.creator === "Anitta"),
    "a faixa sumiu por causa do perfil homônimo"
  );
  assert.ok(merged.items.every((i) => i.type === "tracks"), "o filtro deixou passar outra categoria");
});

// ============================================================================
// A DURAÇÃO DE UMA AMOSTRA NÃO É A DURAÇÃO DA GRAVAÇÃO
// ============================================================================
//
// MEDIDO no navegador: "Arde Outra Vez" do Thalles Roberto (430 s reais) vinha
// do Deezer com `durationSeconds: 430` e um `previewUrl` de 30 s. O cartão
// mostrava 7:10 e tocava 30 s. A duração cheia ainda dava à amostra uma
// vantagem de identidade que ela não deveria ter.

test("DURACAO: quem resolve integral mantém a duração verdadeira", () => {
  // O `previewUrl` de reserva NÃO rebaixa o item: ele existe para o caso de a
  // resolução falhar. Medido no navegador, este caminho entrega os 430 s.
  const item = { playbackType: "youtube-resolve", durationSeconds: 430, previewUrl: "https://cdn/p.mp3" };
  assert.equal(duracaoHonesta(item).durationSeconds, 430);
});

test("DURACAO: áudio direto do provedor mantém a duração verdadeira", () => {
  const item = { playbackType: "audio", durationSeconds: 227, previewUrl: "https://cdn/p.mp3" };
  assert.equal(duracaoHonesta(item).durationSeconds, 227);
});

test("DURACAO: uma prévia sem caminho integral não se anuncia com a duração cheia", () => {
  // Não sabemos quantos segundos tem a amostra — o Deezer não diz, e o
  // cabeçalho só vem ao tocar. Então a duração é DESCONHECIDA (0), que é o
  // que zero significa em todo este módulo: "não sei".
  const item = { durationSeconds: 430, previewUrl: "https://cdn/p.mp3" };
  assert.equal(duracaoHonesta(item).durationSeconds, 0, "a amostra mentiu a duração");
});

test("DURACAO: item sem prévia nunca é alterado", () => {
  const item = { durationSeconds: 195 };
  assert.equal(duracaoHonesta(item).durationSeconds, 195);
  assert.equal(duracaoHonesta(null), null);
});

// ============================================================================
// A ORDEM DAS TENTATIVAS É O RESULTADO
// ============================================================================
//
// MEDIDO, e este é o defeito que estas três linhas travam. Busca "Evidências
// Chitaozinho e Xororó", dois candidatos:
//
//     Y59pC4FcBxM  "Evidências (Remastered 2020)"  Chitãozinho & Xororó - Topic
//     Y91aHs8QI7M  "Evidências"                    CHXVEVO          <-- OFICIAL
//
// `searchYouTubeDirect` testa um candidato por vez até achar um que TOCA —
// e tocar é caro (baixa a página do watch), então existe um teto. Testando na
// ordem em que o YouTube devolveu, o "Remastered" era alcançado antes e vencia
// por CHEGAR PRIMEIRO, não por ser melhor.
//
// `chooseYouTubeMatch` sempre soube a resposta. Ele só não estava sendo
// perguntado ANTES de a ordem ser decidida.

test("ORDEM: o placar do YouTube é exposto, não só o vencedor", () => {
  const r = rankYouTubeMatches(
    [
      { videoId: "a", name: "Evidências (Remastered 2020)", creator: "Chitãozinho & Xororó - Topic", type: "tracks" },
      { videoId: "b", name: "Evidências", creator: "CHXVEVO", type: "tracks" }
    ],
    { title: "Evidencias", artist: "Chitaozinho e Xororo" }
  );
  // Captura preservada: CHXVEVO nao traz o nome solicitado no titulo/canal.
  // Sem metadados de alias verificado ele nao pode ser aceito automaticamente.
  assert.equal(r.length, 1, "somente o candidato com evidencia de artista e elegivel");
  assert.equal(r[0].item.videoId, "a");
  assert.ok(r.every((x) => Number.isFinite(x.score)), "cada linha precisa de um placar numérico");
});

test("ORDEM: captura com alias desconhecido nao supera o credito verificavel", () => {
  const r = rankYouTubeMatches(
    [
      { videoId: "a", name: "Evidências (Remastered 2020)", creator: "Chitãozinho & Xororó - Topic", type: "tracks" },
      { videoId: "b", name: "Evidências", creator: "CHXVEVO", type: "tracks" }
    ],
    { title: "Evidencias", artist: "Chitaozinho e Xororo" }
  );
  assert.equal(r[0].item.videoId, "a", "CHXVEVO exige evidencia adicional, nao uma allowlist inventada");
});

test("ORDEM: o placar do rank é o MESMO numero que o chooseYouTubeMatch usa", () => {
  // A regra de identidade tem de existir UMA vez. Se `rankYouTubeMatches`
  // reimplementasse a fórmula, as duas versões divergiriam — e este projeto já
  // pagou esse preço antes.
  const candidatos = [
    { videoId: "a", name: "Evidências (Remastered 2020)", creator: "Chitãozinho & Xororó - Topic", type: "tracks" },
    { videoId: "b", name: "Evidências", creator: "CHXVEVO", type: "tracks" }
  ];
  const porRank = rankYouTubeMatches(candidatos, { title: "Evidencias", artist: "Chitaozinho e Xororo" });
  const porChoose = chooseYouTubeMatch(candidatos, { title: "Evidencias", artist: "Chitaozinho e Xororo" });
  assert.equal(porRank[0].item.videoId, porChoose.videoId, "as duas funções discordaram");
});

test("ORDEM: lista vazia não quebra", () => {
  assert.deepEqual(rankYouTubeMatches([], { title: "x", artist: "y" }), []);
  assert.deepEqual(rankYouTubeMatches(null, { title: "x", artist: "y" }), []);
});

test('ORDEM: fixture sintetica compara placares entre dois candidatos elegiveis', () => {
  // Nao altera os titulos capturados acima: este caso e sintese controlada
  // para isolar ordenacao quando AMBOS carregam evidencia textual do artista.
  const candidates = [
    { videoId: 'synthetic-a', name: 'Evidencias (Remastered 2020)', creator: 'Chitaozinho e Xororo - Topic' },
    { videoId: 'synthetic-b', name: 'Evidencias', creator: 'Chitaozinho e Xororo' }
  ];
  const request = { title: 'Evidencias', artist: 'Chitaozinho e Xororo' };
  const ranking = rankYouTubeMatches(candidates, request);
  assert.equal(ranking.length, 2);
  assert.equal(ranking[0].item, candidates[1]);
  assert.ok(ranking[0].score > ranking[1].score);
  assert.equal(chooseYouTubeMatch(candidates, request), ranking[0].item);
});
