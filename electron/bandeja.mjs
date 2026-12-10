// JavaScript/Electron 38+/Windows x64 — bandeja do sistema, menu rapido PT-BR e Taskbar ThumbBar.
import * as electronMod from "electron";

const electron = electronMod.Tray || electronMod.nativeImage || electronMod.Menu
  ? electronMod
  : (electronMod.default ?? electronMod);

function clamp01(v) {
  if (v <= 0) return 0;
  if (v >= 1) return 1;
  return v;
}

function smoothAlpha(sdf) {
  return clamp01(0.5 - sdf);
}

function sdfCapsulaVertical(px, py, cx, cy, meiaAlturaSeg, raio) {
  const dy = Math.max(0, Math.abs(py - cy) - meiaAlturaSeg);
  return Math.hypot(px - cx, dy) - raio;
}

function pontoNoTriangulo(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const temNeg = d1 < 0 || d2 < 0 || d3 < 0;
  const temPos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(temNeg && temPos);
}

function pontoNoRetangulo(px, py, x0, y0, x1, y1) {
  return px >= x0 && px <= x1 && py >= y0 && py <= y1;
}

/**
 * Converte buffer RGBA (nao pre-multiplicado) para o formato nativo esperado por
 * `nativeImage.createFromBitmap`: BGRA pre-multiplicado em Windows/Linux e RGBA em macOS.
 */
export function converterRgbaParaBitmap(rgba, largura, altura, plataforma = process.platform) {
  const total = largura * altura * 4;
  const saida = Buffer.allocUnsafe(total);
  const usarRgba = plataforma === "darwin";

  for (let i = 0; i < total; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    const pr = a === 255 ? r : a === 0 ? 0 : Math.round((r * a) / 255);
    const pg = a === 255 ? g : a === 0 ? 0 : Math.round((g * a) / 255);
    const pb = a === 255 ? b : a === 0 ? 0 : Math.round((b * a) / 255);

    if (usarRgba) {
      saida[i] = pr;
      saida[i + 1] = pg;
      saida[i + 2] = pb;
      saida[i + 3] = a;
    } else {
      saida[i] = pb;
      saida[i + 1] = pg;
      saida[i + 2] = pr;
      saida[i + 3] = a;
    }
  }
  return saida;
}

/**
 * Gera programaticamente o icone 32x32 do Roquetify:
 * 5 barras arredondadas em verde `#1ed760` sobre circulo escuro `#121216`.
 */
