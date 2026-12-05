import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

import {
  ehUrlDeCapaValida,
  gerarCapaVinilSvg,
  resolverCapaSincrona,
  enriquecerCapaAssincrona,
  vincularImagemDeCapa,
  limparCacheDeCapas,
} from "../src/capa-resolver.mjs";
import {
  PALETAS_PEDRAO,
  hexParaRgb,
  rgbParaHex,
  razaoDeContraste,
  ajustarTextoDeAcento,
  corSobreAcento,
  gerarGradienteVinil,
  iniciaisDaFaixa,
  gerarWaveformDaFaixa,
  parseLrcAvancado,
  indiceDaLinhaAtiva,
  selecionarCapasMosaico,
  gerarEstantesDeGosto,
  criarTemporizadorDeSono,
} from "../src/pedraotify-core.mjs";
import {
  NOMES_PRESETS_ESTUDIO,
  PRESETS_ESTUDIO_COMPLETOS,
  ganhosDoPreset,
} from "../src/equalizador.mjs";
import { criarCadeiaEQ } from "../src/equalizador-audio.mjs";

const RAIZ = new URL("../", import.meta.url);

// ============================================================================
// 1. capa-resolver.mjs — herança canônica, /api/artwork, race guard e vinil SVG
// ============================================================================

test("ehUrlDeCapaValida rejeita vazios e o ícone genérico roquetify.svg", () => {
  assert.equal(ehUrlDeCapaValida(""), false);
  assert.equal(ehUrlDeCapaValida("   "), false);
  assert.equal(ehUrlDeCapaValida("./icons/roquetify.svg"), false);
  assert.equal(ehUrlDeCapaValida("https://roquetify.test/icons/roquetify.svg?v=1"), false);
  assert.equal(ehUrlDeCapaValida("https://e-cdns-images.dzcdn.net/images/cover/abc/1000x1000.jpg"), true);
  assert.equal(ehUrlDeCapaValida("data:image/svg+xml;charset=utf-8,%3Csvg%3E%3C/svg%3E"), true);
  assert.equal(ehUrlDeCapaValida("blob:https://roquetify.test/123"), true);
});

test("gerarCapaVinilSvg produz SVG determinístico com monograma válido", () => {
  const svgA = gerarCapaVinilSvg({ name: "Amanhecer", creator: "BK, Nansy Silvvz & Gigantes" });
  const svgB = gerarCapaVinilSvg({ name: "Amanhecer", creator: "BK, Nansy Silvvz & Gigantes" });
  assert.equal(svgA, svgB);
  assert.ok(svgA.startsWith("data:image/svg+xml;charset=utf-8,"));
  const decoded = decodeURIComponent(svgA.slice("data:image/svg+xml;charset=utf-8,".length));
  assert.match(decoded, /<svg[^>]+viewBox="0 0 300 300"/);
  assert.match(decoded, />AM</);
});

test("resolverCapaSincrona herda capa real entre faixas duplicadas e usa YouTube hqdefault como fallback", () => {
  const capaReal = "https://e-cdns-images.dzcdn.net/images/cover/amanhecer/1000x1000.jpg";
  const catalogo = [
    { id: "dz:1", name: "Amanhecer (Official Audio)", creator: "BK", artworkUrl: capaReal },
  ];
  const faixaSemCapa = { id: "yt:9", name: "Amanhecer", creator: "BK, Nansy Silvvz & Gigantes" };
  assert.equal(resolverCapaSincrona(faixaSemCapa, [catalogo]), capaReal);

  const ytOnly = { id: "ytmusic:dQw4w9WgXcQ", name: "Nova Faixa", creator: "Artista X" };
  assert.equal(
    resolverCapaSincrona(ytOnly, []),
    "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg",
  );
});

