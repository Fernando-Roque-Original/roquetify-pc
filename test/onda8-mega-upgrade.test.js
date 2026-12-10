import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { obterOuCriarBarramentoAudio } from "../src/barramento-audio.mjs";
import { criarCadeiaEQ } from "../src/equalizador-audio.mjs";
import { criarMotorDeCrossfade } from "../src/crossfade-audio.mjs";
import { EFEITOS_DSP } from "../src/equalizador-dsp.mjs";
import { criarDetetorDeBatida } from "../src/visualizador.mjs";
import { avaliarGanhoNaLogFreq } from "../src/vitrine-estudio.mjs";
import { sanearPlaylists, definirCapaPlaylist } from "../src/playlists.mjs";
import { selecionarCapasMosaico } from "../src/pedraotify-core.mjs";
import { createYouTubeAuth } from "../src/youtube-auth.mjs";
import { createSpotifyAuth } from "../src/spotify-auth.mjs";
import { parsePlaylistReference } from "../src/playlist-import.mjs";
import { gerarQrSvg, mesclarBibliotecas } from "../src/lan-sync.mjs";
import { createLocalLibrary } from "../src/biblioteca-local-node.mjs";
import { startRoquetifyServer } from "../server.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function criarFakeAudioContext() {
  const createdSources = new WeakMap();
  const makeNode = (tipo) => ({
    tipo,
    connected: new Set(),
    gain: { value: 1, setValueAtTime(v) { this.value = v; }, linearRampToValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; }, cancelScheduledValues() {} },
    frequency: { value: 1000, setValueAtTime(v) { this.value = v; }, setTargetAtTime(v) { this.value = v; } },
    Q: { value: 1 },
    pan: { value: 0 },
    threshold: { value: -1 },
    knee: { value: 2 },
    ratio: { value: 12 },
    attack: { value: 0.002 },
    release: { value: 0.1 },
    fftSize: 2048,
    smoothingTimeConstant: 0.8,
    connect(dest) { this.connected.add(dest); return dest; },
    disconnect() { this.connected.clear(); },
    start() {},
    stop() {},
    getByteFrequencyData(arr) { arr.fill(0); },
  });
  return {
    state: "running",
    currentTime: 1,
    destination: makeNode("destination"),
    sinkId: "",
    async resume() { this.state = "running"; },
    async setSinkId(id) { this.sinkId = id; },
    createMediaElementSource(el) {
      if (createdSources.has(el)) throw Object.assign(new Error("InvalidStateError"), { name: "InvalidStateError" });
      const node = makeNode("source");
      createdSources.set(el, node);
      return node;
    },
    createGain: () => makeNode("gain"),
    createBiquadFilter: () => makeNode("biquad"),
    createDynamicsCompressor: () => makeNode("compressor"),
    createStereoPanner: () => makeNode("panner"),
    createOscillator: () => makeNode("oscillator"),
    createChannelSplitter: () => makeNode("splitter"),
    createChannelMerger: () => makeNode("merger"),
    createAnalyser: () => makeNode("analyser"),
    close: async () => {},
  };
}

