/**
 * Testes do módulo SoundCloud.
 *
 * O que importa proteger aqui não é o "caminho feliz" e sim as três
 * armadilhas medidas durante a integraçãão:
 *
 *   1. o `client_id` sai dos scripts da home e é achado de trás para frente;
 *   2. ele expira, e 401/403 significam "renove", não "sem permissão";
 *   3. o SoundCloud só tem HLS —— se um dia voltar a ter `progressive`,
 *      ainda queremos o HLS, porque é o que o nosso servidor costura.
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { mapSoundCloudTrack, searchSoundCloud, resolveSoundCloudSegments, isSoundCloudConfigured, esquecerClientId } from "../src/soundcloud.mjs";

/** Instala um fetch falso e devolve o registro das URLs chamadas. */
function comFetchFalso(respostas) {
  const chamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opcoes = {}) => {
    const texto = String(url);
    chamadas.push({ url: texto, headers: opcoes.headers ?? {}, metodo: opcoes.method ?? "GET" });
    for (const [padrao, resposta] of respostas) {
      if (texto.includes(padrao)) {
        const corpo = typeof resposta === "function" ? resposta(texto) : resposta;
        if (corpo instanceof Error) throw corpo;
        const ehHtml = typeof corpo === "string" && corpo.trimStart().startsWith("<");
        return new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), {
          status: 200,
          headers: { "content-type": ehHtml ? "text/html" : "application/json" }
        });
      }
    }
    return new Response("nao encontrado", { status: 404 });
  };
  return { chamadas, restaurar: () => { globalThis.fetch = original; } };
}

/**
 * Casa a home do SoundCloud pelo host, nao por substring.
 *
 * `"soundcloud.com/"` como substring tambem casa com
 * `api-v2.soundcloud.com/tracks/1`, e o teste entao recebia o HTML no lugar
 * do JSON. Comparar o host evita esse falso casamento.
 */
function ehHome(texto) {
  try { return new URL(texto).host === "soundcloud.com"; } catch { return false; }
}

/** Igual a comFetchFalso, mas a home e reconhecida pelo host. */
function comFetchFalsoHome(respostas) {
  const chamadas = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, opcoes = {}) => {
    const texto = String(url);
    chamadas.push({ url: texto, headers: opcoes.headers ?? {}, metodo: opcoes.method ?? "GET" });
    if (ehHome(texto)) return new Response(HOME_HTML, { status: 200, headers: { "content-type": "text/html" } });
    for (const [padrao, resposta] of respostas) {
      if (texto.includes(padrao)) {
        const corpo = typeof resposta === "function" ? resposta(texto) : resposta;
        if (corpo instanceof Error) throw corpo;
        const ehHtml2 = typeof corpo === "string" && corpo.trimStart().startsWith("<");
        return new Response(typeof corpo === "string" ? corpo : JSON.stringify(corpo), {
          status: 200,
          headers: { "content-type": ehHtml2 ? "text/html" : "application/json" }
        });
      }
    }
    return new Response("nao encontrado", { status: 404 });
  };
  return { chamadas, restaurar: () => { globalThis.fetch = original; } };
}

const HOME_HTML = `
<html><body>
<script src="https://a-v2.sndcdn.com/assets/0-aaaa1111.js"></script>
<script src="https://a-v2.sndcdn.com/assets/49-bbbb2222.js"></script>
</body></html>`;

const SCRIPT_SEM_ID = "var a=1;function x(){return 2}";
const SCRIPT_COM_ID = 'webpackJsonp([49],{"./x":function(){var e={client_id:"V7f0p2q7JD4voO1Esqg6bwwtNYcYAtLC"}}});';

test("isSoundCloudConfigured e verdadeiro: nao depende de chave do usuario", () => {
  assert.equal(isSoundCloudConfigured(), true);
});