test("enriquecerCapaAssincrona deduplica chamadas concorrentes e cacheia hits e misses", async () => {
  limparCacheDeCapas();
  let chamadas = 0;
  const fetchMock = async () => {
    chamadas += 1;
    return {
      ok: true,
      async json() {
        return {
          ok: true,
          artworkUrl: "https://e-cdns-images.dzcdn.net/images/cover/xyz/1000x1000.jpg",
          artistImageUrl: "https://e-cdns-images.dzcdn.net/images/artist/xyz/1000x1000.jpg",
        };
      },
    };
  };

  const faixaA = { name: "Não Sou o Único", creator: "Resistência" };
  const faixaB = { name: "Não Sou o Único", creator: "Resistência" };
  const [r1, r2] = await Promise.all([
    enriquecerCapaAssincrona(faixaA, { fetchImpl: fetchMock }),
    enriquecerCapaAssincrona(faixaB, { fetchImpl: fetchMock }),
  ]);
  assert.equal(chamadas, 1, "chamadas concorrentes devem ser coalescidas");
  assert.equal(r1?.artworkUrl, "https://e-cdns-images.dzcdn.net/images/cover/xyz/1000x1000.jpg");
  assert.equal(r2?.artworkUrl, r1.artworkUrl);

  const r3 = await enriquecerCapaAssincrona({ name: "Não Sou o Único", creator: "Resistência" }, { fetchImpl: fetchMock });
  assert.equal(chamadas, 1, "cache LRU deve evitar segunda requisição");
  assert.equal(r3?.artworkUrl, r1.artworkUrl);

  // Miss negativo também é cacheado
  let chamadasMiss = 0;
  const fetchMiss = async () => {
    chamadasMiss += 1;
    return { ok: true, async json() { return { ok: false, artworkUrl: "" }; } };
  };
  assert.equal(await enriquecerCapaAssincrona({ name: "Inexistente XYZ", creator: "Ninguem" }, { fetchImpl: fetchMiss }), null);
  assert.equal(await enriquecerCapaAssincrona({ name: "Inexistente XYZ", creator: "Ninguem" }, { fetchImpl: fetchMiss }), null);
  assert.equal(chamadasMiss, 1);
  limparCacheDeCapas();
});

test("vincularImagemDeCapa recupera CoverArtArchive 404 via /api/artwork e cai no vinil SVG sem imagem quebrada", async () => {
  limparCacheDeCapas();
  const img = { src: "", dataset: {}, onload: null, onerror: null };
  const capaRecuperada = "https://e-cdns-images.dzcdn.net/images/cover/recuperada/1000x1000.jpg";

  vincularImagemDeCapa(
    img,
    { name: "O Seu Amor Sou Eu", creator: "Marcelo Jeneci", artworkUrl: "https://coverartarchive.org/release/dead/front-500" },
    {
      fetchImpl: async () => ({ ok: true, async json() { return { ok: true, artworkUrl: capaRecuperada }; } }),
    },
  );
  assert.equal(img.src, "https://coverartarchive.org/release/dead/front-500");
  // Simula 404 da CoverArtArchive
  img.onerror();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(img.src, capaRecuperada);

  // Se até a capa recuperada falhar, cai no vinil SVG inline
  img.onerror();
  assert.ok(img.src.startsWith("data:image/svg+xml;charset=utf-8,"));

  // Guarda contra corrida (`dataset.capaGen`): resposta antiga não sobrescreve imagem nova
  let resolverAntigo;
  const imgCorrida = { src: "", dataset: {}, onload: null, onerror: null };
  vincularImagemDeCapa(
    imgCorrida,
    { name: "Faixa Antiga", creator: "Artista 1" },
    {
      fetchImpl: () => new Promise((r) => { resolverAntigo = r; }),
    },
  );
  const capaNova = "https://e-cdns-images.dzcdn.net/images/cover/nova/1000x1000.jpg";
  vincularImagemDeCapa(
    imgCorrida,
    { name: "Faixa Nova", creator: "Artista 2", artworkUrl: capaNova },
    {},
  );
  assert.equal(imgCorrida.src, capaNova);
  resolverAntigo({ ok: true, async json() { return { ok: true, artworkUrl: "https://stale.example/old.jpg" }; } });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(imgCorrida.src, capaNova, "resposta atrasada não pode sobrescrever faixa atual");
  limparCacheDeCapas();
});

// ============================================================================
// 2. pedraotify-core.mjs — ColorMath, Waveform 48, LRC, Mosaico 2x2, Taste, Sleep
// ============================================================================

test("PALETAS_PEDRAO e ColorMath garantem 8 paletas e contraste WCAG", () => {
  assert.equal(PALETAS_PEDRAO.length, 8);
  assert.deepEqual(hexParaRgb("#1ED760"), { r: 30, g: 215, b: 96 });
  assert.equal(rgbParaHex(30, 215, 96), "#1ED760");

  for (const paleta of PALETAS_PEDRAO) {
    const texto = ajustarTextoDeAcento(paleta.cor, "#0A0C10");
    assert.ok(razaoDeContraste(texto, "#0A0C10") >= 6.0, `${paleta.id} texto abaixo de 6.0:1`);
    const sobre = corSobreAcento(paleta.cor);
    assert.ok(razaoDeContraste(sobre, paleta.cor) >= 4.2, `${paleta.id} sobreAcento abaixo de 4.2:1`);
  }

  const grad = gerarGradienteVinil("Amanhecer|BK");
  assert.ok(razaoDeContraste(grad.acentoTexto, grad.fundoExterno) >= 6.0);
  assert.equal(iniciaisDaFaixa({ name: "Tiger Sport" }), "TS");
});

