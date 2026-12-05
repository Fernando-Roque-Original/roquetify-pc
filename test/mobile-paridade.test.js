import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { startRoquetifyServer } from "../server.mjs";
import { criarVisualizador } from "../src/visualizador-runtime.mjs";

const APP = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function semComentariosCss(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "));
}

/** Extrai todos os blocos folha `seletor { declaracoes }` (inclusive dentro de @media). */
function blocosCssFolha(cssLimpo) {
  const blocos = [];
  const re = /([^{}]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(cssLimpo)) !== null) {
    const seletor = m[1].split(";").pop().trim();
    const corpo = m[2];
    if (!seletor || seletor.startsWith("@")) continue;
    blocos.push({ seletor, corpo });
  }
  return blocos;
}

/** Separa declaracoes `prop: valor` dentro de um bloco folha, preservando funcoes com `;` inexistente. */
function declaracoesDoBloco(corpo) {
  return corpo
    .split(";")
    .map((parte) => parte.trim())
    .filter(Boolean)
    .map((linha) => {
      const idx = linha.indexOf(":");
      if (idx < 0) return null;
      return {
        prop: linha.slice(0, idx).trim().toLowerCase(),
        val: linha.slice(idx + 1).trim(),
      };
    })
    .filter(Boolean);
}

// ===========================================================================
// 1. SERVIDOR: /api/download e static allowlist (/icons/phosphor, /presets)
// ===========================================================================

