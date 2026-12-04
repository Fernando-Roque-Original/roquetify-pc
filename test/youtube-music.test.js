import test from "node:test";
import assert from "node:assert/strict";
import {
  isVideoId,
  resolveYouTubeAudio,
  searchYouTubeMusic,
  limparVisitorData
} from "../src/youtube-music.mjs";

function mockFetch(handler) {
  const calls = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    const body = options.body ? JSON.parse(options.body) : null;
    calls.push({ url, body, options });
    return handler(url, body, options);
  };
  // O visitorData fica em cache no modulo de proposito, para nao buscar a
  // pagina a cada faixa. Nos testes isso vazaria de um caso para o outro,
  // entao limpamos antes de cada um.
  limparVisitorData();
  return {
    calls,
    restore: () => { globalThis.fetch = original; limparVisitorData(); }
  };
}

function jsonResponse(payload, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => payload };
}

function textResponse(text, status = 200) {
  return { ok: status >= 200 && status < 300, status, text: async () => text };
}

function playableResponse() {
  return jsonResponse({
    playabilityStatus: { status: "OK" },
    videoDetails: { title: "Faixa", author: "Artista", lengthSeconds: "430" },
    streamingData: { adaptiveFormats: [
      { mimeType: "audio/webm", url: "https://audio.example/full?clen=7289512", bitrate: 148000, itag: 251 }
    ] }
  });
}

test('audio metadata preserves live flag for manual recording validation', async () => {
  const m = mockFetch((url, body) => !body ? textResponse('{"visitorData":"VD_FIXTURE"}') : jsonResponse({
    playabilityStatus: { status: 'OK' },
    videoDetails: { title: 'Faixa', author: 'Artista', lengthSeconds: '180', isLiveContent: true },
    streamingData: { adaptiveFormats: [{ mimeType: 'audio/webm', url: 'https://audio.example/full?clen=1000', bitrate: 148000, itag: 251 }] }
  }));
  try { assert.equal((await resolveYouTubeAudio('abcdefghijk')).isLive, true); }
  finally { m.restore(); }
});

function deferred() {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
}

test("renova visitorData apos quatro horas sem impor limite ao uso", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  let renovacoes = 0;
  const usados = [];
  const m = mockFetch((url, body, options) => {
    if (!body) return textResponse(`{"visitorData":"VD_${++renovacoes}"}`);
    usados.push(body.context.client.visitorData);
    assert.equal(options.headers["x-goog-visitor-id"], body.context.client.visitorData);
    return playableResponse();
  });
  try {
    assert.ok(await resolveYouTubeAudio("dQw4w9WgXcQ"));
    t.mock.timers.tick(4 * 60 * 60 * 1000 - 1);
    assert.ok(await resolveYouTubeAudio("dQw4w9WgXcQ"));
    t.mock.timers.tick(1);
    assert.ok(await resolveYouTubeAudio("dQw4w9WgXcQ"));
    t.mock.timers.tick(4 * 60 * 60 * 1000);
    assert.ok(await resolveYouTubeAudio("dQw4w9WgXcQ"));
    assert.deepEqual(usados, ["VD_1", "VD_1", "VD_2", "VD_3"]);
    assert.equal(renovacoes, 3);
  } finally { m.restore(); }
});

test("buscas simultaneas compartilham uma renovacao de visitorData", async () => {
  const pagina = deferred();
  let renovacoes = 0;
  const m = mockFetch((url, body) => {
    if (!body) { renovacoes += 1; return pagina.promise; }
    return playableResponse();
  });
  try {
    const resultados = [resolveYouTubeAudio("aaaaaaaaaaa"), resolveYouTubeAudio("bbbbbbbbbbb")];
    pagina.resolve(textResponse('{"visitorData":"VD_COMPARTILHADO"}'));
    assert.ok((await Promise.all(resultados)).every(Boolean));
    assert.equal(renovacoes, 1);
  } finally { m.restore(); }
});