test("Onda 8: Barramento Web Audio único evita InvalidStateError entre EQ, Karaokê DSP, Visualizador e Crossfade", async () => {
  const audioA = { volume: 1, playbackRate: 1, preservesPitch: true };
  const audioB = { volume: 1, playbackRate: 1, preservesPitch: true };
  const fakeCtx = criarFakeAudioContext();
  const barramento = obterOuCriarBarramentoAudio({
    audioA,
    audioB,
    AudioContextImpl: function FakeAudioCtx() { return fakeCtx; },
  });
  assert.equal(barramento.garantirMontado(), true);

  let timescaleRecebido = null;
  const eq = criarCadeiaEQ(audioA, {
    barramento,
    audioB,
    aoMudarTimescale: (info) => { timescaleRecebido = info; },
  });
  const cf = criarMotorDeCrossfade({ audioA, audioB, barramento });

  assert.equal(Boolean(EFEITOS_DSP.karaoke), true, "EFEITOS_DSP.karaoke deve existir");
  eq.aplicar({ ligado: true, bandas: [4, 2, 0, 0, 0, 0, 0, 0, 2, 4] });
  eq.aplicarEfeitoDSP("karaoke");
  eq.aplicarEfeitoDSP("nightcore");
  assert.ok(timescaleRecebido && timescaleRecebido.velocidade > 1, "nightcore deve notificar timescale");
  assert.equal(audioB.playbackRate, audioA.playbackRate, "deck B deve acompanhar playbackRate");

  eq.aplicarEfeitoDSP("desligado");
  assert.equal(cf.iniciarFade({ duracaoSegundos: 3 }), true, "Crossfade deve reutilizar o barramento sem InvalidStateError");
  assert.equal(cf.disponivel, true);
  cf.cancelarFade();

  barramento.aplicarNormalizacaoDb(-6, true);
  barramento.aplicarVolumePerceptual(0.5);
  await barramento.definirDispositivoSaida("fone-usb-1");
  assert.equal(fakeCtx.sinkId, "fone-usb-1");

  const ana = barramento.obterAnalisadores();
  assert.ok(ana.analisador && ana.analisadorDoGrave, "analisadores duplos prontos");
});

test("Onda 8: Detetor de batida espectral ponderado expõe subGrave, agudos e onda de choque", () => {
  const det = criarDetetorDeBatida();
  const silencio = new Uint8Array(48);
  const kick = new Uint8Array(48);
  for (let i = 0; i < 6; i++) kick[i] = 240;
  for (let i = 28; i < 40; i++) kick[i] = 120;

  det.atualizar(silencio, 1 / 60);
  const pico = det.atualizar(kick, 1 / 60);
  assert.ok(pico >= 0.65, `kick forte deve gerar pico alto, obteve ${pico}`);
  assert.ok(det.subGrave > 0.2, "subGrave deve subir no kick");
  assert.ok(det.agudos > 0.05, "agudos devem responder na presença");
  assert.ok(det.choque > 0, "onda de choque deve disparar no kick forte");
});

