import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  formatarHeadroomDb,
  zerarBandaSliderEQ,
  vincularResetDuploCliqueEQ,
} from "../src/vitrine-estudio.mjs";
import {
  criarComandosRapidosOnda8,
  criarComandosRapidosOnda12,
  registrarAcoesPaletaOnda12,
} from "../src/paleta-de-comandos.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const themeCss = fs.readFileSync(path.join(ROOT, "src", "theme.css"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "src", "app.js"), "utf8");
const vitrineMjs = fs.readFileSync(path.join(ROOT, "src", "vitrine.mjs"), "utf8");
const qolUiMjs = fs.readFileSync(path.join(ROOT, "src", "qol-ui.mjs"), "utf8");
const mainMjs = fs.readFileSync(path.join(ROOT, "electron", "main.mjs"), "utf8");
const preloadCjs = fs.readFileSync(path.join(ROOT, "electron", "preload.cjs"), "utf8");
const roquetifySvg = fs.readFileSync(path.join(ROOT, "icons", "roquetify.svg"), "utf8");

test("Onda 12 — marca clássica de 5 barras restaurada em index.html, theme.css e icons/roquetify.svg", () => {
  assert.match(
    indexHtml,
    /<span class="brand-mark" aria-hidden="true"><i><\/i><i><\/i><i><\/i><i><\/i><i><\/i><\/span>/,
    "index.html deve restaurar .brand-mark clássico com 5 barras <i>"
  );
  assert.doesNotMatch(indexHtml, /brand-mark-img/, "index.html não deve mais usar brand-mark-img");
  assert.doesNotMatch(themeCss, /\.brand-mark-img\b/, "src/theme.css não deve manter regra .brand-mark-img");
  assert.equal(
    fs.existsSync(path.join(ROOT, "icons", "roquetify-120.png")),
    false,
    "icons/roquetify-120.png da versão descartada não deve existir"
  );
  const barrasSvg = roquetifySvg.match(/<rect\b/g) || [];
  assert.ok(barrasSvg.length >= 5, "icons/roquetify.svg clássico deve conter as barras geométricas");
});

