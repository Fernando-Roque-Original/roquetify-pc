/**
 * Testes de contrato do PKCE do Spotify.
 *
 * POR QUE ESTES TESTES EXISTEM
 *
 * O fluxo PKCE deste projeto estava QUEBRADO e ninguém percebeu, porque o
 * defeito não fazia barulho. O código era:
 *
 *     getAuthorizationURLWithPKCE(options = {}) {          // sync
 *       const codeChallenge = SpotifyAPI.generateCodeChallenge(v);  // async!
 *       ...
 *       code_challenge: codeChallenge                      // "[object Promise]"
 *     }
 *
 * `generateCodeChallenge` devolve Promise; sem `await`, o que ia para a URL
 * do Spotify era a STRING "[object Promise]". Nenhum erro local, nenhum
 * aviso: a URL era gerada, parecia certa, e o Spotify só recusaria depois,
 * ao trocar o código por token, com uma mensagem que não menciona o
 * `code_challenge`. E o arquivo nem carregava, porque exportava em
 * CommonJS num pacote `"type": "module"`.
 *
 * Estes testes travam as DUAS coisas: que o desafio é o SHA-256 correto do
 * verifier, e que ele NUNCA é uma string tipo "[object Promise]".
 *
 * O valor esperado é calculado AQUI, com o `node:crypto`, de forma
 * independente do código sob teste. Se eu usasse a própria função do módulo
 * como referência, o teste passaria mesmo com a implementação errada.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import SpotifyAPI from "../src/spotify-api.js";

/** SHA-256 em base64url, calculado de forma independente. */
function sha256Base64Url(texto) {
  return createHash("sha256").update(texto, "ascii").digest("base64url");
}

function novaInstancia() {
  return new SpotifyAPI({
    clientId: "cliente-de-teste",
    redirectUri: "http://127.0.0.1:4173/callback"
  });
}

// ---------- o modulo carrega como ESM ----------

test("o modulo exporta a classe (era CommonJS num pacote type:module)", () => {
  assert.equal(typeof SpotifyAPI, "function");
  const instancia = novaInstancia();
  assert.ok(instancia instanceof SpotifyAPI);
});

// ---------- o defeito historico, travado ----------

test("code_challenge NAO pode ser a string de uma Promise nao resolvida", () => {
  const { url } = novaInstancia().getAuthorizationURLWithPKCE({});
  // Este e o defeito exato que existia. Se voltar, este teste cai.
  assert.equal(url.includes("[object Promise]"), false);
  assert.equal(url.includes("object"), false);
  const desafio = new URL(url).searchParams.get("code_challenge");
  assert.notEqual(desafio, "[object Promise]");
  assert.ok(desafio, "o code_challenge veio vazio");
});

test("o metodo continua SINCRONO e devolve a URL pronta", () => {
  const resultado = novaInstancia().getAuthorizationURLWithPKCE({});
  // Se alguem tornar o metodo `async` sem avisar, isto cai — e e bom que
  // caia: mudar a assinatura quebra quem chama, e foi um `await` esquecido
  // que originou o defeito.
  assert.equal(typeof resultado?.then, "undefined", "virou Promise sem aviso");
  assert.equal(typeof resultado.url, "string");
  assert.equal(typeof resultado.codeVerifier, "string");
});

// ---------- a matematica esta certa ----------

test("code_challenge e o SHA-256 base64url do code_verifier", () => {
  const { url, codeVerifier } = novaInstancia().getAuthorizationURLWithPKCE({});
  const desafio = new URL(url).searchParams.get("code_challenge");
  assert.equal(desafio, sha256Base64Url(codeVerifier));
});

test("codeChallengeSync bate com o mesmo calculo independente", () => {
  for (const verifier of ["a".repeat(43), "abc123XYZ", "verifier-com-128-" + "z".repeat(112)]) {
    assert.equal(SpotifyAPI.codeChallengeSync(verifier), sha256Base64Url(verifier));
  }
});

test("generateCodeChallenge (assincrono) bate com o calculo independente", async () => {
  const verifier = SpotifyAPI.generateCodeVerifier();
  assert.equal(await SpotifyAPI.generateCodeChallenge(verifier), sha256Base64Url(verifier));
});

test("o base64url esta no formato do RFC 7636 (43 chars, sem + / =)", () => {
  const { url } = novaInstancia().getAuthorizationURLWithPKCE({});
  const desafio = new URL(url).searchParams.get("code_challenge");
  assert.match(desafio, /^[A-Za-z0-9_-]{43}$/);
  assert.equal(desafio.includes("+"), false);
  assert.equal(desafio.includes("/"), false);
  assert.equal(desafio.includes("="), false);
});

// ---------- a URL de autorizacao esta completa ----------

test("a URL aponta para o authorize do Spotify com os parametros exigidos", () => {
  const { url } = novaInstancia().getAuthorizationURLWithPKCE({
    scope: ["user-read-private", "playlist-read-private"],
    state: "estado-anti-csrf"
  });
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, "https://accounts.spotify.com/authorize");
  assert.equal(u.searchParams.get("client_id"), "cliente-de-teste");
  assert.equal(u.searchParams.get("response_type"), "code");
  assert.equal(u.searchParams.get("redirect_uri"), "http://127.0.0.1:4173/callback");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  assert.equal(u.searchParams.get("state"), "estado-anti-csrf");
  assert.equal(u.searchParams.get("scope"), "user-read-private playlist-read-private");
});

test("o fluxo sem PKCE nao manda code_challenge", () => {
  const { url } = novaInstancia().getAuthorizationURL({ scope: ["user-read-private"] });
  const u = new URL(url);
  assert.equal(u.searchParams.get("code_challenge"), null);
  assert.equal(u.searchParams.get("code_challenge_method"), null);
});

test("redirectUri ausente falha alto, em vez de gerar URL invalida", () => {
  const semRedirect = new SpotifyAPI({ clientId: "x" });
  assert.throws(() => semRedirect.getAuthorizationURLWithPKCE({}), /redirectUri/);
  assert.throws(() => semRedirect.getAuthorizationURL({}), /redirectUri/);
});

test("clientId ausente falha no construtor", () => {
  assert.throws(() => new SpotifyAPI({}), /clientId/);
});

// ---------- o verifier respeita o RFC 7636 ----------

test("code_verifier fica sempre entre 43 e 128 caracteres", () => {
  // O limite superior ERA IGNORADO: generateCodeVerifier(200) devolvia 200.
  // O Spotify recusa isso na troca do token, sem dizer que o problema e o
  // tamanho — por isso o limite e travado aqui.
  for (const pedido of [1, 42, 43, 64, 128, 129, 200, 10000]) {
    const v = SpotifyAPI.generateCodeVerifier(pedido);
    assert.ok(v.length >= 43 && v.length <= 128, `pedido ${pedido} -> ${v.length} chars`);
  }
});

test("code_verifier usa so caracteres nao reservados do RFC 7636", () => {
  for (let i = 0; i < 20; i += 1) {
    assert.match(SpotifyAPI.generateCodeVerifier(), /^[A-Za-z0-9]+$/);
  }
});

test("o padrao e 128 caracteres", () => {
  assert.equal(SpotifyAPI.generateCodeVerifier().length, 128);
});

test("cada chamada gera um verifier diferente", () => {
  const vistos = new Set();
  for (let i = 0; i < 50; i += 1) vistos.add(SpotifyAPI.generateCodeVerifier());
  assert.equal(vistos.size, 50, "houve repeticao — o gerador nao e aleatorio o bastante");
});