test("mapSoundCloudTrack monta o item com o prefixo soundcloud: e playbackType audio", () => {
  const item = mapSoundCloudTrack({
    id: 2398021050,
    title: "Lofi House",
    duration: 216190,
    permalink_url: "https://soundcloud.com/x/lofi-house",
    user: { username: "Olise", avatar_url: "https://i1.sndcdn.com/avatars-x-large.jpg" },
    artwork_url: "https://i1.sndcdn.com/artworks-y-large.jpg",
    genre: "Lo-Fi"
  });
  assert.equal(item.id, "soundcloud:2398021050");
  assert.equal(item.streamUrl, "soundcloud:2398021050");
  // "audio" e obrigatorio: com "youtube" o player montaria um iframe e nao
  // atribuiria audio.src, que foi exatamente o defeito antigo do app.
  assert.equal(item.playbackType, "audio");
  assert.equal(item.durationSeconds, 216);
  assert.equal(item.source, "soundcloud");
  assert.equal(item.sourceLabel, "SoundCloud");
  assert.equal(item.creator, "Olise");
  assert.equal(item.type, "tracks");
  assert.equal(item.tone, "#ff8a5c");
});

test("mapSoundCloudTrack troca -large por -t500x500 na capa", () => {
  const item = mapSoundCloudTrack({
    id: 1, title: "t", user: { username: "u" },
    artwork_url: "https://i1.sndcdn.com/artworks-abc-large.jpg"
  });
  assert.equal(item.artworkUrl, "https://i1.sndcdn.com/artworks-abc-t500x500.jpg");
});

test("mapSoundCloudTrack usa o avatar quando nao ha artwork", () => {
  const item = mapSoundCloudTrack({
    id: 1, title: "t", user: { username: "u", avatar_url: "https://i1.sndcdn.com/avatars-z-large.jpg" }
  });
  assert.equal(item.artworkUrl, "https://i1.sndcdn.com/avatars-z-t500x500.jpg");
});

test("mapSoundCloudTrack devolve null sem id ou sem titulo", () => {
  assert.equal(mapSoundCloudTrack({ title: "sem id" }), null);
  assert.equal(mapSoundCloudTrack({ id: 5 }), null);
  assert.equal(mapSoundCloudTrack(null), null);
});

test("mapSoundCloudTrack aceita duracao ausente sem virar NaN", () => {
  const item = mapSoundCloudTrack({ id: 7, title: "t", user: { username: "u" } });
  assert.equal(item.durationSeconds, 0);
  assert.equal(Number.isNaN(item.durationSeconds), false);
});

test("searchSoundCloud devolve vazio para termo vazio sem chamar fetch", async () => {
  const falso = comFetchFalso([]);
  try {
    esquecerClientId();
    assert.deepEqual(await searchSoundCloud("", 10), { items: [], nextOffset: null });
    assert.deepEqual(await searchSoundCloud("   ", 10), { items: [], nextOffset: null });
    assert.equal(falso.chamadas.length, 0);
  } finally { falso.restaurar(); }
});

test("searchSoundCloud acha o client_id no script do FIM da pagina", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["0-aaaa1111.js", SCRIPT_SEM_ID],
    ["/search/tracks", { collection: [{ id: 1, title: "Faixa", user: { username: "u" } }] }]
  ]);
  try {
    esquecerClientId();
    const saida = await searchSoundCloud("lofi", 10);
    assert.equal(saida.items.length, 1);
    assert.equal(saida.items[0].name, "Faixa");
    // O script com o id e o ULTIMO; se a busca nao inverter, nao acha.
    const ordem = falso.chamadas.map((c) => c.url).join(" | ");
    const indice49 = falso.chamadas.findIndex((c) => c.url.includes("49-bbbb2222.js"));
    const indice0 = falso.chamadas.findIndex((c) => c.url.includes("0-aaaa1111.js"));
    assert.ok(indice49 >= 0, `deveria baixar o script 49; chamadas: ${ordem}`);
    // O script 49 e o ULTIMO do HTML, entao invertendo ele e tentado primeiro
    // e ACHA o id — o script 0 nem chega a ser baixado. Exigir que o 0 seja
    // baixado seria exigir trabalho desnecessario. O que importa e a ORDEM:
    // o 49 tem de vir antes do 0 sempre que o 0 for tentado.
    if (indice0 >= 0) {
      assert.ok(indice49 < indice0, `o script do fim deve vir antes; chamadas: ${ordem}`);
    }
    // A prova de que invertemos: o primeiro script de asset baixado e o 49,
    // e nao o 0, que aparece primeiro no HTML.
    const assets = falso.chamadas.filter((c) => c.url.includes("a-v2.sndcdn.com"));
    assert.ok(assets.length > 0, `deveria baixar algum asset; chamadas: ${ordem}`);
    assert.ok(assets[0].url.includes("49-bbbb2222.js"),
      `o primeiro asset deveria ser o do fim do HTML; chamadas: ${ordem}`);
  } finally { falso.restaurar(); }
});

