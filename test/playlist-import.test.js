import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlaylistImport, parsePlaylistReference, exportPlaylistData } from '../src/playlist-import.mjs';

test('JSON local preserva ordem e marcadores e resolve metadados somente ao tocar', () => {
  const parsed = parsePlaylistImport(JSON.stringify({ nome: 'Meu rock', faixas: [
    { title: 'Faixa (Live)', artist: 'Banda' },
    { name: 'Faixa (Remix)', creator: 'Banda', durationSeconds: 240 }
  ] }));
  assert.equal(parsed.name, 'Meu rock');
  assert.deepEqual(parsed.tracks.map((track) => track.name), ['Faixa (Live)', 'Faixa (Remix)']);
  assert.ok(parsed.tracks.every((track) => track.type === 'tracks' && track.playbackType === 'youtube-resolve' && track.streamUrl.startsWith('resolve:')));
  assert.equal(parsed.tracks[0].durationSeconds, 0);
  assert.notEqual(parsed.tracks[0].id, parsed.tracks[1].id);
  assert.equal(parsed.tracks[0].id, parsePlaylistImport(JSON.stringify([{ title: 'Faixa (Live)', artist: 'Banda' }])).tracks[0].id);
});

test('opção explícita deduplicate remove duplicatas sem reordenar as faixas', () => {
  const parsed = parsePlaylistImport(JSON.stringify([
    { title: 'Primeira', artist: 'Banda', source: 'spotify', remoteId: 'abc' },
    { title: 'Repetida', artist: 'Banda', source: 'spotify', remoteId: 'abc' },
    { title: 'Segunda', artist: 'Outra', isrc: 'BR-ABC-24-12345' },
    { title: 'Segunda', artist: 'Outra', isrc: 'BRABC2412345' }
  ]), { deduplicate: true });
  assert.equal(parsed.tracks[0].id, 'spotify:abc');
  assert.match(parsed.tracks[1].id, /^imported:/);
  assert.deepEqual(parsed.tracks.map((track) => track.name), ['Primeira', 'Segunda']);
  assert.equal(parsed.warnings.filter((warning) => /duplicad/i.test(warning)).length, 2);
  assert.equal(parsed.tracks[0].remoteId, 'abc');
});

test('ISRC compartilhado não funde a gravação original com a versão Live', () => {
  const parsed = parsePlaylistImport(JSON.stringify([
    { title: 'Faixa', artist: 'Banda', isrc: 'BRABC2412345' },
    { title: 'Faixa (Live)', artist: 'Banda', isrc: 'BRABC2412345' },
    { title: 'Faixa (Remix)', artist: 'Banda', isrc: 'BRABC2412345' }
  ]));
  assert.deepEqual(parsed.tracks.map((track) => track.name), ['Faixa', 'Faixa (Live)', 'Faixa (Remix)']);
  assert.equal(new Set(parsed.tracks.map((track) => track.id)).size, 3);
  assert.equal(parsed.warnings.length, 0);
});

test('estrutura inválida falha com índice e metadado sem artista gera aviso', () => {
  for (const payload of [{}, { tracks: null }, { tracks: [null] }, { tracks: ['música'] }, { tracks: [{ artist: 'Banda' }] }]) {
    assert.throws(() => parsePlaylistImport(JSON.stringify(payload)), /faixa|título/i);
  }
  const parsed = parsePlaylistImport('[{"title":"Sem crédito","durationSeconds":"n/a"}]');
  assert.equal(parsed.tracks[0].creator, '');
  assert.equal(parsed.tracks[0].durationSeconds, 0);
  assert.ok(parsed.warnings.some((warning) => /artista/i.test(warning)));
});

test('CSV RFC4180 aceita BOM, aspas escapadas, vírgula e título multilinha', () => {
  const csv = '\uFEFFTrack Name,Artist Name,Duration (ms),ISRC,Source,Track ID\r\n"Canção, \"\"ao vivo\"\"\nParte II",Banda,245100,BRABC2412345,spotify,abc\r\nRemix,Outra,,USABC2412345,deezer,42\r\n';
  const parsed = parsePlaylistImport(csv, { filename: 'Minha seleção.csv' });
  assert.equal(parsed.name, 'Minha seleção');
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.tracks[0].name, 'Canção, "ao vivo"\nParte II');
  assert.equal(parsed.tracks[0].durationSeconds, 245.1);
  assert.equal(parsed.tracks[0].id, 'spotify:abc');
  assert.equal(parsed.tracks[1].durationSeconds, 0);
});

test('CSV ponto e vírgula aceita cabeçalhos portugueses e duração de relógio', () => {
  const parsed = parsePlaylistImport('Título;Artista;Duração;ISRC\n"Faixa; Remix";"Banda, Voz";1:02:03;BRABC2412345\nOutra;Voz;03:05;USABC2412345', { format: 'csv' });
  assert.deepEqual(parsed.tracks.map((track) => track.durationSeconds), [3723, 185]);
  assert.equal(parsed.tracks[0].creator, 'Banda, Voz');
  assert.equal(parsed.tracks[0].name, 'Faixa; Remix');
});