test("falha atrasada de credencial velha preserva a credencial ja renovada", async () => {
  let renovacoes = 0;
  const falhaAtrasada = deferred();
  const pedidoAIniciado = deferred();
  const m = mockFetch((url, body) => {
    if (!body) return textResponse(`{"visitorData":"VD_${++renovacoes}"}`);
    const { clientName, visitorData } = body.context.client;
    if (clientName !== "VISIONOS") return jsonResponse({}, 500);
    if (body.videoId === "aaaaaaaaaaa" && visitorData === "VD_1") {
      pedidoAIniciado.resolve();
      return falhaAtrasada.promise;
    }
    if (body.videoId === "bbbbbbbbbbb" && visitorData === "VD_1") {
      return jsonResponse({ playabilityStatus: { status: "LOGIN_REQUIRED" } });
    }
    return playableResponse();
  });
  try {
    await resolveYouTubeAudio("dQw4w9WgXcQ");
    const primeiro = resolveYouTubeAudio("aaaaaaaaaaa");
    await pedidoAIniciado.promise;
    assert.ok(await resolveYouTubeAudio("bbbbbbbbbbb"));
    falhaAtrasada.resolve(jsonResponse({ playabilityStatus: { status: "LOGIN_REQUIRED" } }));
    assert.ok(await primeiro);
    assert.equal(renovacoes, 2, "a falha de VD_1 nao pode apagar VD_2");
  } finally { m.restore(); }
});

test("falha antiga preserva renovacao mesmo quando a fonte repete o identificador", async () => {
  let renovacoes = 0;
  let pedidosB = 0;
  const pedidoAIniciado = deferred();
  const falhaAtrasada = deferred();
  const m = mockFetch((url, body) => {
    if (!body) {
      renovacoes += 1;
      return textResponse('{"visitorData":"VD_REPETIDO"}');
    }
    if (body.videoId === "aaaaaaaaaaa" && renovacoes === 1) {
      pedidoAIniciado.resolve();
      return falhaAtrasada.promise;
    }
    if (body.videoId === "bbbbbbbbbbb" && ++pedidosB === 1) return jsonResponse({}, 403);
    return playableResponse();
  });
  try {
    await resolveYouTubeAudio("dQw4w9WgXcQ");
    const primeira = resolveYouTubeAudio("aaaaaaaaaaa");
    await pedidoAIniciado.promise;
    assert.ok(await resolveYouTubeAudio("bbbbbbbbbbb"));
    falhaAtrasada.resolve(jsonResponse({}, 403));
    assert.ok(await primeira);
    assert.equal(renovacoes, 2, "a geracao renovada precisa sobreviver a recusa antiga");
  } finally { m.restore(); }
});

test("cancelar uma faixa nao cancela a renovacao compartilhada por outra", async () => {
  const pagina = deferred();
  const cancelamento = new AbortController();
  const m = mockFetch((url, body, options) => {
    if (!body) return new Promise((resolve, reject) => {
      const abortar = () => reject(new DOMException("Cancelado", "AbortError"));
      if (options.signal?.aborted) return abortar();
      options.signal?.addEventListener("abort", abortar, { once: true });
      pagina.promise.then(resolve);
    });
    return body.context.client.clientName === "VISIONOS" ? playableResponse() : jsonResponse({}, 500);
  });
  try {
    const cancelada = resolveYouTubeAudio("aaaaaaaaaaa", cancelamento.signal);
    const ativa = resolveYouTubeAudio("bbbbbbbbbbb");
    cancelamento.abort();
    pagina.resolve(textResponse('{"visitorData":"VD_COMPARTILHADO"}'));
    assert.equal(await cancelada, null);
    assert.equal((await ativa)?.client, "VISIONOS");
  } finally { m.restore(); }
});