test("Onda 12 — centralização sub-pixel dos botões × de fechar e contraste limpo em temas claros (sem soft)", () => {
  const idxSec25 = themeCss.indexOf("25. ONDA 12");
  assert.ok(idxSec25 > 0, "Seção 25 (ONDA 12) deve existir em src/theme.css");
  const sec25 = themeCss.slice(idxSec25);

  assert.match(sec25, /\.dialog-heading button[\s\S]*display:\s*inline-grid/);
  assert.match(sec25, /place-items:\s*center/);
  assert.match(sec25, /padding:\s*0/);
  assert.match(sec25, /#source-dialog-close/);
  assert.match(sec25, /#playlist-import-close/);
  assert.match(sec25, /\.eq-panel header button/);

  assert.doesNotMatch(
    sec25,
    /data-theme="soft"/,
    "Tema escuro soft nunca pode entrar nos seletores claros da Seção 25"
  );
  assert.doesNotMatch(
    sec25,
    /backdrop-filter/,
    "Seção 25 não deve usar backdrop-filter (regra motion-performance)"
  );
});

test("Onda 12 — Mini-Player 2.0 suporta temas claros/escuros, curtir, controles inline e Electron always-on-top", () => {
  const idxSec25 = themeCss.indexOf("25. ONDA 12");
  const sec25 = themeCss.slice(idxSec25);

  assert.match(sec25, /\.mini-only-tools\s*\{\s*display:\s*none;/);
  assert.match(sec25, /body\.is-mini-player \.player-dock > \.player-tools > \.mini-only-tools\s*\{\s*display:\s*flex !important;/);
  assert.match(sec25, /body\.is-mini-player \.player-dock > \.now-playing #player-favorite/);
  assert.match(sec25, /html\[data-theme="paper"\] body\.is-mini-player \.player-dock/);
  assert.match(sec25, /html\[data-theme="hazy"\] body\.is-mini-player \.player-dock/);
  assert.match(sec25, /html\[data-theme="mint"\] body\.is-mini-player \.player-dock/);

  assert.match(mainMjs, /ipcMain\.handle\("roquetify:set-always-on-top"/);
  assert.match(preloadCjs, /setAlwaysOnTop:\s*\(ativo\)\s*=>\s*ipcRenderer\.invoke\("roquetify:set-always-on-top"/);
  assert.match(qolUiMjs, /mini-extra-tools/);
  assert.match(qolUiMjs, /mini-mute-toggle/);
  assert.match(qolUiMjs, /mini-volume-slider/);
  assert.match(qolUiMjs, /mini-pin-toggle/);
  assert.match(qolUiMjs, /addEventListener\?\.\('wheel'/);
});

test("Onda 12 — Vitrine (guias, chips de disco, eixo de vinil, tooltips e Escape em camadas)", () => {
  assert.match(themeCss, /\.vtr-guias-bar/);
  assert.match(themeCss, /\.vtr-guia-pill\[aria-selected="true"\]/);
  assert.match(themeCss, /\.vtr-disco-chips/);
  assert.match(themeCss, /\.vtr-headroom-badge/);
  assert.match(themeCss, /body\[data-disco="redondo"\] #vitrine \.vitrine-capa-aro::after/);

  assert.match(indexHtml, /id="vtr-lyric-minus"[^>]*title="Atrasar letra em 0,1s"/);
  assert.match(indexHtml, /id="vtr-lyric-plus"[^>]*title="Adiantar letra em 0,1s"/);
  assert.match(indexHtml, /id="vtr-disco"[^>]*title="Disco: capa quadrada, vinil liso ou vinil ondulado"/);

  assert.doesNotMatch(appJs, /V no dock desliga/);
  assert.match(vitrineMjs, /if \(evento\.defaultPrevented\) return;/);
  assert.match(qolUiMjs, /vtr-guias/);
  assert.match(qolUiMjs, /vtr-disco-chips/);
  assert.match(qolUiMjs, /vtr-eq-headroom/);
  assert.match(qolUiMjs, /vtr-eq-reset/);
});

test("Onda 12 — vitrine-estudio.mjs: formatarHeadroomDb, zerarBandaSliderEQ e duplo clique delegado", () => {
  assert.equal(formatarHeadroomDb(0), "0,0 dB");
  assert.equal(formatarHeadroomDb(-0.02), "0,0 dB");
  assert.equal(formatarHeadroomDb(-3.86), "-3,9 dB");
  assert.equal(formatarHeadroomDb(Number.NaN), "0,0 dB");

  const disparados = [];
  const sliderMock = {
    tagName: "INPUT",
    type: "range",
    value: "6.5",
    dispatchEvent(ev) {
      disparados.push(ev.type);
    },
  };
  assert.equal(zerarBandaSliderEQ(sliderMock), true);
  assert.equal(sliderMock.value, "0");
  assert.deepEqual(disparados, ["input", "change"]);

  const listeners = new Map();
  const containerMock = {
    addEventListener(tipo, fn) {
      listeners.set(tipo, fn);
    },
    removeEventListener(tipo) {
      listeners.delete(tipo);
    },
  };
  let resetouSlider = null;
  sliderMock.value = "-4";
  disparados.length = 0;
  const desvincular = vincularResetDuploCliqueEQ(containerMock, (s) => {
    resetouSlider = s;
  });
  listeners.get("dblclick")({ target: sliderMock });
  assert.equal(sliderMock.value, "0");
  assert.equal(resetouSlider, sliderMock);
  assert.deepEqual(disparados, ["input", "change"]);
  desvincular();
  assert.equal(listeners.has("dblclick"), false);
});

test("Onda 12 — paleta-de-comandos.mjs expõe os 9 comandos rápidos da Onda 12 via registro e composição Onda 8", () => {
  const chamadas = [];
  registrarAcoesPaletaOnda12({
    alternarMiniPlayer: () => chamadas.push("mini"),
    abrirGuiaVitrine: (g) => chamadas.push(`guia:${g}`),
    definirModoDisco: (m) => chamadas.push(`disco:${m}`),
    resetarEqPlano: () => chamadas.push("eq:plano"),
  });

  const comandos12 = criarComandosRapidosOnda12();
  assert.equal(comandos12.length, 9);
  const ids = comandos12.map((c) => c.id);
  for (const esperado of [
    "acao:mini-player",
    "acao:vitrine-guia-letra",
    "acao:vitrine-guia-cinema",
    "acao:vitrine-guia-vinil",
    "acao:vitrine-guia-estudio",
    "acao:disco-capa",
    "acao:disco-vinil-liso",
    "acao:disco-vinil-ondulado",
    "acao:eq-resetar-plano",
  ]) {
    assert.ok(ids.includes(esperado), `Comando esperado ausente: ${esperado}`);
  }

  for (const cmd of comandos12) cmd.executar();
  assert.deepEqual(chamadas, [
    "mini",
    "guia:letra",
    "guia:cinema",
    "guia:vinil",
    "guia:estudio",
    "disco:capa",
    "disco:liso",
    "disco:serra",
    "eq:plano",
  ]);

  const combinados = criarComandosRapidosOnda8({
    alternarTelaCheiaVitrine: () => {},
  });
  assert.ok(combinados.some((c) => c.id === "acao:vitrine-tela-cheia"));
  assert.ok(combinados.some((c) => c.id === "acao:mini-player"));
  assert.ok(combinados.some((c) => c.id === "acao:eq-resetar-plano"));

  registrarAcoesPaletaOnda12(null);
});