test('CSV inválido é recusado sem executar conteúdo ou deslocar colunas', () => {
  for (const csv of ['title,artist\n"sem fechar,Artista', 'title,artist\n"Título"lixo,Artista', 'title,artist\nTítulo,Artista,extra', 'album,artist\nDisco,Banda', 'title,artist\nTít"ulo,Artista']) {
    assert.throws(() => parsePlaylistImport(csv, { format: 'csv' }), /CSV|cabeçalho|coluna|aspas/i);
  }
  const literal = parsePlaylistImport('title,artist\n=SUM(A1:A2),Banda', { format: 'csv' });
  assert.equal(literal.tracks[0].name, '=SUM(A1:A2)');
});

test('referências permitem apenas playlists dos três serviços e removem tracking', () => {
  const spotifyId = '37i9dQZF1DXcBWIGoYBM5M';
  assert.deepEqual(parsePlaylistReference(`spotify:playlist:${spotifyId}`), { provider: 'spotify', id: spotifyId, url: `https://open.spotify.com/playlist/${spotifyId}` });
  assert.equal(parsePlaylistReference(`https://open.spotify.com/intl-pt/playlist/${spotifyId}?si=tracking`).url, `https://open.spotify.com/playlist/${spotifyId}`);
  assert.deepEqual(parsePlaylistReference('https://music.youtube.com/playlist?list=PLabc_123-xyz&si=tracking'), { provider: 'youtube', id: 'PLabc_123-xyz', url: 'https://music.youtube.com/playlist?list=PLabc_123-xyz' });
  assert.equal(parsePlaylistReference('https://www.youtube.com/playlist?list=OLAK5uy_test').provider, 'youtube');
  assert.deepEqual(parsePlaylistReference('https://www.deezer.com/br/playlist/123456?utm_source=x'), { provider: 'deezer', id: '123456', url: 'https://www.deezer.com/playlist/123456' });
});

test('referências rejeitam outros esquemas, host falso, credenciais e URLs de faixa', () => {
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'http://127.0.0.1/playlist?list=PLabc', 'https://youtube.com.evil.test/playlist?list=PLabc', 'https://user:secret@youtube.com/playlist?list=PLabc', 'https://youtube.com:8443/playlist?list=PLabc', 'https://www.youtube.com/watch?v=abcdefghijk&list=PLabc', 'https://www.youtube.com/playlist?list=PLabc&list=PLdef', 'https://www.deezer.com/playlist/0', 'https://www.deezer.com/playlist/-12', 'https://www.deezer.com/track/123', 'https://open.spotify.com/track/37i9dQZF1DXcBWIGoYBM5M', 'spotify:track:37i9dQZF1DXcBWIGoYBM5M', 'https://open.spotify.com/playlist/invalid']) {
    assert.equal(parsePlaylistReference(url), null, url);
  }
});

test('exportação versionada faz round trip portátil preservando origem e identidade', () => {
  const playlist = { nome: 'Viagem', origin: { provider: 'deezer', id: '123', url: 'https://www.deezer.com/playlist/123' }, faixas: [
    { id: 'deezer:42', remoteId: '42', name: 'Música (Live)', creator: 'Banda', source: 'deezer', catalogSource: 'deezer', isrc: 'BRABC2412345', durationSeconds: 244, streamUrl: 'https://cdn.test/audio?token=SECRET', apiKey: 'SECRET', headers: { authorization: 'SECRET' }, artworkUrl: 'https://cover.test/public.jpg' },
    { id: 'youtube:abcdefghijk', videoId: 'abcdefghijk', name: 'Outra', creator: 'Voz', streamUrl: 'ytmusic:abcdefghijk', playbackType: 'audio', source: 'youtube-music' }
  ] };
  const exported = exportPlaylistData(playlist);
  assert.equal(typeof exported, 'string');
  assert.doesNotMatch(exported, /SECRET|authorization|apiKey|streamUrl/);
  const payload = JSON.parse(exported);
  assert.equal(payload.format, 'roquetify-playlist');
  assert.equal(payload.version, 1);
  const parsed = parsePlaylistImport(exported);
  assert.equal(parsed.name, 'Viagem');
  assert.deepEqual(parsed.origin, playlist.origin);
  assert.equal(parsed.tracks[0].id, 'deezer:42');
  assert.equal(parsed.tracks[0].isrc, 'BRABC2412345');
  assert.equal(parsed.tracks[0].artworkUrl, 'https://cover.test/public.jpg');
  assert.equal(parsed.tracks[0].playbackType, 'youtube-resolve');
  assert.equal(parsed.tracks[1].streamUrl, 'ytmusic:abcdefghijk');
  assert.equal(parsed.tracks[1].videoId, 'abcdefghijk');
  assert.equal(parsed.tracks[1].playbackType, 'audio');
});

