import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseVideoDurationSeconds,
  extrairVideosDoPayloadYouTube,
  ranquearVideosExpandidos,
  consultaSugereBuscaExpandida,
  interpretarLinkDiretoNaBusca
} from "../src/youtube-video-search.mjs";
import { mergeSearchResults, searchCatalog } from "../src/search.js";
import { catalog } from "../src/data.js";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ROOT_TUDO = resolve(APP, "..");

test("parseVideoDurationSeconds converte MM:SS, H:MM:SS e labels acessíveis", () => {
  assert.equal(parseVideoDurationSeconds("3:45"), 225);
  assert.equal(parseVideoDurationSeconds("1:05:30"), 3930);
  assert.equal(parseVideoDurationSeconds("3:00:04"), 10804);
  assert.equal(parseVideoDurationSeconds("2 horas, 15 minutos, 10 segundos"), 8110);
  assert.equal(parseVideoDurationSeconds("AO VIVO"), 0);
  assert.equal(parseVideoDurationSeconds(""), 0);
});

test("extrairVideosDoPayloadYouTube captura capa HD, isLive, views e duração", () => {
  const payload = {
    contents: {
      sectionListRenderer: {
        contents: [
          {
            videoRenderer: {
              videoId: "jfKfPfyJRdk",
              title: { runs: [{ text: "lofi hip hop radio - beats to relax/study to" }] },
              ownerText: { runs: [{ text: "Lofi Girl" }] },
              badges: [{ metadataBadgeRenderer: { style: "BADGE_STYLE_TYPE_LIVE_NOW", label: "AO VIVO" } }],
              shortViewCountText: { simpleText: "24 mil assistindo" },
              thumbnail: {
                thumbnails: [
                  { url: "https://i.ytimg.com/vi/jfKfPfyJRdk/default.jpg", width: 120, height: 90 },
                  { url: "https://i.ytimg.com/vi/jfKfPfyJRdk/hq720.jpg", width: 720, height: 404 }
                ]
              }
            }
          },
          {
            videoRenderer: {
              videoId: "abc123DEF45",
              title: { simpleText: "1 hora de lofi brasileiro para estudar" },
              ownerText: { runs: [{ text: "LO-FI BRASIL" }] },
              lengthText: { simpleText: "1:05:30" },
              shortViewCountText: { simpleText: "1,2 mi de visualizações" },
              thumbnail: { thumbnails: [] }
            }
          }
        ]
      }
    }
  };

  const videos = extrairVideosDoPayloadYouTube(payload, 10);
  assert.equal(videos.length, 2);
  assert.equal(videos[0].videoId, "jfKfPfyJRdk");
  assert.equal(videos[0].isLive, true);
  assert.equal(videos[0].duration, 0);
  assert.equal(videos[0].artworkUrl, "https://i.ytimg.com/vi/jfKfPfyJRdk/hq720.jpg");
  assert.equal(videos[0].viewCountText, "24 mil assistindo");

  assert.equal(videos[1].videoId, "abc123DEF45");
  assert.equal(videos[1].isLive, false);
  assert.equal(videos[1].duration, 3930);
  assert.equal(videos[1].artworkUrl, "https://i.ytimg.com/vi/abc123DEF45/hqdefault.jpg");
  assert.equal(videos[1].channel, "LO-FI BRASIL");
});

test("ranquearVideosExpandidos preserva mixes longos relevantes sem penalidade de cover e deduplica videoId", () => {
  const lista = [
    { id: "ytvideo:v1", videoId: "v1", name: "Estude comigo 3 horas de música lofi Brasil", creator: "LO-FI BRASIL", durationSeconds: 10804, artworkUrl: "https://i.ytimg.com/vi/v1/hqdefault.jpg" },
    { id: "ytvideo:v1", videoId: "v1", name: "Duplicata", creator: "Outro", durationSeconds: 10804 },
    { id: "ytvideo:v2", videoId: "v2", name: "Vídeo aleatório curto", creator: "Canal X", durationSeconds: 95 },
    { id: "ytvideo:v3", videoId: "v3", name: "Lofi 3 horas estudo Brasil mix", creator: "Study Beats", durationSeconds: 10900, artworkUrl: "https://i.ytimg.com/vi/v3/hqdefault.jpg" }
  ];
  const ordenados = ranquearVideosExpandidos("lofi 3 horas estudo brasil", lista);
  assert.equal(ordenados.length, 3);
  assert.ok(["v1", "v3"].includes(ordenados[0].videoId));
  assert.ok(["v1", "v3"].includes(ordenados[1].videoId));
  assert.equal(ordenados[2].videoId, "v2");
});

test("consultaSugereBuscaExpandida detecta intenções de mix/horas/estudo e ignora faixa comum", () => {
  assert.equal(consultaSugereBuscaExpandida("lofi 3 horas estudo brasil"), true);
  assert.equal(consultaSugereBuscaExpandida("pink floyd full album"), true);
  assert.equal(consultaSugereBuscaExpandida("dj set techno 2h"), true);
  assert.equal(consultaSugereBuscaExpandida("som de chuva para dormir"), true);
  assert.equal(consultaSugereBuscaExpandida("The Weeknd Blinding Lights"), false);
  assert.equal(consultaSugereBuscaExpandida("bk"), false);
});