test("searchSoundCloud manda o client_id na URL da API", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/search/tracks", { collection: [] }]
  ]);
  try {
    esquecerClientId();
    await searchSoundCloud("lofi", 10);
    const chamada = falso.chamadas.find((c) => c.url.includes("/search/tracks"));
    assert.ok(chamada.url.includes("client_id=V7f0p2q7JD4voO1Esqg6bwwtNYcYAtLC"));
    assert.ok(chamada.url.includes("q=lofi"));
  } finally { falso.restaurar(); }
});

test("searchSoundCloud limita o limit entre 1 e 30 na URL", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/search/tracks", { collection: [] }]
  ]);
  try {
    esquecerClientId();
    await searchSoundCloud("lofi", 500);
    const chamada = falso.chamadas.find((c) => c.url.includes("/search/tracks"));
    assert.ok(chamada.url.includes("limit=30"), `esperava limit=30, veio ${chamada.url}`);
  } finally { falso.restaurar(); }
});

test("chamarApi renova o client_id em 401 e repete uma vez", async () => {
  let tentativas = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const texto = String(url);
    if (ehHome(texto)) return new Response(HOME_HTML, { status: 200 });
    if (texto.includes("49-bbbb2222.js")) return new Response(SCRIPT_COM_ID, { status: 200 });
    if (texto.includes("api-v2.soundcloud.com/search/tracks")) {
      tentativas += 1;
      if (tentativas === 1) return new Response("expirado", { status: 401 });
      return new Response(JSON.stringify({ collection: [{ id: 9, title: "Depois do retry", user: { username: "u" } }] }), { status: 200 });
    }
    return new Response("", { status: 404 });
  };
  try {
    esquecerClientId();
    const saida = await searchSoundCloud("lofi", 5);
    assert.equal(tentativas, 2, "deveria ter tentado duas vezes");
    assert.equal(saida.items[0].name, "Depois do retry");
  } finally { globalThis.fetch = original; }
});

test("chamarApi tambem renova em 403", async () => {
  let tentativas = 0;
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const texto = String(url);
    if (ehHome(texto)) return new Response(HOME_HTML, { status: 200 });
    if (texto.includes("49-bbbb2222.js")) return new Response(SCRIPT_COM_ID, { status: 200 });
    if (texto.includes("api-v2.soundcloud.com/search/tracks")) {
      tentativas += 1;
      if (tentativas === 1) return new Response("proibido", { status: 403 });
      return new Response(JSON.stringify({ collection: [] }), { status: 200 });
    }
    return new Response("", { status: 404 });
  };
  try {
    esquecerClientId();
    await searchSoundCloud("lofi", 5);
    assert.equal(tentativas, 2);
  } finally { globalThis.fetch = original; }
});

test("searchSoundCloud devolve vazio quando nao acha client_id nenhum", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_SEM_ID],
    ["0-aaaa1111.js", SCRIPT_SEM_ID]
  ]);
  try {
    esquecerClientId();
    assert.deepEqual(await searchSoundCloud("lofi", 5), { items: [], nextOffset: null });
  } finally { falso.restaurar(); }
});