test("gerarWaveformDaFaixa produz 48 barras determinísticas estritamente em [0.18, 1.0]", () => {
  const a = gerarWaveformDaFaixa("track:amanhecer", 48);
  const b = gerarWaveformDaFaixa("track:amanhecer", 48);
  const c = gerarWaveformDaFaixa("track:outra", 48);
  assert.equal(a.length, 48);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
  for (const v of a) {
    assert.ok(Number.isFinite(v) && v >= 0.18 && v <= 1.0, `valor fora do intervalo: ${v}`);
  }
});

test("parseLrcAvancado e indiceDaLinhaAtiva tratam BOM, #PLAIN, [offset:+-ms] e multi-timestamps", () => {
  const plain = parseLrcAvancado("\uFEFF#PLAIN\nLinha 1\nLinha 2");
  assert.equal(plain.synced, false);
  assert.equal(plain.plainText, "Linha 1\nLinha 2");

  const lrc = "\uFEFF[ar:BK]\n[offset:+500]\n[00:01.00][00:10.00]Refrão\n[00:05.00]Verso";
  const parsed = parseLrcAvancado(lrc);
  assert.equal(parsed.synced, true);
  assert.equal(parsed.offsetMs, 500);
  assert.deepEqual(parsed.lines, [
    { timeMs: 500, text: "Refrão" },
    { timeMs: 4500, text: "Verso" },
    { timeMs: 9500, text: "Refrão" },
  ]);
  assert.equal(indiceDaLinhaAtiva(parsed.lines, 200), -1);
  assert.equal(indiceDaLinhaAtiva(parsed.lines, 500), 0);
  assert.equal(indiceDaLinhaAtiva(parsed.lines, 6000), 1);
  assert.equal(indiceDaLinhaAtiva(parsed.lines, 12000), 2);
});

test("selecionarCapasMosaico exige 4 capas distintas e válidas", () => {
  const faixas = [
    { artworkUrl: "https://cdn.example/1.jpg" },
    { artworkUrl: "https://cdn.example/1.jpg" },
    { artworkUrl: "./icons/roquetify.svg" },
    { artworkUrl: "https://cdn.example/2.jpg" },
    { artworkUrl: "https://cdn.example/3.jpg" },
    { artworkUrl: "https://cdn.example/4.jpg" },
  ];
  assert.deepEqual(selecionarCapasMosaico(faixas), [
    "https://cdn.example/1.jpg",
    "https://cdn.example/2.jpg",
    "https://cdn.example/3.jpg",
    "https://cdn.example/4.jpg",
  ]);
  assert.deepEqual(selecionarCapasMosaico(faixas.slice(0, 3)), []);
});

test("gerarEstantesDeGosto pondera artistas favoritos e deduplica por fingerprint", () => {
  const hist = [
    { id: "1", name: "Amanhecer", creator: "BK", durationSeconds: 210 },
    { id: "2", name: "Amanhecer (Official Audio)", creator: "BK", durationSeconds: 211 },
  ];
  const favs = [{ id: "3", name: "Planos", creator: "BK", durationSeconds: 200 }];
  const cat = [
    { id: "4", name: "Castelos & Ruínas", creator: "BK", durationSeconds: 195 },
    { id: "5", name: "Solto", creator: "Djonga", durationSeconds: 190 },
  ];
  const estantes = gerarEstantesDeGosto(hist, favs, cat);
  assert.ok(estantes.length >= 2);
  assert.equal(estantes[0].id, "escolhidos-para-voce");
  assert.equal(estantes[0].itens.filter((i) => i.name.startsWith("Amanhecer")).length, 1);
  assert.match(estantes[1].titulo, /Porque você curte BK/);
});

test("criarTemporizadorDeSono suporta minutos e fim-da-faixa", () => {
  const disparos = [];
  let agendadoFn = null;
  let relogio = 1000;
  const timer = criarTemporizadorDeSono({
    aoDisparar: (ev) => disparos.push(ev),
    agora: () => relogio,
    agendarTimeout: (fn) => { agendadoFn = fn; return 1; },
    cancelarTimeout: () => { agendadoFn = null; },
    agendarIntervalo: () => 2,
    cancelarIntervalo: () => {},
  });

  const estFim = timer.definirFimDaFaixa();
  assert.equal(estFim.ativo, true);
  assert.equal(estFim.modo, "fim-da-faixa");
  assert.equal(timer.notificarFimDeFaixa(), true);
  assert.deepEqual(disparos, [{ motivo: "fim-da-faixa" }]);
  assert.equal(timer.estado().ativo, false);

  timer.definirMinutos(15);
  assert.equal(timer.estado().modo, "minutos");
  assert.equal(timer.estado().restanteMs, 15 * 60 * 1000);
  agendadoFn();
  assert.deepEqual(disparos, [{ motivo: "fim-da-faixa" }, { motivo: "minutos" }]);
});

