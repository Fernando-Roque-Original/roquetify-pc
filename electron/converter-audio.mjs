/**
 * language: JavaScript (ESM) — correr o ffmpeg de verdade, num temporario
 * file: electron/converter-audio.mjs
 *
 * ===========================================================================
 * PORQUE ESTE MODULO EXISTE, e o que ele NAO faz
 * ===========================================================================
 * *O operador:* ***«alguns downloads estao vindo em m4a e ai nao da pra escutar
 * as musicas baixadas se nao vir em mp3».***
 *
 * ***E os ficheiros estao PERFEITOS*** *— *o `ffprobe` leu `aac` e a duracao
 * certa nos dois `.m4a` do disco, sem um erro.* *O defeito esta' no **leitor
 * dele**, e a cura e' um ficheiro pior:*
 *
 *     m4a -> mp3 192k ... 3,25 MB -> 4,82 MB (+48%) · 2.a geracao de perda · 2,3 s
 *
 * ---------------------------------------------------------------------------
 * A REGRA NAO MORA AQUI — e o `sw.test.js` foi quem me obrigou a mudar
 * ---------------------------------------------------------------------------
 * *A 1a versao tinha o `normalizarFormato` neste ficheiro, e o `app.js` (o
 * RENDERER) importava-o daqui.*
 *
 * ***Mas este ficheiro importa `node:fs`, `node:child_process`, `node:os` e
 * `node:path`*** — *e o renderer nao pode importar nada disso.* *No browser
 * rebentava com «Cannot resolve module node:fs».*
 *
 * ***Logo a regra vive em `src/formato-de-audio.mjs`*** *(puro, zero imports),
 * *e este ficheiro **reexporta-a** para o `main` nao ter de saber de dois sitios.*
 *
 * ===========================================================================
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A REGRA vem do `src/` — *e e' reexportada aqui para quem ja' importa deste.*
// ***Um sitio so' a saber:*** *o `sw.test.js` vigia-o, e o renderer tambem o pode
// importar sem arrastar o `node:*`.
export {
  FORMATOS_DE_AUDIO,
  normalizarFormato,
  extensaoDoFormato,
  fraseDoFormato,
} from "../src/formato-de-audio.mjs";

import { normalizarFormato } from "../src/formato-de-audio.mjs";

/**
 * ***A linha de comando do `ffmpeg`, e a extensao da saida.***
 *
 * *O `{entrada}` e o `{saida}` sao marcadores* — *quem os substitui e'
 * `converterComFfmpeg`, que conhece os caminhos.*
 */
export function argumentosDoFfmpeg(formato) {
  const escolhido = normalizarFormato(formato);
  if (escolhido === "m4a") {
    // ***REMUX: `-c copy` nao toca no audio.*** *O ficheiro ja' esta' bom; so' o
    // indice se reescreve. *A qualidade fica **identica** a' da fonte.*
    return {
      extensao: "m4a",
      args: ["-y", "-loglevel", "error", "-i", "{entrada}", "-vn", "-c", "copy", "-movflags", "+faststart", "{saida}"],
    };
  }
  // ***TRANSCODIFICA: AAC -> MP3.*** *Perde qualidade (2.a geracao) — *e' o preco
  // de o ficheiro abrir em leitores antigos.* *192k e' o compromisso: abaixo
  // ouve-se o «swish» do mp3; acima o ficheiro cresce sem ganho, porque a fonte
  // ja' e' lossy.*
  return {
    extensao: "mp3",
    args: ["-y", "-loglevel", "error", "-i", "{entrada}", "-vn", "-c:a", "libmp3lame", "-b:a", "192k", "{saida}"],
  };
}

/**
 * ***Corre um comando e resolve com `{ ok, codigo, stderr }`.***
 *
 * *Existe como funcao de topo para o teste lhe poder passar um `run` falso* —
 * *e assim a conversao testa-se sem gastar segundos de CPU.*
 */
const MAX_STDERR_BYTES = 8192;
const TIMEOUT_FFMPEG_MS = 120_000;
const PROCESSOS_ATIVOS = new Set();

export function abortarConversoes() {
  for (const processo of PROCESSOS_ATIVOS) {
    try { processo.kill(); } catch { /* segue */ }
  }
  PROCESSOS_ATIVOS.clear();
}