export function gerarBufferIconeBandeja(tamanho = 32, plataforma = process.platform) {
  const rgba = Buffer.alloc(tamanho * tamanho * 4);
  const centro = (tamanho - 1) / 2;
  const escala = tamanho / 32;
  const raioCirculo = 15.1 * escala;
  const raioBarra = 1.25 * escala;
  const espaco = 3.85 * escala;
  const meiasAlturas = [2.0, 5.4, 8.2, 4.6, 1.8].map((h) => h * escala);

  // Circulo escuro #121216
  const bgR = 0x12;
  const bgG = 0x12;
  const bgB = 0x16;
  // Barras verdes #1ed760
  const fgR = 0x1e;
  const fgG = 0xd7;
  const fgB = 0x60;

  for (let y = 0; y < tamanho; y += 1) {
    for (let x = 0; x < tamanho; x += 1) {
      const distCirculo = Math.hypot(x - centro, y - centro) - raioCirculo;
      const alphaBg = smoothAlpha(distCirculo);
      if (alphaBg <= 0) continue;

      let alphaFg = 0;
      for (let i = 0; i < 5; i += 1) {
        const bx = centro + (i - 2) * espaco;
        const dBarra = sdfCapsulaVertical(x, y, bx, centro, meiasAlturas[i], raioBarra);
        const a = smoothAlpha(dBarra);
        if (a > alphaFg) alphaFg = a;
      }

      const fgEfetivo = alphaFg * alphaBg;
      const r = Math.round(bgR * (1 - alphaFg) + fgR * alphaFg);
      const g = Math.round(bgG * (1 - alphaFg) + fgG * alphaFg);
      const b = Math.round(bgB * (1 - alphaFg) + fgB * alphaFg);
      const a = Math.round(Math.max(alphaBg, fgEfetivo) * 255);

      const idx = (y * tamanho + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = a;
    }
  }

  return {
    buffer: converterRgbaParaBitmap(rgba, tamanho, tamanho, plataforma),
    rgba,
    largura: tamanho,
    altura: tamanho,
  };
}

/**
 * Gera icones 16x16 nitidos (supersampling 4x4) para os botoes de controle da Taskbar
 * Thumbnail Toolbar do Windows: `anterior`, `tocar`, `pausar` e `proxima`.
 */
export function gerarBufferIconeControle(tipo, tamanho = 16, plataforma = process.platform) {
  const rgba = Buffer.alloc(tamanho * tamanho * 4);
  const sub = 4;
  const fgR = 0xf5;
  const fgG = 0xf7;
  const fgB = 0xfa;

  const dentroDoGlifo = (u, v) => {
    if (tipo === "tocar") {
      return pontoNoTriangulo(u, v, 0.24, 0.14, 0.24, 0.86, 0.86, 0.50);
    }
    if (tipo === "pausar") {
      return (
        pontoNoRetangulo(u, v, 0.22, 0.16, 0.42, 0.84) ||
        pontoNoRetangulo(u, v, 0.58, 0.16, 0.78, 0.84)
      );
    }
    if (tipo === "anterior") {
      return (
        pontoNoRetangulo(u, v, 0.16, 0.18, 0.30, 0.82) ||
        pontoNoTriangulo(u, v, 0.84, 0.18, 0.84, 0.82, 0.34, 0.50)
      );
    }
    if (tipo === "proxima") {
      return (
        pontoNoTriangulo(u, v, 0.16, 0.18, 0.16, 0.82, 0.66, 0.50) ||
        pontoNoRetangulo(u, v, 0.70, 0.18, 0.84, 0.82)
      );
    }
    return false;
  };

  for (let y = 0; y < tamanho; y += 1) {
    for (let x = 0; x < tamanho; x += 1) {
      let acertos = 0;
      for (let sy = 0; sy < sub; sy += 1) {
        const v = (y + (sy + 0.5) / sub) / tamanho;
        for (let sx = 0; sx < sub; sx += 1) {
          const u = (x + (sx + 0.5) / sub) / tamanho;
          if (dentroDoGlifo(u, v)) acertos += 1;
        }
      }
      if (acertos === 0) continue;
      const idx = (y * tamanho + x) * 4;
      rgba[idx] = fgR;
      rgba[idx + 1] = fgG;
      rgba[idx + 2] = fgB;
      rgba[idx + 3] = Math.round((acertos / (sub * sub)) * 255);
    }
  }

  return {
    buffer: converterRgbaParaBitmap(rgba, tamanho, tamanho, plataforma),
    rgba,
    largura: tamanho,
    altura: tamanho,
  };
}

function criarNativeImageDeBuffer(nativeImage, spec) {
  return nativeImage.createFromBitmap(spec.buffer, {
    width: spec.largura,
    height: spec.altura,
  });
}

function formatarTooltip({ tocando, titulo, artista }) {
  const tituloLimpo = typeof titulo === "string" ? titulo.trim() : "";
  const artistaLimpo = typeof artista === "string" ? artista.trim() : "";
  if (!tituloLimpo) return "Roquetify";
  const faixa = artistaLimpo ? `${tituloLimpo} · ${artistaLimpo}` : tituloLimpo;
  const sufixo = tocando ? "" : " (pausado)";
  const completo = `Roquetify — ${faixa}${sufixo}`;
  return completo.length > 120 ? `${completo.slice(0, 117)}...` : completo;
}

/**
 * Cria a bandeja do sistema com menu rapido 100% PT-BR (sem `role:` nativo do Chromium),
 * Taskbar Thumbnail Toolbar no Windows e barra de progresso na barra de tarefas.
 */
export function criarBandeja({ app, window: janelaInicial, aoSair, aoComando, electron: electronInjetado } = {}) {
  const api = electronInjetado ?? electron;
  const TrayCtor = api?.Tray;
  const MenuApi = api?.Menu;
  const nativeImage = api?.nativeImage;

  let janela = janelaInicial ?? null;
  let tray = null;
  let destruida = false;
  let ultimoTocandoThumbar = null;
  let ultimaJanelaThumbar = null;
  let ultimoEstado = {
    tocando: false,
    titulo: "",
    artista: "",
    posicaoSeg: null,
    duracaoSeg: null,
    progressoDownload: null,
  };

  let iconesThumbar = null;

  const mostrarJanela = () => {
    if (!janela || janela.isDestroyed?.()) return;
    if (janela.isMinimized?.()) janela.restore?.();
    janela.show?.();
    janela.focus?.();
  };

  const emitirComando = (comando) => {
    if (typeof aoComando === "function") {
      aoComando(comando);
      return;
    }
    if (!janela || janela.isDestroyed?.() || janela.webContents?.isDestroyed?.()) return;
    janela.webContents.send("roquetify:menu", comando);
  };

  const sair = () => {
    if (typeof aoSair === "function") {
      aoSair();
      return;
    }
    app?.quit?.();
  };

  const aplicarThumbar = (forcar = false) => {
    if (destruida || process.platform !== "win32") return;
    if (!janela || janela.isDestroyed?.() || typeof janela.setThumbarButtons !== "function") return;
    if (!iconesThumbar) return;

    const tocando = ultimoEstado.tocando === true;
    if (!forcar && ultimaJanelaThumbar === janela && ultimoTocandoThumbar === tocando) return;

    try {
      janela.setThumbarButtons([
        {
          tooltip: "Faixa anterior",
          icon: iconesThumbar.anterior,
          click: () => emitirComando("media-prev"),
        },
        {
          tooltip: tocando ? "Pausar" : "Tocar",
          icon: tocando ? iconesThumbar.pausar : iconesThumbar.tocar,
          click: () => emitirComando("media-toggle"),
        },
        {
          tooltip: "Próxima faixa",
          icon: iconesThumbar.proxima,
          click: () => emitirComando("media-next"),
        },
      ]);
      ultimaJanelaThumbar = janela;
      ultimoTocandoThumbar = tocando;
    } catch {
      // Janela ainda nao criada no shell ou plataforma sem suporte a thumbar.
    }
  };

  const aplicarProgressoTaskbar = () => {
    if (destruida) return;
    if (!janela || janela.isDestroyed?.() || typeof janela.setProgressBar !== "function") return;
    const { tocando, posicaoSeg, duracaoSeg, progressoDownload } = ultimoEstado;

    try {
      if (Number.isFinite(progressoDownload) && progressoDownload >= 0 && progressoDownload < 1) {
        janela.setProgressBar(clamp01(progressoDownload), { mode: "normal" });
        return;
      }
      if (
        Number.isFinite(duracaoSeg) &&
        duracaoSeg > 0 &&
        Number.isFinite(posicaoSeg) &&
        posicaoSeg >= 0
      ) {
        const fracao = clamp01(posicaoSeg / duracaoSeg);
        janela.setProgressBar(fracao, { mode: tocando ? "normal" : "paused" });
        return;
      }
      janela.setProgressBar(-1, { mode: "none" });
    } catch {
      // Nao interrompe o fluxo do player caso o SO rejeite a barra de progresso.
    }
  };

  let janelaComShow = null;
  let aoMostrarJanela = null;

  const vincularJanela = (novaJanela) => {
    if (janelaComShow && aoMostrarJanela) {
      try {
        janelaComShow.removeListener?.("show", aoMostrarJanela);
      } catch { /* segue */ }
    }
    janelaComShow = null;
    aoMostrarJanela = null;
    janela = novaJanela ?? null;
    ultimaJanelaThumbar = null;
    if (!janela || janela.isDestroyed?.()) return;
    if (typeof janela.once === "function") {
      aoMostrarJanela = () => {
        janelaComShow = null;
        aoMostrarJanela = null;
        aplicarThumbar(true);
        aplicarProgressoTaskbar();
      };
      janelaComShow = janela;
      janela.once("show", aoMostrarJanela);
    }
    aplicarThumbar(true);
  };

  if (nativeImage && typeof nativeImage.createFromBitmap === "function") {
    try {
      iconesThumbar = {
        anterior: criarNativeImageDeBuffer(nativeImage, gerarBufferIconeControle("anterior", 16)),
        tocar: criarNativeImageDeBuffer(nativeImage, gerarBufferIconeControle("tocar", 16)),
        pausar: criarNativeImageDeBuffer(nativeImage, gerarBufferIconeControle("pausar", 16)),
        proxima: criarNativeImageDeBuffer(nativeImage, gerarBufferIconeControle("proxima", 16)),
      };
    } catch {
      iconesThumbar = null;
    }
  }

  if (TrayCtor && MenuApi && typeof MenuApi.buildFromTemplate === "function" && nativeImage?.createFromBitmap) {
    try {
      const iconeBandeja = criarNativeImageDeBuffer(nativeImage, gerarBufferIconeBandeja(32));
      tray = new TrayCtor(iconeBandeja);
      tray.setToolTip("Roquetify");

      // Apenas `label` explicito em PT-BR — zero `role:` do Chromium para nao depender de `locales/*.pak`.
      const menuRapido = MenuApi.buildFromTemplate([
        { label: "Tocar / Pausar", click: () => emitirComando("media-toggle") },
        { label: "Próxima faixa", click: () => emitirComando("media-next") },
        { label: "Faixa anterior", click: () => emitirComando("media-prev") },
        { type: "separator" },
        { label: "Alternar Miniplayer", click: () => emitirComando("mini-player") },
        { label: "Mostrar janela", click: () => mostrarJanela() },
        { type: "separator" },
        { label: "Sair do Roquetify", click: () => sair() },
      ]);
      tray.setContextMenu(menuRapido);
      tray.on("click", () => mostrarJanela());
    } catch {
      tray = null;
    }
  }

  vincularJanela(janela);

  function atualizarEstado(estado = {}) {
    if (destruida) return;
    ultimoEstado = {
      tocando: estado.tocando === true,
      titulo: typeof estado.titulo === "string" ? estado.titulo : "",
      artista: typeof estado.artista === "string" ? estado.artista : "",
      posicaoSeg: Number.isFinite(estado.posicaoSeg) ? estado.posicaoSeg : null,
      duracaoSeg: Number.isFinite(estado.duracaoSeg) ? estado.duracaoSeg : null,
      progressoDownload: Number.isFinite(estado.progressoDownload) ? estado.progressoDownload : null,
    };

    if (tray && !tray.isDestroyed?.()) {
      try {
        tray.setToolTip(formatarTooltip(ultimoEstado));
      } catch {
        // segue
      }
    }

    aplicarThumbar(false);
    aplicarProgressoTaskbar();
  }

  function destruir() {
    if (destruida) return;
    destruida = true;
    if (janela && !janela.isDestroyed?.()) {
      try { janela.setProgressBar?.(-1, { mode: "none" }); } catch { /* segue */ }
      try {
        if (process.platform === "win32") janela.setThumbarButtons?.([]);
      } catch { /* segue */ }
    }
    if (tray && !tray.isDestroyed?.()) {
      try { tray.destroy(); } catch { /* segue */ }
    }
    tray = null;
    ultimaJanelaThumbar = null;
  }

  return {
    get ativa() {
      return !destruida && Boolean(tray && !tray.isDestroyed?.());
    },
    atualizarEstado,
    definirJanela: vincularJanela,
    destruir,
  };
}
