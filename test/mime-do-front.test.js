import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// ---------------------------------------------------------------------------
// O SERVIDOR ENTREGAVA HTTP 200 COM O TIPO ERRADO
// ---------------------------------------------------------------------------
//
// `server.mjs` tem um mapa de extensao -> Content-Type usado para servir o
// front. `.mjs` NAO estava nesse mapa, entao caia no fallback
// "application/octet-stream". Medido, servidor em 127.0.0.1:4173:
//
//     /src/rank.mjs               application/octet-stream
//     /src/playback-contract.mjs  application/octet-stream
//     /src/app.js                 text/javascript; charset=utf-8
//
// E `src/app.js:11` faz `from "./playback-contract.mjs?v=71"`. O navegador
// recusa um modulo ES servido com MIME errado, e como `app.js` inteiro
// depende desse import, a pagina ficava com ZERO cards e cinco erros de
// console — o app nao abria.
//
// POR QUE NADA DISSO APARECIA ANTES:
//
//   - o validador HTTP passa, porque a resposta e HTTP 200 e os bytes estao
//     certos. Tipo errado nao e erro de transporte;
//   - a suite Node passa, porque o Node resolve `.mjs` pela EXTENSAO e nunca
//     consulta Content-Type;
//   - so a prova de navegador pega, porque so o navegador aplica a regra.
//
// Um servidor que responde 200 com o tipo errado nao esta funcionando — esta
// entregando. Por isso a guarda tem de morar aqui, junto do import que
// depende dela.

const server = readFileSync(fileURLToPath(new URL("../server.mjs", import.meta.url)), "utf8");
const app = readFileSync(fileURLToPath(new URL("../src/app.js", import.meta.url)), "utf8");

/** As extensoes que o front realmente importa/consome. */
function extensoesDoFront() {
  const vistas = new Set();
  for (const bruto of app.matchAll(/from\s+["']\.\/([^"']+)["']/g)) {
    const caminho = bruto[1].split("?")[0];
    const ponto = caminho.lastIndexOf(".");
    if (ponto > 0) vistas.add(caminho.slice(ponto));
  }
  return [...vistas];
}

test("toda extensao que o front importa tem Content-Type no mapa do servidor", () => {
  const importadas = extensoesDoFront();
  assert.ok(importadas.length > 0, "nao achei nenhum import relativo em src/app.js");
  const faltando = importadas.filter((ext) => !server.includes(`"${ext}":`));
  assert.deepEqual(
    faltando,
    [],
    `o servidor nao declara Content-Type para ${faltando.join(", ")} — o navegador recusa modulos servidos com o tipo errado`
  );
});

test(".mjs e servido como JavaScript, nunca como octet-stream", () => {
  // A linha exata que faltava. Sem ela, `/src/rank.mjs` e
  // `/src/playback-contract.mjs` chegavam como application/octet-stream e o
  // app nao carregava.
  assert.match(
    server,
    /"\.mjs":\s*"text\/javascript/,
    '`.mjs` tem de mapear para "text/javascript; charset=utf-8"'
  );
});