const TRACK_JSON = {
  duration: 216190,
  title: "Faixa Teste",
  user: { username: "Olise" },
  media: {
    transcodings: [
      { format: { protocol: "progressive", mime_type: "audio/mpeg" }, url: "https://api-v2.soundcloud.com/media/prog" },
      { format: { protocol: "hls", mime_type: 'audio/mp4; codecs="mp4a.40.2"' }, url: "https://api-v2.soundcloud.com/media/hls" }
    ]
  }
};

const M3U8 = [
  "#EXTM3U",
  "#EXT-X-VERSION:7",
  '#EXT-X-MAP:URI="https://playback.soundcloud.cloud/init.mp4?x=1"',
  "#EXTINF:10.0,",
  "https://playback.soundcloud.cloud/seg-0.mp4?x=1",
  "#EXTINF:10.0,",
  "https://playback.soundcloud.cloud/seg-1.mp4?x=1"
].join("\n");

test("resolveSoundCloudSegments prefere HLS mesmo havendo progressive", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_JSON],
    ["/media/hls", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    assert.ok(saida, "deveria resolver");
    assert.equal(saida.init, "https://playback.soundcloud.cloud/init.mp4?x=1");
    assert.equal(saida.segmentos.length, 2);
    assert.equal(saida.mimeType, "audio/mp4");
    assert.equal(saida.duration, 216);
    assert.equal(saida.title, "Faixa Teste");
    // Nao pode ter tocado a URL progressive.
    assert.equal(falso.chamadas.some((c) => c.url.includes("/media/prog")), false);
  } finally { falso.restaurar(); }
});

// O SoundCloud oferece a MESMA faixa em presets diferentes. Escolher "o
// primeiro que aparecer" daria qualidade arbitraria — e era o que o codigo
// fazia antes da auditoria. Este teste existe porque a mutacao que troca a
// ordenacao por `sort(() => 0)` passava sem ser detectada.
const TRACK_COM_PRESETS = {
  duration: 216190,
  title: "Faixa Teste",
  user: { username: "Olise" },
  media: {
    transcodings: [
      // Vem primeiro o PIOR de proposito: se o codigo pegar o primeiro,
      // escolhe 96k e o teste falha.
      { preset: "aac_96k", format: { protocol: "hls", mime_type: 'audio/mp4; codecs="mp4a.40.2"' }, url: "https://api-v2.soundcloud.com/media/hls96" },
      { preset: "aac_256k", format: { protocol: "hls", mime_type: 'audio/mp4; codecs="mp4a.40.2"' }, url: "https://api-v2.soundcloud.com/media/hls256" },
      { preset: "aac_160k", format: { protocol: "hls", mime_type: 'audio/mp4; codecs="mp4a.40.2"' }, url: "https://api-v2.soundcloud.com/media/hls160" }
    ]
  }
};

test("escolhe a MAIOR qualidade entre os presets, nao o primeiro", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_COM_PRESETS],
    ["/media/hls256", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    assert.ok(saida, "deveria resolver");
    // Tem de ter ido no de 256k, nao no primeiro (96k) nem no de 160k.
    const usou256 = falso.chamadas.some((c) => c.url.includes("/media/hls256"));
    assert.equal(usou256, true, "deveria escolher o preset de 256k");
    assert.equal(falso.chamadas.some((c) => c.url.includes("/media/hls96")), false, "nao pode escolher o de 96k");
    assert.equal(saida.preset, "aac_256k");
  } finally { falso.restaurar(); }
});

test("o bitrate vem do preset, nao de um valor afirmado", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_COM_PRESETS],
    ["/media/hls256", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    // 256 kbps = 256000 bps. O codigo antigo devolvia 160000 fixo.
    assert.equal(saida.bitrate, 256000, "o bitrate deveria vir do preset aac_256k");
  } finally { falso.restaurar(); }
});

test("sem numero no preset, o bitrate e 0 (nao um chute)", async () => {
  const semNumero = {
    ...TRACK_COM_PRESETS,
    media: { transcodings: [{ preset: "opus", format: { protocol: "hls", mime_type: "audio/mp4" }, url: "https://api-v2.soundcloud.com/media/hlsX" }] }
  };
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", semNumero],
    ["/media/hlsX", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    // Zero e honesto: significa "nao sei", em vez de inventar 160000.
    assert.equal(saida.bitrate, 0, "sem numero no preset, o bitrate tem de ser 0");
  } finally { falso.restaurar(); }
});