test("fonte de visitorData travada vence o prazo e usa a fonte alternativa", async (t) => {
  const prazo = new AbortController();
  const liberarFonte = deferred();
  const limites = [];
  t.mock.method(AbortSignal, "timeout", (ms) => {
    limites.push(ms);
    return limites.length === 1 ? prazo.signal : new AbortController().signal;
  });
  const m = mockFetch((url, body, options) => {
    if (String(url) === "https://music.youtube.com/") return new Promise((resolve, reject) => {
      options.signal?.addEventListener("abort", () => reject(options.signal.reason), { once: true });
      liberarFonte.promise.then(resolve);
    });
    if (!body) return textResponse('prefix CgtABCDEFGHIJKLMNOPQRSTUV0123456789');
    return playableResponse();
  });
  let resultado;
  let finalizou = false;
  const pendente = resolveYouTubeAudio("dQw4w9WgXcQ").then((valor) => { resultado = valor; finalizou = true; });
  try {
    prazo.abort(new DOMException("Prazo vencido", "TimeoutError"));
    await new Promise(setImmediate);
    assert.equal(finalizou, true, "uma fonte travada nao pode bloquear as seguintes");
    assert.equal(resultado.client, "VISIONOS");
    assert.equal(limites[0], 10_000);
    assert.ok(m.calls.some((chamada) => chamada.url === "https://www.youtube.com/sw.js_data"));
  } finally {
    liberarFonte.resolve(textResponse('{"visitorData":"VD_LIBERADO"}'));
    await pendente;
    m.restore();
  }
});

test("player travado vence o prazo e deixa a cascata continuar", async (t) => {
  const prazo = new AbortController();
  const pedidoIniciado = deferred();
  const liberarPlayer = deferred();
  let temporizadores = 0;
  t.mock.method(AbortSignal, "timeout", () => {
    temporizadores += 1;
    return temporizadores === 2 ? prazo.signal : new AbortController().signal;
  });
  const m = mockFetch((url, body, options) => {
    if (!body) return textResponse('{"visitorData":"VD"}');
    if (body.context.client.clientName === "VISIONOS") {
      pedidoIniciado.resolve();
      return new Promise((resolve, reject) => {
        options.signal?.addEventListener("abort", () => reject(options.signal.reason), { once: true });
        liberarPlayer.promise.then(resolve);
      });
    }
    return playableResponse();
  });
  let resultado;
  let finalizou = false;
  const pendente = resolveYouTubeAudio("dQw4w9WgXcQ").then((valor) => { resultado = valor; finalizou = true; });
  try {
    await pedidoIniciado.promise;
    prazo.abort(new DOMException("Prazo vencido", "TimeoutError"));
    await new Promise(setImmediate);
    assert.equal(finalizou, true, "o timeout do player precisa liberar a cascata");
    assert.equal(resultado.client, "IOS");
  } finally {
    liberarPlayer.resolve(playableResponse());
    await pendente;
    m.restore();
  }
});

test("credencial recusada renova VISIONOS antes de aceitar fallback IOS", async () => {
  let renovacoes = 0;
  const m = mockFetch((url, body) => {
    if (!body) return textResponse(`{"visitorData":"VD_${++renovacoes}"}`);
    if (body.context.client.clientName === "VISIONOS" && body.context.client.visitorData === "VD_1") {
      return jsonResponse({ playabilityStatus: { status: "LOGIN_REQUIRED" } });
    }
    return playableResponse();
  });
  try {
    const resultado = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(resultado.client, "VISIONOS", "renovar deve preceder o IOS que pode entregar audio parcial");
    assert.equal(renovacoes, 2);
    assert.equal(m.calls.filter((chamada) => chamada.body).length, 2);
  } finally { m.restore(); }
});

for (const status of [401, 403]) {
  test(`HTTP ${status} do VISIONOS renova a credencial uma vez`, async () => {
    let renovacoes = 0;
    const m = mockFetch((url, body) => {
      if (!body) return textResponse(`{"visitorData":"VD_${++renovacoes}"}`);
      return body.context.client.visitorData === "VD_1" ? jsonResponse({}, status) : playableResponse();
    });
    try {
      assert.equal((await resolveYouTubeAudio("dQw4w9WgXcQ"))?.client, "VISIONOS");
      assert.equal(renovacoes, 2);
    } finally { m.restore(); }
  });
}

