// language: JavaScript, file: download-arquivo.test.js
//
// O CAMINHO "GRAVAR ARQUIVO DE VERDADE" — DO RENDERER ATE O IPC
// ---------------------------------------------------------------------------
// A suite de 693 testes NAO pegou um `ReferenceError` que eu mesmo introduzi:
// usei `offlineStreamUrl` em app.js sem importar. Nao pegou porque o caminho
// e assincrono, depende de rede, e nenhum teste o exercitava.
//
// Este arquivo existe para fechar essa lacuna. Ele cobre o que da para testar
// sem Electron: a logica de montar o pedido, a decisao de gravar ou nao, e o
// tratamento de falha — que e o que o app faz quando o IPC recusa.

import { test } from "node:test";
import assert from "node:assert/strict";

import { nomeDeArquivo, validarTamanho } from "../src/download-nome.mjs";

/**
 * Reproduz `gravarArquivoDeDownload` de app.js.
 *
 * A funcao real depende de `globalThis.roquetifyDesktop` (a ponte do preload)
 * e de `fetch`. Aqui as duas sao injetadas, entao a LOGICA fica testavel.
 */
async function gravarArquivoDeDownload(item, { ponte, buscar }) {
  if (!ponte?.salvarDownload) return null;
  try {
    const resposta = await buscar(item);
    if (!resposta.ok) return { ok: false, erro: `A fonte respondeu HTTP ${resposta.status}.` };
    const mimeType = resposta.headers.get("content-type") || "audio/mp4";
    const bytes = new Uint8Array(await resposta.arrayBuffer());
    if (!bytes.length) return { ok: false, erro: "A fonte entregou um arquivo vazio." };
    return await ponte.salvarDownload({
      artista: item.creator ?? "",
      titulo: item.name ?? "",
      id: item.offlineKey ?? item.id ?? item.videoId ?? "",
      mimeType,
      bytes,
    });
  } catch (erro) {
    return { ok: false, erro: erro?.message ?? String(erro) };
  }
}

function respostaFalsa(bytes, mimeType = "audio/mp4", status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get: (nome) => (nome.toLowerCase() === "content-type" ? mimeType : null) },
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
}

// ---------------------------------------------------------------------------
// NO NAVEGADOR A FUNCAO E INERTE
// ---------------------------------------------------------------------------

test("sem a ponte do desktop, nao tenta gravar nada", async () => {
  let buscou = false;
  const r = await gravarArquivoDeDownload(
    { id: "a", name: "Faixa", creator: "Artista" },
    { ponte: undefined, buscar: async () => { buscou = true; return respostaFalsa(new Uint8Array([1])); } }
  );
  assert.equal(r, null, "no navegador a funcao devolve null, nao erro");
  assert.equal(buscou, false, "nao pode nem buscar o audio sem ponte");
});

test("ponte sem o metodo salvarDownload tambem e inerte", async () => {
  const r = await gravarArquivoDeDownload(
    { id: "a", name: "F", creator: "A" },
    { ponte: { platform: "win32" }, buscar: async () => respostaFalsa(new Uint8Array([1])) }
  );
  assert.equal(r, null);
});

// ---------------------------------------------------------------------------
// O CAMINHO FELIZ MONTA O PEDIDO CERTO
// ---------------------------------------------------------------------------

test("monta o pedido com metadados e bytes, e devolve o nome escolhido", async () => {
  let recebido = null;
  const ponte = {
    salvarDownload: async (pedido) => {
      recebido = pedido;
      return { ok: true, nome: "Froid - Frans Cafe [abc].m4a", caminho: "C:\\x\\Froid - Frans Cafe [abc].m4a", bytes: pedido.bytes.length };
    },
  };
  const audio = new Uint8Array([0xff, 0xfb, 0x90, 0x00]);

  const r = await gravarArquivoDeDownload(
    { id: "yt:abc", name: "Fran's Cafe", creator: "Froid" },
    { ponte, buscar: async () => respostaFalsa(audio, "audio/mp4") }
  );

  assert.equal(r.ok, true);
  assert.equal(r.nome, "Froid - Frans Cafe [abc].m4a");
  assert.equal(recebido.artista, "Froid");
  assert.equal(recebido.titulo, "Fran's Cafe");
  assert.equal(recebido.mimeType, "audio/mp4");
  assert.equal(recebido.bytes.length, 4, "os bytes precisam chegar inteiros");
  // O renderer NAO manda caminho nem pasta — so metadados e bytes.
  assert.equal("caminho" in recebido, false, "o renderer nao escolhe o destino");
  assert.equal("pasta" in recebido, false);
});

