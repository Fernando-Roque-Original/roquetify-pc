import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const raiz = new URL("../", import.meta.url);
const origem = "https://roquetify.test/";
const fonte = await readFile(new URL("sw.js", raiz), "utf8");

function carregarSw(codigo = fonte, nomes = []) {
  const eventos = new Map();
  const removidos = [];
  const contexto = {
    URL,
    console,
    self: {
      location: { origin: new URL(origem).origin },
      addEventListener: (nome, handler) => eventos.set(nome, handler),
      clients: { claim: async () => {} }
    },
    caches: {
      keys: async () => nomes,
      delete: async (nome) => { removidos.push(nome); return true; }
    }
  };
  vm.runInNewContext(`${codigo}\nglobalThis.estadoSw = { CACHE, SHELL };`, contexto);
  return { ...contexto.estadoSw, eventos, removidos };
}

// Percorre os arquivos reais usados pelo HTML, inclusive imports transitivos.
// A query faz parte da chave CacheStorage e precisa coincidir integralmente.
async function recursosDaPagina(html) {
  const pendentes = [...html.matchAll(/(?:src|href)=["']([^"']+)["']/g)]
    .map((match) => new URL(match[1], origem))
    .filter((url) => url.origin === new URL(origem).origin && /\.(?:css|m?js)$/.test(url.pathname));
  const recursos = new Set();
  while (pendentes.length) {
    const url = pendentes.pop();
    if (recursos.has(url.href)) continue;
    recursos.add(url.href);
    if (!/\.m?js$/.test(url.pathname)) continue;
    const codigo = await readFile(new URL(`.${url.pathname}`, raiz), "utf8");
    for (const match of codigo.matchAll(/\b(?:from\s*|import\s*(?:\(\s*)?)(["'])(\.[^"']+)["']/g)) {
      pendentes.push(new URL(match[2], url));
    }
  }
  return [...recursos].sort();
}

function compararShell(shell, recursos) {
  const precache = shell.map((item) => new URL(item, origem))
    .filter((url) => /\.(?:css|m?js)$/.test(url.pathname))
    .map((url) => url.href).sort();
  assert.deepEqual(precache, recursos, "o pre-cache precisa conter exatamente as URLs usadas pelo HTML e seus imports");
}

test("pre-cache acompanha as URLs reais do HTML e todos os imports", async () => {
  const html = await readFile(new URL("index.html", raiz), "utf8");
  compararShell([...carregarSw().SHELL], await recursosDaPagina(html));
});

test("regressão detecta versão divergente sem alterar os arquivos do app", async () => {
  const html = await readFile(new URL("index.html", raiz), "utf8");
  const recursos = await recursosDaPagina(html);
  const shellErrado = [...carregarSw().SHELL].map((url) => url.includes("styles.css") ? `${url}&regressao=1` : url);
  assert.throws(() => compararShell(shellErrado, recursos), /pre-cache precisa conter/);
});

test("a identidade do cache muda automaticamente quando a lista de recursos muda", () => {
  const original = carregarSw();
  const alterado = carregarSw(fonte.replace(/\.\/styles\.css\?v=[^"']+/, "./styles.css?v=regressao"));
  assert.notEqual(original.CACHE, alterado.CACHE);
  assert.equal(original.CACHE, carregarSw().CACHE, "mesma lista precisa produzir a mesma chave");
});

test("ativação remove apenas shells antigos e preserva áudio e outros caches", async () => {
  const atual = carregarSw().CACHE;
  const sw = carregarSw(fonte, [atual, "roquetify-shell-v10", "roquetify-audio-v1", "outra-aplicacao"]);
  let conclusao;
  sw.eventos.get("activate")({ waitUntil: (promise) => { conclusao = promise; } });
  await conclusao;
  assert.deepEqual(sw.removidos, ["roquetify-shell-v10"]);
});

test("consultas e streaming da API ficam fora do cache automático do shell", () => {
  const sw = carregarSw();
  for (const pathname of ["/api/search?q=teste", "/api/audio/youtube/video-id", "/api/providers"]) {
    let interceptado = false;
    sw.eventos.get("fetch")({
      request: { method: "GET", url: new URL(pathname, origem).href },
      respondWith: () => { interceptado = true; }
    });
    assert.equal(interceptado, false, `${pathname} não deve usar o cache do shell`);
  }
});