test("faixa indisponivel nao invalida uma credencial valida", async () => {
  let renovacoes = 0;
  const m = mockFetch((url, body) => {
    if (!body) return textResponse(`{"visitorData":"VD_${++renovacoes}"}`);
    return jsonResponse({ playabilityStatus: { status: "UNPLAYABLE" } });
  });
  try {
    assert.equal(await resolveYouTubeAudio("dQw4w9WgXcQ"), null);
    assert.equal(renovacoes, 1);
    assert.equal(m.calls.filter((chamada) => chamada.body).length, 4);
  } finally { m.restore(); }
});

test("duas recusas simultaneas compartilham a renovacao sem cancelar uma a outra", async () => {
  let renovacoes = 0;
  const refreshIniciado = deferred();
  const novaCredencial = deferred();
  const recusaAtrasada = deferred();
  const primeiroIniciado = deferred();
  const m = mockFetch((url, body) => {
    if (!body) {
      renovacoes += 1;
      if (renovacoes === 2) {
        refreshIniciado.resolve();
        return novaCredencial.promise;
      }
      return textResponse('{"visitorData":"VD_1"}');
    }
    if (body.context.client.visitorData === "VD_1" && body.videoId === "aaaaaaaaaaa") {
      primeiroIniciado.resolve();
      return recusaAtrasada.promise;
    }
    if (body.context.client.visitorData === "VD_1" && body.videoId === "bbbbbbbbbbb") {
      return jsonResponse({}, 403);
    }
    return playableResponse();
  });
  try {
    await resolveYouTubeAudio("dQw4w9WgXcQ");
    const primeira = resolveYouTubeAudio("aaaaaaaaaaa");
    await primeiroIniciado.promise;
    const segunda = resolveYouTubeAudio("bbbbbbbbbbb");
    await refreshIniciado.promise;
    recusaAtrasada.resolve(jsonResponse({}, 403));
    novaCredencial.resolve(textResponse('{"visitorData":"VD_2"}'));
    assert.ok((await Promise.all([primeira, segunda])).every((valor) => valor?.client === "VISIONOS"));
    assert.equal(renovacoes, 2);
  } finally { m.restore(); }
});

// ---------- isVideoId ----------

test("isVideoId aceita IDs de 11 caracteres validos", () => {
  assert.equal(isVideoId("dQw4w9WgXcQ"), true);
  assert.equal(isVideoId("Fg4MfA3BCyI"), true);
  assert.equal(isVideoId("a-b_c-D_123"), true);
});

test("isVideoId rejeita tamanho errado, vazio e nulo", () => {
  assert.equal(isVideoId("curto"), false);
  assert.equal(isVideoId("dQw4w9WgXcQx"), false);
  assert.equal(isVideoId("dQw4w9WgXc"), false);
  assert.equal(isVideoId(""), false);
  assert.equal(isVideoId(null), false);
  assert.equal(isVideoId(undefined), false);
  assert.equal(isVideoId("tem espaço!!"), false);
  assert.equal(isVideoId("dQw4w9WgXc!"), false);
});

// ---------- resolveYouTubeAudio (cascata de clients) ----------