test("interpretarLinkDiretoNaBusca reconhece links do YouTube e Spotify com segurança", () => {
  const yt1 = interpretarLinkDiretoNaBusca("https://youtu.be/jfKfPfyJRdk");
  assert.equal(yt1?.kind, "youtube-video");
  assert.equal(yt1?.videoId, "jfKfPfyJRdk");

  const yt2 = interpretarLinkDiretoNaBusca("https://music.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123456789");
  assert.equal(yt2?.kind, "youtube-video");
  assert.equal(yt2?.videoId, "dQw4w9WgXcQ");

  const ytPl = interpretarLinkDiretoNaBusca("https://www.youtube.com/playlist?list=PLabcdef123456");
  assert.equal(ytPl?.kind, "youtube-playlist");
  assert.equal(ytPl?.playlistId, "PLabcdef123456");

  const spTrk = interpretarLinkDiretoNaBusca("https://open.spotify.com/intl-pt/track/0Lr4kGOYn9l83EjuK6cZFQ?si=1");
  assert.equal(spTrk?.kind, "spotify-track");
  assert.equal(spTrk?.id, "0Lr4kGOYn9l83EjuK6cZFQ");

  const spPl = interpretarLinkDiretoNaBusca("spotify:playlist:37i9dQZF1DXcBWIGoYBM5M");
  assert.equal(spPl?.kind, "spotify-playlist");

  assert.equal(interpretarLinkDiretoNaBusca("lofi 3 horas estudo"), null);
  assert.equal(interpretarLinkDiretoNaBusca("https://evil.example/track/123456789012345678"), null);
});

test("mergeSearchResults exibe até 8 vídeos na seção videos e mescla userItems na página 0 sem poluir sem userItems", () => {
  const local = searchCatalog(catalog, "lofi", { category: "all", offset: 0, limit: 8 });
  const videos = Array.from({ length: 10 }, (_, idx) => ({
    id: `ytvideo:vid0000000${idx}`,
    videoId: `vid0000000${idx}`,
    type: "videos",
    name: `Lofi Estudo Vol ${idx + 1}`,
    creator: "Lofi BR",
    durationSeconds: 3600 + idx * 60
  }));
  const remote = {
    items: [
      { id: "deezer:1", type: "tracks", name: "Lofi Track", creator: "Artist" },
      ...videos
    ],
    nextOffset: null
  };
  const userItems = [
    { id: "user-playlist:pl-1", localPlaylistId: "pl-1", type: "playlists", name: "Meu Lofi de Estudo", creator: "Sua playlist" }
  ];

  const merged = mergeSearchResults(local, remote, { category: "all", offset: 0, limit: 8, userItems });
  assert.equal(merged.sections.videos.items.length, 8);
  assert.equal(merged.sections.videos.total, 10);
  assert.ok(merged.sections.playlists.items.some((p) => p.id === "user-playlist:pl-1"));
  assert.equal(merged.topResult.type !== "videos", true);
});

test("contrato Onda 14: server.mjs, app.js e ServidorLocal.java (Normal + Lite) suportam category=videos e Busca Expandida", async () => {
  const server = await readFile(join(APP, "server.mjs"), "utf8");
  const app = await readFile(join(APP, "src", "app.js"), "utf8");
  const html = await readFile(join(APP, "index.html"), "utf8");
  const javaNormal = await readFile(
    join(ROOT_TUDO, "roquefity-normal-celular", "app-android", "java", "com", "roquetify", "desktop", "ServidorLocal.java"),
    "utf8"
  );
  const javaLite = await readFile(
    join(ROOT_TUDO, "roquetify-lite-celular", "app-android", "java", "com", "roquetify", "desktop", "ServidorLocal.java"),
    "utf8"
  );

  assert.match(server, /REMOTE_CATEGORIES\s*=\s*new Set\([^)]*"videos"/);
  assert.match(server, /id:\s*`ytvideo:\$\{video\.videoId\}`/);
  assert.match(server, /if\s*\(category\s*===\s*"videos"\)/);

  assert.match(app, /remoteCategories\s*=\s*new Set\([^)]*"videos"/);
  assert.match(app, /buscarItensDaBibliotecaDoUsuario/);
  assert.match(app, /renderizarSugestaoBuscaExpandida/);
  assert.match(app, /renderizarAtalhoDeLinkDireto/);
  assert.match(html, /id="search-clear"/);

  for (const [rotulo, java] of [["Normal", javaNormal], ["Lite", javaLite]]) {
    assert.match(java, /buscarYoutubeVideos/, `ServidorLocal.java (${rotulo}) deve conter buscarYoutubeVideos`);
    assert.match(java, /extrairVideosYoutube/, `ServidorLocal.java (${rotulo}) deve conter extrairVideosYoutube`);
    assert.match(java, /"1"\.equals\(param\(query, "expandida"\)\)/, `ServidorLocal.java (${rotulo}) deve respeitar expandida=1`);
  }
});