test('versões e formatos desconhecidos são recusados e URLs com segredo não são exportadas', () => {
  assert.throws(() => parsePlaylistImport('{"format":"roquetify-playlist","version":2,"tracks":[]}'), /versão/i);
  assert.throws(() => parsePlaylistImport('{"format":"outro","version":1,"tracks":[]}'), /formato/i);
  const exported = exportPlaylistData({ name: 'Segura', tracks: [{ title: 'Faixa', artist: 'Banda', artworkUrl: 'https://cover.test/img?api_key=SECRET', externalUrl: 'https://user:SECRET@example.test/file', streamUrl: 'https://r1.googlevideo.com/videoplayback?sig=SECRET' }] });
  assert.doesNotMatch(exported, /SECRET|googlevideo|user:/);
  assert.throws(() => exportPlaylistData({ nome: 'inválida' }), /faixa/i);
});

test('metadados comuns de Spotify e Deezer preservam artistas e duração sem URLs de áudio', () => {
  const parsed = parsePlaylistImport(JSON.stringify([
    { name: 'Colaboração (Remix)', artists: [{ name: 'Primeiro' }, { name: 'Segundo' }], duration_ms: 192500, uri: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC' },
    { title: 'Ao vivo', artist: { name: 'Banda' }, duration: 250, source: 'deezer', remoteId: 123 }
  ]));
  // =========================================================================
  // O `creator` E O PRIMEIRO ARTISTA — e isto e uma CORRECAO, nao estilo
  // =========================================================================
  // ANTES esta assercao dizia `'Primeiro, Segundo'` — que era **exatamente o
  // valor que NAO RESOLVE**. **O teste travava o defeito como contrato**, o
  // mesmo padrao dos quatro testes do `206` sem `Range`.
  //
  // MEDIDO em 20/10/2026, na playlist real do operador (100 faixas, 42 com
  // mais de um artista):
  //
  //     "Travis Scott, Playboi Carti"  ->  NAO RESOLVE   4.259 ms
  //     "Travis Scott"                 ->  full             4 ms
  //
  //     A) com `join(', ')`  2/12 resolviam   (17%)
  //     B) so o primeiro    12/12 resolviam  (100%)
  //
  // O `creator` alimenta SEIS pontos de matching (`rank.mjs:535,766,830,1485,2157`
  // e `queue-continuation.mjs:62`) — e todos comparam com o que a FONTE
  // devolve, que e `"Travis Scott"`, nunca a lista com virgulas.
  assert.equal(parsed.tracks[0].creator, 'Primeiro');
  // A lista completa NAO se perde: vai em `artistNames`, como ARRAY — o
  // formato exigido pelo `recording-candidates.mjs:79-80`.
  assert.deepEqual(parsed.tracks[0].artistNames, ['Primeiro', 'Segundo']);
  assert.equal(parsed.tracks[0].durationSeconds, 192.5);
  assert.equal(parsed.tracks[0].source, 'spotify');
  assert.equal(parsed.tracks[0].catalogSource, 'spotify');
  assert.equal(parsed.tracks[0].remoteId, '4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(parsed.tracks[1].creator, 'Banda');
  // Um artista so NAO ganha `artistNames` — o formato nao muda sem motivo.
  assert.equal(parsed.tracks[1].artistNames, undefined);
  assert.equal(parsed.tracks[1].durationSeconds, 250);
});

test('ISRC inválido não se torna identidade compartilhada e listas grandes não são truncadas', () => {
  const parsed = parsePlaylistImport(JSON.stringify([
    { title: 'A', artist: 'Banda', isrc: 'desconhecido' },
    { title: 'B', artist: 'Banda', isrc: 'desconhecido' }
  ]));
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.tracks[0].isrc, '');
  assert.ok(parsed.warnings.some((warning) => /ISRC/i.test(warning)));
  const count = 1500;
  const large = parsePlaylistImport(JSON.stringify(Array.from({ length: count }, (_, index) => ({ title: `Faixa ${index}`, artist: 'Banda' }))));
  assert.equal(large.tracks.length, count);
  assert.equal(large.tracks.at(-1).name, 'Faixa 1499');
});

test('itens indisponíveis preservam posição sem criar reprodução falsa e licença sobrevive', () => {
  const playlist = { name: 'Importada', tracks: [
    { id: 'spotify:removed', name: 'Faixa removida', creator: 'Artista', unavailable: true, position: 3 },
    { id: 'archive:1', name: 'Livre', creator: 'Banda', licenseUrl: 'https://creativecommons.org/licenses/by/4.0/', durationSeconds: 123.456 }
  ] };
  const parsed = parsePlaylistImport(exportPlaylistData(playlist));
  assert.equal(parsed.tracks[0].unavailable, true);
  assert.equal(parsed.tracks[0].position, 3);
  assert.equal(parsed.tracks[0].streamUrl, '');
  assert.equal(parsed.tracks[0].playbackType, 'metadata');
  assert.equal(parsed.tracks[1].licenseUrl, 'https://creativecommons.org/licenses/by/4.0/');
  assert.equal(parsed.tracks[1].durationSeconds, 123.456);
});