test("resolveYouTubeAudio devolve null para videoId invalido sem chamar fetch", async () => {
  const m = mockFetch(() => { throw new Error("nao deveria chamar fetch"); });
  try {
    const result = await resolveYouTubeAudio("curto");
    assert.equal(result, null);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

// O VISIONOS vem primeiro porque e o UNICO que entrega o arquivo inteiro:
// medido em tres faixas, ele baixou 4031503/4031503, 4015150/4015150 e
// 3342889/3342889 bytes. O IOS, que era o primeiro, para em 1048576 bytes.
// Estes testes travam essa ORDEM, porque trocar de volta reintroduz o corte.
test("resolveYouTubeAudio usa VISIONOS primeiro e escolhe o audio de maior bitrate", async () => {
  const m = mockFetch((url, body) => {
    if (String(url).includes("music.youtube.com/") && !String(url).includes("youtubei")) {
      return textResponse('{"visitorData":"VD_DE_TESTE"}');
    }
    assert.equal(body.context.client.clientName, "VISIONOS");
    assert.equal(body.context.client.visitorData, "VD_DE_TESTE");
    return jsonResponse({
      playabilityStatus: { status: "OK" },
      videoDetails: { title: "Bohemian Rhapsody", author: "Queen", lengthSeconds: "355" },
      streamingData: { adaptiveFormats: [
        { mimeType: "audio/webm; codecs=opus", url: "https://rr3.example/low",  bitrate: 48000,  itag: 249 },
        { mimeType: "audio/webm; codecs=opus", url: "https://rr3.example/high", bitrate: 148000, itag: 251 },
        { mimeType: "video/mp4",               url: "https://rr3.example/vid",  bitrate: 999999, itag: 137 }
      ] }
    });
  });
  try {
    const result = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(result.url, "https://rr3.example/high");
    assert.equal(result.mimeType, "audio/webm");
    assert.equal(result.bitrate, 148000);
    assert.equal(result.itag, 251);
    assert.equal(result.client, "VISIONOS");
    assert.equal(result.title, "Bohemian Rhapsody");
    assert.equal(result.author, "Queen");
    assert.equal(result.duration, 355);
    // 1 busca do visitorData + 1 pedido ao player
    assert.equal(m.calls.length, 2);
  } finally { m.restore(); }
});

test("o visitorData e obrigatorio: sem ele o VISIONOS nem e tentado", async () => {
  const m = mockFetch((url, body) => {
    if (String(url).includes("music.youtube.com/") && !String(url).includes("youtubei")) {
      return textResponse("<html>sem visitorData nenhum</html>");
    }
    assert.notEqual(body.context.client.clientName, "VISIONOS",
      "VISIONOS sem visitorData so receberia LOGIN_REQUIRED");
    if (body.context.client.clientName === "IOS") return jsonResponse({
      playabilityStatus: { status: "OK" },
      videoDetails: { title: "T", author: "A", lengthSeconds: "10" },
      streamingData: { adaptiveFormats: [
        { mimeType: "audio/webm", url: "https://ios.example/ok", bitrate: 128000, itag: 251 }
      ] }
    });
    return jsonResponse({}, 500);
  });
  try {
    const result = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(result.client, "IOS");
  } finally { m.restore(); }
});

test("resolveYouTubeAudio cai para IOS quando VISIONOS responde status nao-OK", async () => {
  const m = mockFetch((url, body) => {
    if (String(url).includes("music.youtube.com/") && !String(url).includes("youtubei")) {
      return textResponse('{"visitorData":"VD"}');
    }
    const client = body.context.client.clientName;
    if (client === "VISIONOS") return jsonResponse({ playabilityStatus: { status: "UNPLAYABLE" } });
    if (client === "IOS") return jsonResponse({
      playabilityStatus: { status: "OK" },
      videoDetails: { title: "Faixa", author: "Artista", lengthSeconds: "200" },
      streamingData: { adaptiveFormats: [
        { mimeType: "audio/webm", url: "https://a.example/ok", bitrate: 128000, itag: 251 }
      ] }
    });
    throw new Error("nao deveria chegar em ANDROID");
  });
  try {
    const result = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(result.client, "IOS");
  } finally { m.restore(); }
});

test("resolveYouTubeAudio cai para ANDROID_VR quando VISIONOS, IOS e ANDROID falham", async () => {
  const m = mockFetch((url, body) => {
    if (String(url).includes("music.youtube.com/") && !String(url).includes("youtubei")) {
      return textResponse('{"visitorData":"VD"}');
    }
    const client = body.context.client.clientName;
    if (client === "ANDROID_VR") return jsonResponse({
      playabilityStatus: { status: "OK" },
      videoDetails: { title: "T", author: "A", lengthSeconds: "10" },
      streamingData: { adaptiveFormats: [
        { mimeType: "audio/mp4", url: "https://vr.example/ok", bitrate: 96000, itag: 140 }
      ] }
    });
    return jsonResponse({}, 500);
  });
  try {
    const result = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(result.client, "ANDROID_VR");
  } finally { m.restore(); }
});

test("resolveYouTubeAudio devolve null quando todos os clients falham", async () => {
  const m = mockFetch((url) => {
    if (String(url).includes("music.youtube.com/") && !String(url).includes("youtubei")) {
      return textResponse('{"visitorData":"VD"}');
    }
    return jsonResponse({ playabilityStatus: { status: "LOGIN_REQUIRED" } });
  });
  try {
    const result = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(result, null);
    // 2 fontes de credencial + 1 VISIONOS inicial + os 4 clients finais.
    // A recusa inicial renova ANTES de cair no IOS, cuja entrega pode ser
    // parcial. A segunda recusa permite a cascata, sem renovacoes infinitas.
    assert.equal(m.calls.length, 7);
  } finally { m.restore(); }
});

test("resolveYouTubeAudio devolve null quando so ha formatos de video", async () => {
  const m = mockFetch(() => jsonResponse({
    playabilityStatus: { status: "OK" },
    videoDetails: { title: "X", author: "Y", lengthSeconds: "10" },
    streamingData: { adaptiveFormats: [
      { mimeType: "video/mp4", url: "https://x", bitrate: 1000, itag: 137 }
    ] }
  }));
  try {
    assert.equal(await resolveYouTubeAudio("dQw4w9WgXcQ"), null);
  } finally { m.restore(); }
});

test("resolveYouTubeAudio ignora formatos sem url (signatureCipher)", async () => {
  const m = mockFetch(() => jsonResponse({
    playabilityStatus: { status: "OK" },
    videoDetails: { title: "X", author: "Y", lengthSeconds: "10" },
    streamingData: { adaptiveFormats: [
      { mimeType: "audio/webm", bitrate: 200000, itag: 251, signatureCipher: "s=..." },
      { mimeType: "audio/webm", bitrate: 128000, itag: 250, url: "https://ok.example/x" }
    ] }
  }));
  try {
    const result = await resolveYouTubeAudio("dQw4w9WgXcQ");
    assert.equal(result.url, "https://ok.example/x");
    assert.equal(result.bitrate, 128000);
  } finally { m.restore(); }
});

// ---------- searchYouTubeMusic (parse de titulo/artista/duracao) ----------

test("searchYouTubeMusic exclui episodios explicitamente identificados sem excluir videos musicais ou tipo ausente", async () => {
  // Synthetic renderer fixture using the upstream playNavigationEndpoint path.
  const makeRenderer = (videoId, musicVideoType) => ({
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId },
      flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Faixa podcast" }] } } }],
      ...(musicVideoType ? { overlay: { musicItemThumbnailOverlayRenderer: { content: { musicPlayButtonRenderer: {
        playNavigationEndpoint: { watchEndpoint: { videoId, watchEndpointMusicSupportedConfigs: {
          watchEndpointMusicConfig: { musicVideoType }
        } } }
      } } } } } : {})
    }
  });
  const m = mockFetch(() => jsonResponse({ contents: [
    makeRenderer("aaaaaaaaaaa", "MUSIC_VIDEO_TYPE_PODCAST_EPISODE"),
    makeRenderer("bbbbbbbbbbb", "MUSIC_VIDEO_TYPE_OMV"),
    makeRenderer("ccccccccccc"),
    makeRenderer("ddddddddddd", "MUSIC_VIDEO_TYPE_ATV")
  ] }));
  try {
    assert.deepEqual((await searchYouTubeMusic("teste", 10)).map(item => item.videoId),
      ["bbbbbbbbbbb", "ccccccccccc", "ddddddddddd"]);
  } finally { m.restore(); }
});

test("searchYouTubeMusic exclui apenas a politica explicitamente indisponivel antes de aplicar o limite", async () => {
  // Synthetic policies: absent/unknown policy must not mean unavailable.
  const makeRenderer = (videoId, musicItemRendererDisplayPolicy) => ({
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId },
      musicItemRendererDisplayPolicy,
      flexColumns: [{ musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Faixa" }] } } }],
      menu: { unrelated: { musicItemRendererDisplayPolicy: "MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT" } }
    }
  });
  const m = mockFetch(() => jsonResponse({ contents: [
    makeRenderer("aaaaaaaaaaa", "MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT"),
    makeRenderer("bbbbbbbbbbb"),
    makeRenderer("ccccccccccc", "MUSIC_ITEM_RENDERER_DISPLAY_POLICY_UNKNOWN_FUTURE")
  ] }));
  try {
    assert.deepEqual((await searchYouTubeMusic("teste", 2)).map(item => item.videoId),
      ["bbbbbbbbbbb", "ccccccccccc"]);
  } finally { m.restore(); }
});

test("searchYouTubeMusic devolve [] para query curta sem chamar fetch", async () => {
  const m = mockFetch(() => { throw new Error("nao deveria chamar fetch"); });
  try {
    assert.deepEqual(await searchYouTubeMusic("a"), []);
    assert.deepEqual(await searchYouTubeMusic(""), []);
    assert.deepEqual(await searchYouTubeMusic(null), []);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test("searchYouTubeMusic parseia titulo, artista e duracao de flexColumns", async () => {
  const m = mockFetch(() => jsonResponse({
    contents: { sectionListRenderer: { contents: [{
      musicShelfRenderer: { contents: [{
        musicResponsiveListItemRenderer: {
          playlistItemData: { videoId: "dQw4w9WgXcQ" },
          flexColumns: [
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Bohemian Rhapsody" }] } } },
            { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "Queen • A Night At The Opera • 5:55" }] } } }
          ]
        }
      }] }
    }] } }
  }));
  try {
    const result = await searchYouTubeMusic("bohemian rhapsody", 5);
    assert.equal(result.length, 1);
    assert.equal(result[0].videoId, "dQw4w9WgXcQ");
    assert.equal(result[0].title, "Bohemian Rhapsody");
    assert.equal(result[0].artist, "Queen");
    assert.equal(result[0].duration, 355);
  } finally { m.restore(); }
});

