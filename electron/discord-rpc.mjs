// JavaScript/Node.js — cliente Discord Rich Presence (IPC local) 100% zero-dep via node:net.
import net from "node:net";
import { randomUUID } from "node:crypto";
import { join } from "node:path";

export const OP_HANDSHAKE = 0;
export const OP_FRAME = 1;
export const OP_CLOSE = 2;
export const OP_PING = 3;
export const OP_PONG = 4;

const CLIENT_ID_PADRAO = "1304921847362519040";
const MAX_FRAME_BYTES = 1024 * 1024;
const BACKOFF_INICIAL_MS = 5_000;
const BACKOFF_MAXIMO_MS = 60_000;
const TIMEOUT_CONEXAO_SLOT_MS = 1_800;

/**
 * Codifica um frame do protocolo binario Discord IPC:
 * `[opcode: UInt32LE, length: UInt32LE] + UTF-8 JSON`.
 */
export function codificarFrame(opcode, payload) {
  const corpo = Buffer.from(JSON.stringify(payload), "utf8");
  const frame = Buffer.allocUnsafe(8 + corpo.length);
  frame.writeUInt32LE(opcode >>> 0, 0);
  frame.writeUInt32LE(corpo.length >>> 0, 4);
  corpo.copy(frame, 8);
  return frame;
}

/**
 * Decodifica todos os frames completos de um buffer acumulado e devolve o restante parcial.
 */
export function decodificarFrames(buffer) {
  const frames = [];
  let offset = 0;

  while (buffer.length - offset >= 8) {
    const opcode = buffer.readUInt32LE(offset);
    const tamanho = buffer.readUInt32LE(offset + 4);
    if (tamanho > MAX_FRAME_BYTES) {
      return { frames, restante: Buffer.alloc(0), invalido: true };
    }
    if (buffer.length - offset < 8 + tamanho) break;

    const jsonBruto = buffer.subarray(offset + 8, offset + 8 + tamanho).toString("utf8");
    offset += 8 + tamanho;
    try {
      frames.push({ opcode, payload: JSON.parse(jsonBruto) });
    } catch {
      frames.push({ opcode, payload: null });
    }
  }

  return {
    frames,
    restante: offset === 0 ? buffer : buffer.subarray(offset),
    invalido: false,
  };
}

/**
 * Lista os caminhos candidatos de IPC do Discord (slots 0..9).
 */
export function listarCaminhosIpc(plataforma = process.platform, env = process.env) {
  if (plataforma === "win32") {
    const pipes = [];
    for (let i = 0; i < 10; i += 1) {
      pipes.push(`\\\\?\\pipe\\discord-ipc-${i}`);
    }
    return pipes;
  }

  const base = env.XDG_RUNTIME_DIR || env.TMPDIR || env.TMP || env.TEMP || "/tmp";
  const subpastas = ["", "app/com.discordapp.Discord", "snap.discord"];
  const caminhos = [];
  for (const sub of subpastas) {
    const dir = sub ? join(base, sub) : base;
    for (let i = 0; i < 10; i += 1) {
      caminhos.push(join(dir, `discord-ipc-${i}`));
    }
  }
  return caminhos;
}

function ajustarTextoDiscord(texto) {
  if (typeof texto !== "string") return undefined;
  const limpo = texto.trim();
  if (!limpo) return undefined;
  if (limpo.length === 1) return `${limpo} `;
  return limpo.length > 128 ? `${limpo.slice(0, 125)}...` : limpo;
}

/**
 * Monta o objeto `activity` do comando `SET_ACTIVITY`, ou `null` quando pausado/sem faixa.
 */
export function montarAtividade(estado, agoraMs = Date.now()) {
  if (!estado || estado.tocando !== true) return null;
  const details = ajustarTextoDiscord(estado.titulo);
  if (!details) return null;

  const activity = {
    details,
    assets: {
      large_text: "Roquetify",
    },
    instance: false,
  };

  const state = ajustarTextoDiscord(estado.artista);
  if (state) activity.state = state;

  if (Number.isFinite(estado.posicaoSeg) && estado.posicaoSeg >= 0) {
    const start = Math.floor((agoraMs - estado.posicaoSeg * 1000) / 1000);
    const timestamps = { start };
    if (Number.isFinite(estado.duracaoSeg) && estado.duracaoSeg > 0 && estado.duracaoSeg >= estado.posicaoSeg) {
      timestamps.end = Math.floor((agoraMs + (estado.duracaoSeg - estado.posicaoSeg) * 1000) / 1000);
    }
    activity.timestamps = timestamps;
  }

  return activity;
}

/**
 * Cria um cliente Discord Rich Presence silencioso e resiliente.
 * Nunca lanca excecao nem polui stderr quando o Discord nao estiver aberto.
 */