// ============================================================================
// 3. Studio EQ + DSP FX + Limiter anti-clipping
// ============================================================================

test("equalizador.mjs expõe 18 presets de estúdio e equalizador-audio.mjs aplica DSP FX", () => {
  assert.equal(NOMES_PRESETS_ESTUDIO.length, 18);
  assert.ok(PRESETS_ESTUDIO_COMPLETOS.grave_pesado);
  assert.ok(PRESETS_ESTUDIO_COMPLETOS.rap_hiphop);
  assert.ok(PRESETS_ESTUDIO_COMPLETOS.voz_nitida);
  assert.equal(ganhosDoPreset("grave_pesado")[0], 7.5);

  const audio = { playbackRate: 1, defaultPlaybackRate: 1, preservesPitch: true };
  const cadeia = criarCadeiaEQ(audio, { AudioContextCtor: null });

  const nc = cadeia.aplicarEfeitoDSP("nightcore");
  assert.equal(nc.ok, true);
  assert.equal(audio.playbackRate, 1.25);
  assert.equal(audio.preservesPitch, false);

  audio.playbackRate = 1;
  cadeia.reaplicarTimescaleSeAtivo();
  assert.equal(audio.playbackRate, 1.25, "troca de faixa deve manter nightcore ativo");

  const vw = cadeia.aplicarEfeitoDSP("vaporwave");
  assert.equal(vw.ok, true);
  assert.equal(audio.playbackRate, 0.8);

  cadeia.aplicarEfeitoDSP("desligado");
  assert.equal(audio.playbackRate, 1);
  assert.equal(audio.preservesPitch, true);
});

// ============================================================================
// 4. Zero-island proof: todos os 7 módulos assimilados estão conectados e no SW
// ============================================================================

test("zero ilhas órfãs: todos os 7 módulos assimilados estão importados em produção e no sw.js", async () => {
  const [app, eq, vis, visDesenho, qol, server, sw, brilho] = await Promise.all([
    readFile(new URL("src/app.js", RAIZ), "utf8"),
    readFile(new URL("src/equalizador.mjs", RAIZ), "utf8"),
    readFile(new URL("src/visualizador.mjs", RAIZ), "utf8"),
    readFile(new URL("src/visualizador-desenho.mjs", RAIZ), "utf8"),
    readFile(new URL("src/qol-ui.mjs", RAIZ), "utf8"),
    readFile(new URL("server.mjs", RAIZ), "utf8"),
    readFile(new URL("sw.js", RAIZ), "utf8"),
    readFile(new URL("src/brilho-e-onda.mjs", RAIZ), "utf8"),
  ]);

  assert.match(app, /from\s+["']\.\/capa-resolver\.mjs["']/);
  assert.match(app, /from\s+["']\.\/pedraotify-core\.mjs["']/);
  assert.match(app, /from\s+["']\.\/track-fingerprint\.mjs["']/);
  assert.match(app, /from\s+["']\.\/brilho-e-onda\.mjs["']/);
  assert.match(qol, /from\s+["']\.\/pedraotify-core\.mjs["']/);
  assert.match(eq, /from\s+["']\.\/equalizador-dsp\.mjs["']/);
  assert.match(vis, /from\s+["']\.\/espectro-perceptual\.mjs["']/);
  assert.match(visDesenho, /from\s+["']\.\/espectro-perceptual\.mjs["']/);
  assert.match(brilho, /from\s+["']\.\/sombra-suave\.mjs["']/);
  assert.match(server, /track-fingerprint\.mjs/);
  assert.match(server, /\/api\/artwork/);
  assert.match(server, /\/api\/artist-similar/);

  for (const mod of [
    "./src/track-fingerprint.mjs",
    "./src/pedraotify-core.mjs",
    "./src/capa-resolver.mjs",
    "./src/espectro-perceptual.mjs",
    "./src/equalizador-dsp.mjs",
    "./src/sombra-suave.mjs",
    "./src/brilho-e-onda.mjs",
  ]) {
    assert.ok(sw.includes(`"${mod}"`), `${mod} ausente do SHELL de sw.js`);
  }
});