test("a duracao vem do metadado e isso esta declarado na saida", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_JSON],
    ["/media/hls", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    // A duracao NAO vem do audio decodificado. Quem consome precisa saber
    // disso para nao tratar o numero como medicao.
    assert.match(String(saida.durationFonte), /metadado/i,
      "a saida tem de declarar que a duracao e do metadado");
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments separa o init.mp4 dos segmentos", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_JSON],
    ["/media/hls", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    assert.equal(saida.segmentos.includes(saida.init), false, "init nao pode estar nos segmentos");
    assert.equal(saida.segmentos.some((s) => s.startsWith("#")), false, "nao pode incluir linhas de tag");
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments descarta TODAS as tags do m3u8", async () => {
  // Se as tags vazarem para a lista de segmentos, o servidor tentaria baixar
  // "#EXTINF:10.0," como se fosse audio e engoliria o erro em silencio — a
  // faixa tocaria com buracos e sem nenhum aviso. Este teste existe porque o
  // mutation testing mostrou que a suite passava mesmo com esse defeito.
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_JSON],
    ["/media/hls", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    const invalidos = saida.segmentos.filter((s) => !String(s).startsWith("https://"));
    assert.deepEqual(invalidos, [], `segmentos invalidos: ${invalidos.join(", ")}`);
    // Tem de ser exatamente o numero de linhas de segmento do m3u8.
    assert.equal(saida.segmentos.length, 2);
    for (const s of saida.segmentos) {
      assert.match(s, /^https:\/\/playback\.soundcloud\.cloud\/seg-\d+\.mp4\?x=1$/);
    }
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments nao confunde a linha do init com um segmento", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_JSON],
    ["/media/hls", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("2398021050");
    assert.equal(saida.init, "https://playback.soundcloud.cloud/init.mp4?x=1");
    assert.equal(saida.segmentos.filter((s) => String(s).includes("init.mp4")).length, 0,
      "o init.mp4 nao pode aparecer na lista de segmentos");
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments aceita id com prefixo e limpa o que nao e digito", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/2398021050", TRACK_JSON],
    ["/media/hls", { url: "https://playback.soundcloud.cloud/master.m3u8" }],
    ["master.m3u8", M3U8]
  ]);
  try {
    esquecerClientId();
    const saida = await resolveSoundCloudSegments("soundcloud:2398021050");
    assert.ok(saida);
    assert.ok(falso.chamadas.some((c) => c.url.includes("/tracks/2398021050")));
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments devolve null sem faixa valida", async () => {
  const falso = comFetchFalsoHome([["49-bbbb2222.js", SCRIPT_COM_ID]]);
  try {
    esquecerClientId();
    assert.equal(await resolveSoundCloudSegments(""), null);
    assert.equal(await resolveSoundCloudSegments("abc"), null);
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments devolve null quando nao ha transcodings", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/1", { duration: 1000, title: "x", media: { transcodings: [] } }]
  ]);
  try {
    esquecerClientId();
    assert.equal(await resolveSoundCloudSegments("1"), null);
  } finally { falso.restaurar(); }
});

test("resolveSoundCloudSegments devolve null quando o m3u8 nao tem segmento", async () => {
  const falso = comFetchFalsoHome([
    ["49-bbbb2222.js", SCRIPT_COM_ID],
    ["/tracks/1", { duration: 1000, title: "x", media: { transcodings: [{ format: { protocol: "hls" }, url: "https://api-v2.soundcloud.com/media/h" }] } }],
    ["/media/h", { url: "https://playback.soundcloud.cloud/vazio.m3u8" }],
    ["vazio.m3u8", "#EXTM3U\n#EXT-X-VERSION:7"]
  ]);
  try {
    esquecerClientId();
    assert.equal(await resolveSoundCloudSegments("1"), null);
  } finally { falso.restaurar(); }
});