export function criarDiscordRpc({ clientId, conectarImpl, caminhosImpl } = {}) {
  const idAplicacao = String(clientId || process.env.ROQUETIFY_DISCORD_CLIENT_ID || CLIENT_ID_PADRAO).trim();
  const conectar = typeof conectarImpl === "function" ? conectarImpl : (caminho) => net.createConnection(caminho);
  const listarCaminhos = typeof caminhosImpl === "function" ? caminhosImpl : () => listarCaminhosIpc();

  let ativo = false;
  let destruido = false;
  let conectado = false;
  let pronto = false;
  let conectando = false;
  let socket = null;
  let timerReconexao = null;
  let timerSlotAtual = null;
  let tentativaAtual = null;
  let timerHandshake = null;
  let geracao = 0;
  let backoffMs = BACKOFF_INICIAL_MS;
  let bufferLeitura = Buffer.alloc(0);
  let ultimoEstado = null;
  let ultimoEnvio = null;

  function cancelarReconexao() {
    if (timerReconexao) {
      clearTimeout(timerReconexao);
      timerReconexao = null;
    }
  }

  function cancelarTentativa() {
    if (timerSlotAtual) {
      clearTimeout(timerSlotAtual);
      timerSlotAtual = null;
    }
    if (tentativaAtual) {
      const t = tentativaAtual;
      tentativaAtual = null;
      try {
        t.removeAllListeners();
        t.on("error", () => {});
        t.destroy();
      } catch { /* segue */ }
    }
  }

  function cancelarTimerHandshake() {
    if (timerHandshake) {
      clearTimeout(timerHandshake);
      timerHandshake = null;
    }
  }

  function agendarReconexao() {
    if (destruido || !ativo || conectado || conectando || timerReconexao) return;
    const atraso = backoffMs;
    backoffMs = Math.min(BACKOFF_MAXIMO_MS, backoffMs * 2);
    timerReconexao = setTimeout(() => {
      timerReconexao = null;
      if (!destruido && ativo) iniciarConexao();
    }, atraso);
    timerReconexao.unref?.();
  }

  function escreverFrame(opcode, payload) {
    if (!socket || socket.destroyed) return false;
    try {
      socket.write(codificarFrame(opcode, payload));
      return true;
    } catch {
      return false;
    }
  }

  function enviarSetActivity(activity) {
    if (!pronto || !conectado || !socket || socket.destroyed) return false;
    return escreverFrame(OP_FRAME, {
      cmd: "SET_ACTIVITY",
      args: {
        pid: process.pid,
        activity,
      },
      nonce: randomUUID(),
    });
  }

  function sincronizarAtividade(forcar = false) {
    if (destruido || !pronto || !conectado) return;
    const activity = ativo ? montarAtividade(ultimoEstado) : null;

    if (!activity) {
      if (forcar || ultimoEnvio !== null) {
        if (enviarSetActivity(null)) ultimoEnvio = null;
      }
      return;
    }

    const chave = `${activity.details}|${activity.state ?? ""}|${activity.timestamps?.end ? "end" : "noend"}`;
    const startAtual = activity.timestamps?.start ?? null;
    const mesmoConteudo = ultimoEnvio && ultimoEnvio.chave === chave;
    const mesmoInicio =
      ultimoEnvio &&
      ((startAtual === null && ultimoEnvio.start === null) ||
        (startAtual !== null && ultimoEnvio.start !== null && Math.abs(startAtual - ultimoEnvio.start) <= 3));

    if (!forcar && mesmoConteudo && mesmoInicio) return;

    if (enviarSetActivity(activity)) {
      ultimoEnvio = { chave, start: startAtual };
    }
  }

  function fecharSocket({ limparAntes = false } = {}) {
    cancelarTimerHandshake();
    const s = socket;
    socket = null;
    conectado = false;
    pronto = false;
    bufferLeitura = Buffer.alloc(0);

    if (!s) return;
    try {
      if (limparAntes && !s.destroyed) {
        s.write(
          codificarFrame(OP_FRAME, {
            cmd: "SET_ACTIVITY",
            args: { pid: process.pid, activity: null },
            nonce: randomUUID(),
          })
        );
      }
    } catch {
      // segue
    }
    try {
      s.removeAllListeners();
      s.on("error", () => {});
      if (limparAntes) s.end();
      else s.destroy();
    } catch {
      // segue
    }
  }

  function vincularSocketConectado(s) {
    socket = s;
    conectado = true;
    pronto = false;
    conectando = false;
    bufferLeitura = Buffer.alloc(0);

    s.on("data", (chunk) => {
      if (destruido || socket !== s) return;
      bufferLeitura = bufferLeitura.length === 0 ? Buffer.from(chunk) : Buffer.concat([bufferLeitura, chunk]);
      const { frames, restante, invalido } = decodificarFrames(bufferLeitura);
      bufferLeitura = restante;
      if (invalido) {
        fecharSocket();
        agendarReconexao();
        return;
      }

      for (const frame of frames) {
        if (frame.opcode === OP_PING) {
          escreverFrame(OP_PONG, frame.payload ?? {});
        } else if (frame.opcode === OP_CLOSE) {
          fecharSocket();
          agendarReconexao();
          return;
        } else if (frame.opcode === OP_FRAME && frame.payload?.evt === "READY") {
          cancelarTimerHandshake();
          pronto = true;
          backoffMs = BACKOFF_INICIAL_MS;
          ultimoEnvio = null;
          sincronizarAtividade(true);
        }
      }
    });

    const aoPerderConexao = () => {
      if (socket !== s) return;
      fecharSocket();
      agendarReconexao();
    };

    s.on("error", aoPerderConexao);
    s.on("close", aoPerderConexao);
    s.on("end", aoPerderConexao);

    escreverFrame(OP_HANDSHAKE, { v: 1, client_id: idAplicacao });

    cancelarTimerHandshake();
    timerHandshake = setTimeout(() => {
      timerHandshake = null;
      if (socket === s && !pronto) {
        fecharSocket();
        agendarReconexao();
      }
    }, 5_000);
    timerHandshake.unref?.();
  }

  function tentarProximoSlot(caminhos, indice, gen = geracao) {
    if (destruido || !ativo || gen !== geracao) {
      if (gen === geracao) conectando = false;
      return;
    }
    if (indice >= caminhos.length) {
      conectando = false;
      agendarReconexao();
      return;
    }

    let resolvido = false;
    let tentativa;
    try {
      tentativa = conectar(caminhos[indice]);
    } catch {
      tentarProximoSlot(caminhos, indice + 1, gen);
      return;
    }
    tentativaAtual = tentativa;

    const timerSlot = setTimeout(() => {
      if (resolvido) return;
      resolvido = true;
      if (timerSlotAtual === timerSlot) timerSlotAtual = null;
      if (tentativaAtual === tentativa) tentativaAtual = null;
      try {
        tentativa.removeAllListeners();
        tentativa.on("error", () => {});
        tentativa.destroy();
      } catch { /* segue */ }
      if (gen === geracao) tentarProximoSlot(caminhos, indice + 1, gen);
    }, TIMEOUT_CONEXAO_SLOT_MS);
    timerSlot.unref?.();
    timerSlotAtual = timerSlot;

    const aoFalharSlot = () => {
      if (resolvido) return;
      resolvido = true;
      clearTimeout(timerSlot);
      if (timerSlotAtual === timerSlot) timerSlotAtual = null;
      if (tentativaAtual === tentativa) tentativaAtual = null;
      try {
        tentativa.removeAllListeners();
        tentativa.on("error", () => {});
        tentativa.destroy();
      } catch { /* segue */ }
      if (gen === geracao) tentarProximoSlot(caminhos, indice + 1, gen);
    };

    tentativa.once("error", aoFalharSlot);
    tentativa.once("connect", () => {
      if (resolvido) return;
      resolvido = true;
      clearTimeout(timerSlot);
      if (timerSlotAtual === timerSlot) timerSlotAtual = null;
      if (tentativaAtual === tentativa) tentativaAtual = null;
      tentativa.removeListener("error", aoFalharSlot);
      if (destruido || !ativo || gen !== geracao) {
        try {
          tentativa.on("error", () => {});
          tentativa.destroy();
        } catch { /* segue */ }
        if (gen === geracao) conectando = false;
        return;
      }
      if (socket) fecharSocket();
      vincularSocketConectado(tentativa);
    });
  }

  function iniciarConexao() {
    if (destruido || !ativo || conectado || conectando) return;
    cancelarReconexao();
    conectando = true;
    const gen = geracao;
    const caminhos = listarCaminhos();
    tentarProximoSlot(caminhos, 0, gen);
  }

  function definirAtivo(habilitado) {
    if (destruido) return;
    const proximo = habilitado === true;
    if (proximo === ativo) return;
    ativo = proximo;

    if (!ativo) {
      geracao += 1;
      cancelarReconexao();
      cancelarTentativa();
      conectando = false;
      ultimoEnvio = null;
      fecharSocket({ limparAntes: pronto && conectado });
      return;
    }

    backoffMs = BACKOFF_INICIAL_MS;
    iniciarConexao();
  }

  function atualizar(estado) {
    if (destruido) return;
    ultimoEstado = estado && typeof estado === "object" ? { ...estado } : null;
    if (!ativo) return;
    if (pronto && conectado) {
      sincronizarAtividade(false);
    } else if (!conectando && !timerReconexao) {
      iniciarConexao();
    }
  }

  function destruir() {
    if (destruido) return;
    destruido = true;
    ativo = false;
    geracao += 1;
    conectando = false;
    cancelarReconexao();
    cancelarTentativa();
    ultimoEnvio = null;
    fecharSocket({ limparAntes: pronto && conectado });
  }

  return {
    get ativo() {
      return ativo && !destruido;
    },
    get conectado() {
      return pronto && conectado && !destruido;
    },
    definirAtivo,
    atualizar,
    destruir,
  };
}
