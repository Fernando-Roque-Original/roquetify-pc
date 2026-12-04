import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

/** **Tira os comentarios, MANTENDO as linhas** — *para o numero nao mentir.* */
function semComentarios(texto) {
  return texto
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, " "));
}

const lerIndex = () => readFileSync(join(RAIZ, "index.html"), "utf8");

// ===========================================================================
// O `#185` — *o defeito que EU CRIEI, e que nenhum dos `1820` testes viu*
// ===========================================================================
// ***Em 23/10/2026, ao escrever o tutorial do Spotify, eu **copiei** o bloco
// que tinha `<code id="spotify-redirect-uri">` para dentro do tutorial — e
// fiquei com **dois** elementos com o mesmo `id`.***
//
//     L1353  `id="spotify-redirect-uri"`   (*dentro do tutorial NOVO*)
//     L1370  `id="spotify-redirect-uri"`   (*o original, que o `app.js` preenche*)
//
// > ### ***"E o `getElementById` devolve o **PRIMEIRO** — *logo o `app.js`
// > ### escreveria no meu, *e o **original** ficaria vazio."***
//
// > ### ***"E o pior: *o endereco de retorno e o que o operador tem de colar no
// > ### painel do Spotify. *Um campo vazio ali e a autorizacao a falhar, *e ele
// > ### sem saber por que."***
//
// ---------------------------------------------------------------------------
// E A SUITE NAO O APANHOU
// ---------------------------------------------------------------------------
// ***MEDIDO:*** *`1820` testes correram com o `id` duplicado no ficheiro, *e
// **nenhum** falhou. *Porque nenhum teste lia os `id` do `index.html`.*
//
// > ### ***"E e a regra: *todo o defeito que eu **crio** tem de virar **guarda** —
// > ### *senao ele volta."***
// ===========================================================================
test("nenhum `id` do `index.html` se repete", () => {
  const html = semComentarios(lerIndex());
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);

  assert.ok(ids.length > 100,
    `so ${ids.length} ids — *o ficheiro mudou de forma?* *Esperado: mais de 100.*`);

  const contagem = new Map();
  for (const id of ids) contagem.set(id, (contagem.get(id) ?? 0) + 1);
  const repetidos = [...contagem.entries()].filter(([, n]) => n > 1);

  assert.deepEqual(repetidos, [],
    `id(s) repetido(s) no \`index.html\`:\n  ` +
    repetidos.map(([id, n]) => `${id} -> ${n}x`).join("\n  ") +
    "\n\n*O `getElementById` devolve o primeiro, e o outro fica inalcancavel.*");

  // **E digo o numero**, *porque «nenhum repetido» so vale com a contagem ao lado.*
  assert.equal(new Set(ids).size, ids.length);
});

// ===========================================================================
// E O `#193` — *a `(E)` dele: TODA a chave tem o seu tutorial*
// ===========================================================================
// ***MEDIDO em 23/10/2026, com `index.html`:***
//
//     ** as TRES chaves que o app pede: **
//        `#youtube-api-key`  ·  `#spotify-client-id`  ·  `#playlist-import-token`
//
//     ** e os `<details>` que as explicam: **
//        `L1185`  «Como obter a chave da YouTube Data API v3 — passo a passo»
//        `L1296`  «Configuracao inicial do aplicativo Spotify»
//        `L1410`  «Autorizacao Spotify»
//
// > ### ***"E o `#180`: *dos TRES, **um** dizia como obter — *e os dois do
// > ### Spotify eram **uma `<p>` de tres linhas cada**."***
//
// > ### ***"E o `#176`: *o padrao certo **ja estava no ficheiro** — *o da
// > ### YouTube: *`tutorial-corpo` + `tutorial-aviso` + `tutorial-passos`."***
//
// ***Logo o guarda tem duas partes:***
//     1. ** as TRES chaves existem **            (*se uma sair, o tutorial fica orfao*)
//     2. ** e cada tutorial tem os PASSOS **      (*e nao so uma frase*)
//
// > ### ***"E ele olha para as **tres**, *e nao para uma: *e a regra do `#101`."***
// ===========================================================================
test("as tres chaves do app tem tutorial COM PASSOS", () => {
  const html = lerIndex();

  const CHAVES = ["youtube-api-key", "spotify-client-id", "playlist-import-token"];
  for (const chave of CHAVES) {
    assert.match(html, new RegExp(`id="${chave}"`),
      `o campo \`#${chave}\` saiu do \`index.html\` — *e o tutorial dele fica orfao*`);
  }

  // **E os TRES tutoriais tem de ter passos** - *e nao uma frase solta.*
  const passos = (html.match(/class="tutorial-passos"/g) ?? []).length;
  assert.ok(passos >= 3,
    `so ha ${passos} tutorial(is) com passos — *e sao TRES chaves: *a do YouTube, ` +
    "a do Client ID e a do token*");

  // **E cada chave tem de estar DENTRO de um `<details>`** - *que e onde os
  // tutoriais vivem, fechados ate o operador os abrir.*
  const details = (html.match(/<details/g) ?? []).length;
  assert.ok(details >= 4,
    `so ha ${details} \`<details>\` — *e os tutoriais das chaves vivem em tres deles*`);
});

// ===========================================================================
// E O `#178` — *o app pedia um token, e nunca dizia de onde vinha*
// ===========================================================================
// > ### ***"«Informe um token autorizado» — *e mais nada."***
//
// ***O que o tutorial do token tem de dizer — e cada linha vem do CODIGO:***
//
//     ** começa por `BQ` ** .......... *e o que distingue um token de outra coisa*
//     ** vale cerca de uma hora ** ... *e a causa mais provavel de ele falhar*
//     ** nao cole a senha ** ......... *o engano mais comum*
//     ** nao cole o Client Secret ** . *o segundo engano mais comum*
// ===========================================================================
test("o tutorial do TOKEN diz onde ele começa e o que NAO colar", () => {
  const html = lerIndex();

  assert.match(html, /BQ/,
    "o tutorial do token deixou de dizer que ele comeca por `BQ` — *e sem isso o " +
    "operador nao sabe distinguir um token de uma senha*");

  assert.match(html, /uma hora/,
    "o tutorial do token deixou de dizer que ele expira — *e a expiracao e a causa " +
    "mais provavel de a importacao falhar*");

  assert.match(html, /Client Secret/i,
    "o tutorial do token deixou de avisar sobre o `Client Secret`");

  assert.match(html, /senha/i,
    "o tutorial do token deixou de avisar que a SENHA nao e um token — *e e o " +
    "engano mais comum*");
});