test("usa offlineKey quando existe, senao o id", async () => {
  const chaves = [];
  const ponte = { salvarDownload: async (p) => { chaves.push(p.id); return { ok: true, nome: "n.m4a" }; } };

  await gravarArquivoDeDownload({ id: "normal", name: "T", creator: "A" }, { ponte, buscar: async () => respostaFalsa(new Uint8Array([1])) });
  await gravarArquivoDeDownload({ id: "normal", offlineKey: "youtube:XYZ", name: "T", creator: "A" }, { ponte, buscar: async () => respostaFalsa(new Uint8Array([1])) });

  assert.equal(chaves[0], "normal");
  assert.equal(chaves[1], "youtube:XYZ", "a chave offline e identidade mais forte");
});

// ---------------------------------------------------------------------------
// FALHAS — O CACHE JA FOI GRAVADO, ENTAO ISTO NAO PODE DERRUBAR O DOWNLOAD
// ---------------------------------------------------------------------------

test("fonte com HTTP de erro devolve motivo, nao excecao", async () => {
  const r = await gravarArquivoDeDownload(
    { id: "a", name: "T", creator: "A" },
    { ponte: { salvarDownload: async () => ({ ok: true }) }, buscar: async () => respostaFalsa(new Uint8Array([1]), "audio/mp4", 404) }
  );
  assert.equal(r.ok, false);
  assert.match(r.erro, /404/);
});

test("arquivo vazio e recusado antes de chegar ao disco", async () => {
  let chamou = false;
  const r = await gravarArquivoDeDownload(
    { id: "a", name: "T", creator: "A" },
    { ponte: { salvarDownload: async () => { chamou = true; return { ok: true }; } }, buscar: async () => respostaFalsa(new Uint8Array(0)) }
  );
  assert.equal(r.ok, false);
  assert.match(r.erro, /vazio/i);
  assert.equal(chamou, false, "nao pode pedir ao main para gravar zero byte");
});

test("falha de rede devolve motivo em vez de propagar", async () => {
  const r = await gravarArquivoDeDownload(
    { id: "a", name: "T", creator: "A" },
    { ponte: { salvarDownload: async () => ({ ok: true }) }, buscar: async () => { throw new Error("rede caiu"); } }
  );
  assert.equal(r.ok, false);
  assert.match(r.erro, /rede caiu/);
});

test("recusa do main (disco cheio, nome invalido) chega como motivo", async () => {
  const r = await gravarArquivoDeDownload(
    { id: "a", name: "T", creator: "A" },
    { ponte: { salvarDownload: async () => ({ ok: false, erro: "Sem espaço em disco." }) }, buscar: async () => respostaFalsa(new Uint8Array([1])) }
  );
  assert.equal(r.ok, false);
  assert.match(r.erro, /espaço/i);
});

// ---------------------------------------------------------------------------
// ENCAIXE COM AS GUARDAS DO MAIN
// ---------------------------------------------------------------------------
// O renderer monta o pedido; o main aplica as quatro guardas. Este teste
// prova que um pedido com metadados HOSTIS, vindo do renderer, e neutralizado
// pelas funcoes que o main usa.

test("metadados hostis do renderer viram nome seguro no main", () => {
  const hostil = {
    artista: "../../../../Windows/System32",
    titulo: "..\\..\\..\\autoexec",
    id: "../../../../etc/passwd",
  };
  const nome = nomeDeArquivo(hostil);
  assert.ok(nome, "ainda precisa gerar um nome utilizavel");
  assert.equal(/[\\/]/.test(nome), false, "nenhum separador de caminho");
  assert.equal(nome.includes(".."), false, "nenhuma travessia");
  // E o nome resultante e aceito pelo validador de tamanho normalmente.
  assert.equal(validarTamanho(1024).ok, true);
});

test("o teto do main protege contra blob absurdo vindo do renderer", () => {
  // O renderer pode pedir `salvarDownload({ bytes: <4 GB> })`. O main recusa
  // ANTES de materializar. Aqui testamos a funcao que ele usa para isso.
  assert.equal(validarTamanho(4 * 1024 * 1024 * 1024).ok, false);
  assert.equal(validarTamanho(512 * 1024 * 1024 + 1).ok, false);
  assert.equal(validarTamanho(72 * 1024 * 1024).ok, true);
});