test("server.mjs define downloadParaFicheiro e /api/download responde HTTP 400 JSON sem travar", async (t) => {
  const srvFonte = await readFile(join(APP, "server.mjs"), "utf8");
  assert.match(srvFonte, /async function downloadParaFicheiro\s*\(/,
    "downloadParaFicheiro precisa estar definida em server.mjs");

  const { server, origin } = await startRoquetifyServer({ port: 0 });
  t.after(() => new Promise((done) => server.close(done)));

  for (const query of ["", "?videoId=curto", "?videoId=../../etc/passwd"]) {
    const res = await fetch(`${origin}/api/download${query}`, {
      signal: AbortSignal.timeout(3000),
    });
    assert.equal(res.status, 400, `/api/download${query} deve responder HTTP 400`);
    const body = await res.json();
    assert.equal(body.ok, false);
    assert.equal(typeof body.erro, "string");
    assert.ok(body.erro.length > 0);
  }

  // Allowlist estatica segura: phosphor SVG e presets JSON servidos; .env bloqueado
  const iconRes = await fetch(`${origin}/icons/phosphor/ajustes.svg`);
  assert.equal(iconRes.status, 200, "/icons/phosphor/ajustes.svg deve responder 200");
  assert.match(iconRes.headers.get("content-type") ?? "", /image\/svg\+xml/);

  const presetRes = await fetch(`${origin}/presets/dark.json`);
  assert.equal(presetRes.status, 200, "/presets/dark.json deve responder 200");
  assert.match(presetRes.headers.get("content-type") ?? "", /application\/json/);

  for (const bloqueado of ["/.env", "/presets/../.env", "/icons/phosphor/../../.env"]) {
    const r = await fetch(`${origin}${bloqueado}`);
    assert.equal(r.status, 404, `${bloqueado} deve continuar bloqueado com 404`);
  }
});

// ===========================================================================
// 2. CSS: WebView 72+ / Android 7-9 fallbacks, chaves balanceadas, :has e outset
// ===========================================================================

for (const arquivo of ["styles.css", "mobile.css"]) {
  test(`${arquivo}: chaves balanceadas e fallbacks completos para Android 7-9 / WebView 72+`, async () => {
    const bruto = await readFile(join(APP, arquivo), "utf8");
    const limpo = semComentariosCss(bruto);

    let abertas = 0;
    let fechadas = 0;
    for (const ch of limpo) {
      if (ch === "{") abertas += 1;
      else if (ch === "}") fechadas += 1;
    }
    assert.equal(abertas, fechadas, `${arquivo}: chaves desbalanceadas ({=${abertas}, }=${fechadas})`);

    if (arquivo === "mobile.css") {
      assert.equal(/color-mix\s*\(/i.test(limpo), false, "mobile.css deve manter 0 color-mix(");
    }

    const blocos = blocosCssFolha(limpo);
    const errosInset = [];
    const errosDvh = [];
    const errosColorMix = [];
    const errosHas = [];

    for (const { seletor, corpo } of blocos) {
      // Nenhum :has() combinado em lista separada por virgula com seletor sem :has()
      if (/:has\s*\(/.test(seletor) && seletor.includes(",")) {
        const partes = seletor.split(",").map((s) => s.trim()).filter(Boolean);
        const temNaoHas = partes.some((p) => !/:has\s*\(/.test(p));
        if (temNaoHas) errosHas.push(seletor);
      }

      const decls = declaracoesDoBloco(corpo);
      for (let i = 0; i < decls.length; i += 1) {
        const { prop, val } = decls[i];
        const anteriores = decls.slice(0, i);

        if (prop === "inset") {
          const propsAnteriores = new Set(anteriores.map((d) => d.prop));
          if (!propsAnteriores.has("top") || !propsAnteriores.has("right")
            || !propsAnteriores.has("bottom") || !propsAnteriores.has("left")) {
            errosInset.push(`${seletor} -> inset: ${val}`);
          }
        }

        if (/\bdvh\b/i.test(val) || /\d+dvh\b/i.test(val)) {
          const temFallbackVh = anteriores.some((d) => d.prop === prop && /\d+vh\b/i.test(d.val) && !/dvh\b/i.test(d.val));
          if (!temFallbackVh) {
            errosDvh.push(`${seletor} -> ${prop}: ${val}`);
          }
        }

        if (/color-mix\s*\(/i.test(val)) {
          const temFallbackCor = anteriores.some((d) =>
            d.prop === prop && !/color-mix\s*\(/i.test(d.val) && /(?:rgba?\(|#[0-9a-f]{3,8}\b)/i.test(d.val)
          );
          if (!temFallbackCor) {
            errosColorMix.push(`${seletor} -> ${prop}: ${val}`);
          }
        }
      }
    }

    assert.deepEqual(errosInset, [], `${arquivo}: inset: sem fallback top/right/bottom/left:\n  ${errosInset.join("\n  ")}`);
    assert.deepEqual(errosDvh, [], `${arquivo}: dvh sem fallback vh:\n  ${errosDvh.join("\n  ")}`);
    assert.deepEqual(errosColorMix, [], `${arquivo}: color-mix() sem fallback rgba/hex:\n  ${errosColorMix.join("\n  ")}`);
    assert.deepEqual(errosHas, [], `${arquivo}: :has() combinado com seletor comum na mesma lista:\n  ${errosHas.join("\n  ")}`);
  });
}

test("styles.css e mobile.css estilizam #queue-clear, #queue-close e .panel-actions button sem border outset", async () => {
  const styles = semComentariosCss(await readFile(join(APP, "styles.css"), "utf8"));
  const mobile = semComentariosCss(await readFile(join(APP, "mobile.css"), "utf8"));

  assert.match(styles, /\.panel-actions\s+button\s*\{[^}]*appearance:\s*none[^}]*border:\s*1px\s+solid/s);
  assert.match(mobile, /#queue-clear[\s\S]*#queue-close[\s\S]*\{[^}]*appearance:\s*none[^}]*border:\s*1px\s+solid/s);
});

// ===========================================================================
// 3. APP.JS: MediaSession, roquetify:media, __roquetifyConsumirVoltar e RoquetifyDownload
// ===========================================================================

test("src/app.js expoe __roquetifyConsumirVoltar, MediaSession completo, roquetify:media e RoquetifyDownload assincrono", async () => {
  const app = await readFile(join(APP, "src", "app.js"), "utf8");

  assert.match(app, /window\.__roquetifyConsumirVoltar\s*=\s*\(\)\s*=>/);
  assert.match(app, /dialog\[open\]/);

  const pos = app.indexOf("const actions = {");
  assert.ok(pos > 0, "bloco `const actions = {` da MediaSession precisa existir");
  const bloco = app.slice(pos, app.indexOf("};", pos));
  for (const acao of ["play", "pause", "previoustrack", "nexttrack", "seekto", "seekbackward", "seekforward", "stop"]) {
    assert.match(bloco, new RegExp(`${acao}\\s*:`), `falta handler \`${acao}\` na MediaSession`);
  }

  assert.match(app, /window\.addEventListener\(\s*["']roquetify:media["']/);
  for (const acao of ["recuar", "avancar10", "parar", "tocar", "pausar", "seguinte", "anterior", "procurar:"]) {
    assert.ok(app.includes(`"${acao}"`), `falta tratamento de roquetify:media para "${acao}"`);
  }

  assert.match(app, /RoquetifyDownload\?\.iniciarDownload/);
  assert.match(app, /RoquetifyDownload\?\.estadoDownload/);
  assert.match(app, /window\.RoquetifyDownload\.iniciarDownload\(/);
  assert.match(app, /window\.RoquetifyDownload\.estadoDownload\(/);
  assert.match(app, /\/api\/download\?/);
});

// ===========================================================================
// 4. VISUALIZADOR-RUNTIME: pausa a 0 FPS em roquetify:visibilidade e limpa listener
// ===========================================================================

test("src/visualizador-runtime.mjs pausa e retoma no evento roquetify:visibilidade e remove listener em destruir()", () => {
  const originalWindow = globalThis.window;
  const listeners = new Map();
  const fakeWindow = {
    addEventListener(tipo, fn) {
      if (!listeners.has(tipo)) listeners.set(tipo, new Set());
      listeners.get(tipo).add(fn);
    },
    removeEventListener(tipo, fn) {
      listeners.get(tipo)?.delete(fn);
    },
    dispatch(tipo, detail) {
      for (const fn of [...(listeners.get(tipo) ?? [])]) fn({ detail });
    },
  };

  globalThis.window = fakeWindow;
  let scheduled = null;
  let cancelados = 0;
  try {
    const v = criarVisualizador({
      preferencia: () => ({ ligado: true, estilo: "circular", forma: "barras", sensibilidade: 1.2, disco: "redondo" }),
      estaTocando: () => true,
      estaVisivel: () => true,
      tela: () => null,
      fonte: () => null,
      agendar: (fn) => { scheduled = fn; return 1; },
      cancelar: () => { cancelados += 1; scheduled = null; },
    });

    assert.equal(listeners.get("roquetify:visibilidade")?.size, 1,
      "criarVisualizador deve registrar listener em window para roquetify:visibilidade");

    v.sincronizar();
    assert.equal(v.estaRodando(), true, "deve iniciar rodando quando visivel");

    // Simula Android MainActivity.onStop()
    fakeWindow.dispatch("roquetify:visibilidade", { oculta: true });
    assert.equal(v.estaRodando(), false, "deve pausar o laco (0 FPS) quando oculta=true");
    assert.ok(cancelados >= 1, "deve cancelar o frame agendado");
    assert.equal(scheduled, null);

    // Simula Android MainActivity.onStart()
    fakeWindow.dispatch("roquetify:visibilidade", { oculta: false });
    assert.equal(v.estaRodando(), true, "deve retomar o laco quando oculta=false");

    // Teardown limpa listener
    v.destruir();
    assert.equal(v.estaRodando(), false);
    assert.equal(listeners.get("roquetify:visibilidade")?.size, 0,
      "destruir() deve remover listener roquetify:visibilidade");
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