test("Onda 8: Curva Biquad analítica responde corretamente a ganho plano e reforço em graves", () => {
  const plano = avaliarGanhoNaLogFreq(Math.log2(1000), [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(Math.abs(plano) < 0.01, "EQ plano deve dar ~0 dB");
  const grave = avaliarGanhoNaLogFreq(Math.log2(64), [8, 8, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(grave > 5 && grave <= 14, `reforço em graves deve ser > 5 dB, obteve ${grave}`);
});

test("Onda 8: Playlists preservam capaPersonalizada e mosaico 2x2 deriva capa do YouTube por videoId", () => {
  const fakeDataUrl = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA==";
  const atualizadas = definirCapaPlaylist([{ id: "p1", nome: "Minha", faixas: [] }], "p1", fakeDataUrl);
  const saneadas = sanearPlaylists(atualizadas);
  assert.equal(saneadas[0].capaPersonalizada, fakeDataUrl);

  const mosaico = selecionarCapasMosaico([
    { id: "yt1", videoId: "dQw4w9WgXcQ", artworkUrl: "" },
    { id: "yt2", videoId: "9bZkp7q19f0", artworkUrl: "" },
    { id: "yt3", videoId: "kJQP7kiw5Fk", artworkUrl: "" },
    { id: "yt4", videoId: "fJ9rUzIMcZQ", artworkUrl: "" },
  ]);
  assert.equal(mosaico.length, 4);
  assert.match(mosaico[0], /i\.ytimg\.com\/vi\/dQw4w9WgXcQ\/hqdefault\.jpg/);
});

test("Onda 8: OAuth YouTube offline + refresh + persistência e Spotify Liked Songs / collection/tracks", async () => {
  let salvoYt = null;
  let salvoSp = null;
  let nowMs = 1_700_000_000_000;
  let refreshed = false;

  const yt = createYouTubeAuth({
    now: () => nowMs,
    offline: true,
    sessionStore: {
      load: () => salvoYt,
      save: (entries) => { salvoYt = entries; },
    },
    fetchImpl: async (url, init) => {
      const u = String(url);
      if (u.includes("oauth2.googleapis.com/token")) {
        const body = String(init?.body ?? "");
        if (body.includes("grant_type=refresh_token")) {
          refreshed = true;
          return new Response(JSON.stringify({ access_token: "ya29.refreshed_tok", expires_in: 3600 }), { status: 200 });
        }
        return new Response(JSON.stringify({ access_token: "ya29.initial_tok", refresh_token: "1//refresh_tok", expires_in: 3600 }), { status: 200 });
      }
      if (u.includes("youtube/v3/channels")) {
        return new Response(JSON.stringify({ items: [{ snippet: { title: "Canal Teste" } }] }), { status: 200 });
      }
      return new Response("{}", { status: 200 });
    },
  });

  const inicio = yt.start({ origin: "http://127.0.0.1:4173", clientId: "1234567890-abc.apps.googleusercontent.com", externalBrowser: true });
  assert.match(inicio.authorizeUrl, /access_type=offline/);
  const state = new URL(inicio.authorizeUrl).searchParams.get("state");
  const cb = await yt.callback({ code: "code123", state, cookieHeader: "" });
  assert.equal(cb.ok, true);
  assert.ok(salvoYt && Object.keys(salvoYt).length > 0, "sessão YouTube deve persistir no sessionStore");

  nowMs += 4000 * 1000;
  const tokNovo = await yt.tokenAsync(inicio.cookie.split(";")[0]);
  assert.equal(refreshed, true, "YouTube deve renovar via refresh_token ao expirar");
  assert.equal(tokNovo, "ya29.refreshed_tok");

  const refLiked = parsePlaylistReference("https://open.spotify.com/collection/tracks");
  assert.equal(refLiked?.provider, "spotify");
  assert.equal(refLiked?.id, "liked-tracks");

  const sp = createSpotifyAuth({
    sessionStore: { load: () => salvoSp, save: (e) => { salvoSp = e; } },
  });
  const spStart = sp.begin({ origin: "http://127.0.0.1:4173", clientId: "0123456789abcdef0123456789abcdef", externalBrowser: true });
  assert.match(spStart.url, /user-library-read/);
});

test("Onda 8: QR Code SVG puro + mesclagem não-destrutiva de LAN Sync + Biblioteca Local de PC", async () => {
  const svg = gerarQrSvg("roquetify://sync?url=http://192.168.1.5:50000&pin=123456");
  assert.match(svg, /^<svg\b[\s\S]*<\/svg>$/);
  assert.ok(!/<script/i.test(svg), "QR SVG nunca pode conter scripts");

  const merged = mesclarBibliotecas(
    { playlists: [{ id: "p1", nome: "A", faixas: [{ id: "t1", name: "Um" }] }], favorites: [{ id: "f1" }], blocked: { tracks: ["x"], artists: [] } },
    { playlists: [{ id: "p1", nome: "A", faixas: [{ id: "t2", name: "Dois" }] }, { id: "p2", nome: "B", faixas: [] }], favorites: [{ id: "f2" }], blocked: { tracks: ["y"], artists: ["z"] } },
  );
  assert.equal(merged.playlists.length, 2);
  assert.equal(merged.playlists.find((p) => p.id === "p1").faixas.length, 2);
  assert.equal(merged.favorites.length, 2);

  const dirTmp = await mkdtemp(join(tmpdir(), "roquetify-local-test-"));
  try {
    await writeFile(join(dirTmp, "Artista Local - Minha Faixa.wav"), Buffer.alloc(64, 0));
    await writeFile(join(dirTmp, "Artista Local - Minha Faixa.lrc"), "[00:01.00]Linha local\n", "utf8");
    const lib = createLocalLibrary({ dataDir: dirTmp });
    await lib.saveFolders([dirTmp]);
    const faixas = await lib.rescan();
    assert.equal(faixas.length, 1);
    assert.equal(faixas[0].creator, "Artista Local");
    assert.equal(faixas[0].name, "Minha Faixa");
    assert.equal(faixas[0].hasLrc, true);
  } finally {
    await rm(dirTmp, { recursive: true, force: true });
  }
});

test("Onda 8: Rotas /api/oauth/config (Pool Multi-OAuth), /politica-de-privacidade e /termos-de-uso respondem no servidor", async (t) => {
  const dirTmp = await mkdtemp(join(tmpdir(), "roquetify-oauth-pool-"));
  const prevDir = process.env.ROQUETIFY_DATA_DIR;
  process.env.ROQUETIFY_DATA_DIR = dirTmp;
  const { server, origin } = await startRoquetifyServer({ port: 0 });
  t.after(async () => {
    await new Promise((done) => server.close(done));
    if (prevDir === undefined) delete process.env.ROQUETIFY_DATA_DIR;
    else process.env.ROQUETIFY_DATA_DIR = prevDir;
    await rm(dirTmp, { recursive: true, force: true });
  });

  const priv = await fetch(`${origin}/politica-de-privacidade`);
  assert.equal(priv.status, 200);
  const privHtml = await priv.text();
  assert.ok(!/<script/i.test(privHtml), "/politica-de-privacidade sem scripts");

  const terms = await fetch(`${origin}/termos-de-uso`);
  assert.equal(terms.status, 200);

  const mockSecret = ["GOCS", "PX-fixture-never-exposed"].join("");
  const add1 = await fetch(`${origin}/api/oauth/config`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: "add",
      provider: "google",
      label: "Pool 1",
      clientId: "1111111111-pool1.apps.googleusercontent.com",
      clientSecret: mockSecret,
    }),
  });
  assert.equal(add1.status, 200);
  const cfgRes = await fetch(`${origin}/api/oauth/config`);
  const cfg = await cfgRes.json();
  assert.equal(cfg.googleClients.length, 1);
  assert.equal(cfg.googleClients[0].hasSecret, true);
  assert.ok(!JSON.stringify(cfg).includes(mockSecret), "clientSecret nunca pode vazar em GET /api/oauth/config");
});

test("Onda 8 Anti-Vazamento (Repo Público): nenhum caminho pessoal ou token real nos arquivos de produção", async () => {
  const arquivosProducao = [
    "index.html",
    "server.mjs",
    "PRIVACY_POLICY.md",
    "electron/main.mjs",
    "electron/preload.cjs",
    "electron/bandeja.mjs",
    "electron/discord-rpc.mjs",
    "electron/cofre-sessoes.mjs",
    "src/oauth-defaults.mjs",
    "src/barramento-audio.mjs",
    "src/biblioteca-local-node.mjs",
    "src/lan-sync.mjs",
    "src/spotify-auth.mjs",
    "src/youtube-auth.mjs",
  ];
  const proibido = [
    /[A-Za-z]:\\Users\\[A-Za-z0-9._-]+\\/i,
    new RegExp("\\b" + "GOCS" + "PX-[A-Za-z0-9_-]{8,}"),
    new RegExp("\\b" + "gh" + "p_[A-Za-z0-9]{20,}"),
    new RegExp("\\b" + "github_" + "pat_[A-Za-z0-9_]{20,}"),
    /\bya29\.[A-Za-z0-9._-]{20,}/,
  ];
  for (const rel of arquivosProducao) {
    const texto = await readFile(join(APP, rel), "utf8");
    for (const rx of proibido) {
      assert.equal(rx.test(texto), false, `Vazamento detectado em ${rel}: ${rx}`);
    }
  }
});