test("searchYouTubeMusic deduplica por videoId", async () => {
  const renderer = {
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId: "dQw4w9WgXcQ" },
      flexColumns: [
        { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "T" }] } } },
        { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "A • B • 3:00" }] } } }
      ]
    }
  };
  const m = mockFetch(() => jsonResponse({ contents: { a: [renderer], b: [renderer, renderer] } }));
  try {
    const result = await searchYouTubeMusic("teste", 10);
    assert.equal(result.length, 1);
  } finally { m.restore(); }
});

test("searchYouTubeMusic respeita o limite", async () => {
  const makeRenderer = (id) => ({
    musicResponsiveListItemRenderer: {
      playlistItemData: { videoId: id },
      flexColumns: [
        { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "T" }] } } },
        { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: "A • B • 3:00" }] } } }
      ]
    }
  });
  const m = mockFetch(() => jsonResponse({ contents: { list: [
    makeRenderer("aaaaaaaaaaa"), makeRenderer("bbbbbbbbbbb"),
    makeRenderer("ccccccccccc"), makeRenderer("ddddddddddd")
  ] } }));
  try {
    const result = await searchYouTubeMusic("teste", 2);
    assert.equal(result.length, 2);
  } finally { m.restore(); }
});

test("searchYouTubeMusic devolve [] quando a resposta HTTP nao e OK", async () => {
  const m = mockFetch(() => jsonResponse({}, 500));
  try {
    assert.deepEqual(await searchYouTubeMusic("teste", 5), []);
  } finally { m.restore(); }
});

test("searchYouTubeMusic normaliza espacos e corta em 180 caracteres", async () => {
  let seenQuery = "";
  const m = mockFetch((url, body) => { seenQuery = body.query; return jsonResponse({}); });
  try {
    await searchYouTubeMusic("   bohemian    rhapsody   ", 5);
    assert.equal(seenQuery, "bohemian rhapsody");
    await searchYouTubeMusic("a".repeat(300), 5);
    assert.equal(seenQuery.length, 180);
  } finally { m.restore(); }
});
