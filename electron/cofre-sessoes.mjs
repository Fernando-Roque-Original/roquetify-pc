// JavaScript/Electron 38+/Windows x64 — cofre local da chave de sessao (DPAPI via safeStorage).
import * as electronMod from "electron";
import { randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const electron = electronMod.app || electronMod.safeStorage ? electronMod : (electronMod.default ?? electronMod);

export const ARQUIVO_CHAVE_DPAPI = "session-key.dpapi";
export const ARQUIVO_CHAVE_FALLBACK = "session-key.key";

const CHAVE_HEX_RE = /^[a-f0-9]{64}$/i;

function gerarChaveHex() {
  return randomBytes(32).toString("hex");
}

function chaveValida(valor) {
  if (typeof valor !== "string") return null;
  const limpa = valor.trim();
  return CHAVE_HEX_RE.test(limpa) ? limpa.toLowerCase() : null;
}

function escreverArquivoRestrito(diretorio, caminho, conteudo) {
  mkdirSync(diretorio, { recursive: true });
  writeFileSync(caminho, conteudo, { mode: 0o600 });
  try {
    chmodSync(caminho, 0o600);
  } catch {
    // Em sistemas sem suporte a chmod POSIX (ex.: ACL NTFS no Windows), a gravacao segue valida.
  }
}

function lerChaveFallback(caminhoFallback) {
  try {
    if (!existsSync(caminhoFallback)) return null;
    return chaveValida(readFileSync(caminhoFallback, "utf8"));
  } catch {
    return null;
  }
}

/**
 * Le ou cria uma chave aleatoria de 32 bytes (64 chars hex) para proteger sessoes locais.
 * Usa DPAPI/keyring do sistema via Electron `safeStorage` quando disponivel, com fallback
 * seguro em arquivo `0o600` quando a cifragem do SO estiver indisponivel.
 */
export function obterOuCriarChaveDeSessao(opcoes = {}) {
  const userDataDir = typeof opcoes.userDataDir === "string" && opcoes.userDataDir.trim()
    ? opcoes.userDataDir.trim()
    : (electron.app?.getPath?.("userData") ?? "");
  const safeStorage = opcoes.safeStorage !== undefined
    ? opcoes.safeStorage
    : (electron.safeStorage ?? null);

  if (!userDataDir) {
    return gerarChaveHex();
  }

  const caminhoDpapi = join(userDataDir, ARQUIVO_CHAVE_DPAPI);
  const caminhoFallback = join(userDataDir, ARQUIVO_CHAVE_FALLBACK);

  let cifragemDisponivel = false;
  try {
    cifragemDisponivel = Boolean(
      safeStorage &&
      typeof safeStorage.isEncryptionAvailable === "function" &&
      safeStorage.isEncryptionAvailable() === true &&
      typeof safeStorage.encryptString === "function" &&
      typeof safeStorage.decryptString === "function"
    );
  } catch {
    cifragemDisponivel = false;
  }

  if (cifragemDisponivel) {
    try {
      if (existsSync(caminhoDpapi)) {
        const cifrado = readFileSync(caminhoDpapi);
        if (cifrado.length > 0) {
          const decifrada = chaveValida(safeStorage.decryptString(cifrado));
          if (decifrada) return decifrada;
        }
      }
    } catch {
      // Bloco corrompido ou cifrado sob outra conta: regenera abaixo sem derrubar o app.
    }

    const migrada = lerChaveFallback(caminhoFallback);
    const chave = migrada ?? gerarChaveHex();
    try {
      const cifrado = safeStorage.encryptString(chave);
      escreverArquivoRestrito(userDataDir, caminhoDpapi, cifrado);
      if (migrada) {
        try { unlinkSync(caminhoFallback); } catch { /* segue */ }
      }
      return chave;
    } catch {
      // Se o DPAPI falhar no instante da gravacao, cai para o fallback 0o600 abaixo.
    }
  }

  const existenteFallback = lerChaveFallback(caminhoFallback);
  if (existenteFallback) {
    try { chmodSync(caminhoFallback, 0o600); } catch { /* segue */ }
    return existenteFallback;
  }

  const novaChave = gerarChaveHex();
  try {
    escreverArquivoRestrito(userDataDir, caminhoFallback, `${novaChave}\n`);
  } catch {
    // Em disco somente leitura, devolve chave efemera de sessao para o servidor continuar abrindo.
  }
  return novaChave;
}