export function correrComando(comando, args, { timeoutMs = TIMEOUT_FFMPEG_MS } = {}) {
  return new Promise((resolver) => {
    let stderr = "";
    let settled = false;
    let timer = null;
    let processo;

    const finalizar = (resultado) => {
      if (settled) return;
      settled = true;
      if (timer) { clearTimeout(timer); timer = null; }
      if (processo) PROCESSOS_ATIVOS.delete(processo);
      resolver(resultado);
    };

    try {
      processo = spawn(comando, args, { windowsHide: true });
    } catch (erro) {
      return finalizar({ ok: false, codigo: -1, stderr: String(erro?.message ?? erro) });
    }

    PROCESSOS_ATIVOS.add(processo);
    if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
      timer = setTimeout(() => {
        try { processo.kill(); } catch { /* segue */ }
        finalizar({ ok: false, codigo: -1, stderr: "Tempo limite da conversão excedido." });
      }, timeoutMs);
      timer.unref?.();
    }

    processo.stderr?.on("data", (pedaco) => {
      if (stderr.length < MAX_STDERR_BYTES) {
        stderr += pedaco.toString().slice(0, MAX_STDERR_BYTES - stderr.length);
      }
    });
    processo.once("error", (erro) => finalizar({ ok: false, codigo: -1, stderr: String(erro?.message ?? erro) }));
    processo.once("close", (codigo) => finalizar({ ok: codigo === 0, codigo, stderr: stderr.slice(0, 800) }));
  });
}

/**
 * ***Converte os bytes de uma faixa, e devolve os bytes convertidos.***
 *
 * *Devolve **sempre** um objecto — *nunca lanca:*
 *
 *     { ok: true,  bytes, extensao, conversao: "mp3" | "m4a" }
 *     { ok: false, motivo, bytes: OS ORIGINAIS }
 *
 * > ### ***Se o ffmpeg faltar ou falhar, os bytes ORIGINAIS voltam.***
 * > *Um download sem conversao e' util; *um download perdido nao e'.*
 *
 * @param {object} opcoes
 * @param {string} opcoes.ffmpeg        caminho do executavel (pode nao existir)
 * @param {Uint8Array|Buffer} opcoes.bytes
 * @param {string} opcoes.formato       «mp3» ou «m4a»
 * @param {Function} [opcoes.run]       injectavel — *o teste passa um falso*
 */
export async function converterComFfmpeg({ ffmpeg, bytes, formato, run = correrComando }) {
  const escolhido = normalizarFormato(formato);
  const original = Buffer.from(bytes ?? []);
  if (!original.length) return { ok: false, motivo: "Arquivo vazio.", bytes: original, extensao: escolhido };

  let pasta;
  try {
    pasta = await mkdtemp(join(tmpdir(), "roquetify-audio-"));
    const { args, extensao } = argumentosDoFfmpeg(escolhido);
    const entrada = join(pasta, "entrada.bin");
    const saida = join(pasta, `saida.${extensao}`);
    await writeFile(entrada, original);

    const resultado = await run(ffmpeg, args.map((a) => a.replace("{entrada}", entrada).replace("{saida}", saida)));
    if (!resultado.ok) {
      return {
        ok: false,
        // *o motivo vai para o aviso do app — *sem ele, «o arquivo ficou em m4a»
        // seria uma surpresa em vez de uma explicacao*
        motivo: `O ffmpeg não converteu: ${resultado.stderr?.trim() || `código ${resultado.codigo}`}`,
        bytes: original,
        extensao: escolhido,
      };
    }
    const convertido = await readFile(saida);
    if (!convertido?.length) {
      return { ok: false, motivo: "O ffmpeg não produziu arquivo.", bytes: original, extensao: escolhido };
    }
    return { ok: true, bytes: convertido, extensao, conversao: escolhido };
  } catch (erro) {
    return { ok: false, motivo: `Falha ao converter: ${erro?.message ?? erro}`, bytes: original, extensao: escolhido };
  } finally {
    // *o temporario sai **sempre** — mesmo quando a conversao falhou*
    if (pasta) await rm(pasta, { recursive: true, force: true }).catch(() => {});
  }
}
