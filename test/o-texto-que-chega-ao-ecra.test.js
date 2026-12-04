import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

/** Os ficheiros que o app USA — *e nao os testes nem as sondas.* */
function osFicheirosDeProduto(diretorio = RAIZ, saida = []) {
  for (const nome of readdirSync(diretorio)) {
    if (["node_modules", ".git", "backups", "sondas", "dist", "test"].includes(nome)) continue;
    const caminho = join(diretorio, nome);
    if (statSync(caminho).isDirectory()) { osFicheirosDeProduto(caminho, saida); continue; }
    if (/\.(html|js|mjs|css|webmanifest)$/.test(nome)) saida.push(caminho);
  }
  return saida;
}

/** Tira os comentarios de um texto, MANTENDO as linhas — *para o numero nao mentir.* */
function semComentarios(texto) {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/^[ \t]*\/\/.*$/gm, (m) => m.replace(/[^\n]/g, " "));
}

// ===========================================================================
// O `#116` — *o `—”` era um `"` mal codificado, colado ao travessao*
// ===========================================================================
// ***O operador, na decima lista:***
//
// > ### ***"muitos textos do apps estao desalinhado emojis e etc ao final fazer
// > ### um auditoria um por um para melhorar isso"***
//
// ***E o primeiro que eu medi foi o `document.title`:***
//
//     no ecra ....... `Biblioteca —**”** Roquetify`
//     o certo ....... `Biblioteca — Roquetify`
//
// ***E a varredura deu o numero completo:***
//
//     ** 4 visiveis **   (as que chegam ao ecra)
//     ** 159 em comentario **
//
// > ### ***"Logo este guarda protege as **visiveis** — *que sao as que ele ve."***
// > ### ***"As 159 em comentario ficam nomeadas no cofre: *sao codigo, nao produto,
// > ### e corrigi-las todas agora e churn sem efeito no ecra."***
//
// ---------------------------------------------------------------------------
// E A DISTINCAO NAO E «esta num comentario» — *e «chega ao ecra»*
// ---------------------------------------------------------------------------
// ***Uma linha pode COMECAR por codigo e ter um `//` no fim:***
//
//     const x = `algo —” fim`;   // isto e um comentario
//                              ^^^ o defeito esta no CODIGO
//
// ***Logo o teste olha para a parte ANTES do `//`.***
// ===========================================================================
// ===========================================================================
// O `#191` — *o guarda NAO reconhecia um comentario que ABRE SOZINHO*
// ===========================================================================
// ***MEDIDO em 23/10/2026, ao CORRER o guarda linha a linha (e nao ao le-lo):**
//
//     L110  `<!--` ....... eraBloco=**false**  agora=**false**   <<< ** devia LIGAR o bloco **
//     L111  .............. eraBloco=false      agora=false
//     L112  .............. eraBloco=false      agora=false
//     L113  `—"` ......... eraBloco=false  quebrado=**true**  soComentario=**false**  <<< REPROVA
//
// > ### ***"E a causa esta aqui: *`linha.split('<!--')[1]` sobre a linha `<!--`
// > ### SOZINHA da **string vazia** — *e o `if (depoisDeHtml && …)` exige que ela
// > ### nao seja vazia."***
//
// > ### ***"Logo o bloco **nunca ligava** — *e o guarda lia o comentario como codigo."***
//
// > ### ***"E o `/*` tem o **mesmo** defeito: *`linha.split('/*')[1]` sobre `/*`
// > ### sozinho tambem da vazio."***
//
// > ### ***"E e o `#101` outra vez: *dois casos, e eu vi um."***
//
// ---------------------------------------------------------------------------
// E O `#192`: *eu LI a logica duas vezes, e errei as duas*
// ---------------------------------------------------------------------------
// ***A correccao so apareceu quando eu a **corri** linha a linha.***
//
// > ### ***"Ler a logica nao e correr a logica — *e a mesma licao do «medir o
// > ### estado nao e medir o ecra»."***
// ===========================================================================
test("nao ha `—”` nem `—“` em texto que o app MOSTRA (o `#116`)", () => {
  const QUEBRADO = /—[\u2018\u2019\u201c\u201d\u201e\u201f]/;
  const achados = [];

  for (const caminho of osFicheirosDeProduto()) {
    const rel = relative(RAIZ, caminho).replace(/\\/g, "/");
    const linhas = readFileSync(caminho, "utf8").split("\n");
    let dentroDeBloco = false;

    linhas.forEach((linha, indice) => {
      const texto = linha.trim();
      const eraBloco = dentroDeBloco;

      // **1. FECHAR primeiro** - *e so se estava aberto.*
      if (dentroDeBloco && (linha.includes("*/") || linha.includes("-->"))) dentroDeBloco = false;

      // **2. E ABRIR depois** - *e aqui esta o `#191`:*
      //    *um comentario que **abre sozinho** (`/*` ou `<!--` na linha toda)
      //    tambem ABRE o bloco.* O `split` dava string vazia, e o `if` recusava.
      const abreJs = linha.includes("/*");
      const fechaJs = abreJs && linha.split("/*")[1].includes("*/");
      if (abreJs && !fechaJs) dentroDeBloco = true;

      const abreHtml = linha.includes("<!--");
      const fechaHtml = abreHtml && linha.split("<!--")[1].includes("-->");
      if (abreHtml && !fechaHtml) dentroDeBloco = true;

      if (!QUEBRADO.test(linha)) return;

      // **O comentario?** - *e se a linha tem codigo ANTES do `//`, o defeito
      // pode estar no codigo.*
      const soComentario = eraBloco
        || texto.startsWith("//") || texto.startsWith("*")
        || texto.startsWith("/*") || texto.startsWith("<!--");
      if (soComentario) return;
      if (linha.includes("//")) {
        const antes = linha.split("//")[0];
        if (!QUEBRADO.test(antes)) return;
      }
      achados.push(`${rel}:${indice + 1}  ${texto.slice(0, 70)}`);
    });
  }

  assert.deepEqual(achados, [],
    "ha um `—` colado a uma aspa curva em texto VISIVEL — *parece um caracter a mais, "
    + "e nao um separador*. O certo e `— ` (travessao com espaco)");
});

// ===========================================================================
// E O TITULO — *que e o primeiro texto que ele ve*
// ===========================================================================
test("o `<title>` e os `document.title` usam o travessao CERTO", () => {
  const html = readFileSync(join(RAIZ, "index.html"), "utf8");
  const titulo = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  assert.equal(titulo, "Roquetify — música pública, do seu jeito",
    "o `<title>` do documento mudou — *e e o texto da barra da janela, o primeiro que se ve*");

  const app = readFileSync(join(RAIZ, "src", "app.js"), "utf8");
  // =========================================================================
  // E OS COMENTARIOS SAEM **ANTES** DE OLHAR
  // =========================================================================
  // ***A 1a versao deste guarda REPROVOU — *e o defeito era o meu proprio
  // comentario dentro do `runRoute`:*
  //
  //     // *`Biblioteca —” Roquetify` — *e o certo e `Biblioteca — Roquetify`.*
  //
  // > ### ***"O guarda leu o `—”` do COMENTARIO — *a mesma armadilha que o
  // > ### primeiro guarda ja evitava."***
  //
  // ***Logo os comentarios saem primeiro, *e so depois se procura.***
  //
  // > ### ***"E e a licao do `#84` ao contrario: *um guarda que olha para o
  // > ### comentario mede o que eu **escrevi sobre** o codigo, *e nao o codigo."***
  // =========================================================================
  const limpo = semComentarios(app);

  // **Ancorado no `runRoute`** - *porque ha DOIS `document.title` no ficheiro:*
  // *o do roteador, e o da coleccao publica (`L3270`).* *E o `#101` ja me
  // ensinou: «ha N ocorrencias, e eu vi uma».*
  const inicio = limpo.indexOf("async function runRoute()");
  assert.ok(inicio > 0, "o `runRoute` saiu do `app.js`");
  const roteador = limpo.slice(inicio, limpo.indexOf("\n}", inicio));
  assert.ok(roteador.includes("document.title"), "o `document.title` do roteador saiu");
  assert.doesNotMatch(roteador, /—[\u201c\u201d]/,
    "um titulo de rota ainda leva o `—”` em vez de `— `");
  assert.match(roteador, /"Biblioteca — Roquetify"/,
    "o titulo da Biblioteca mudou de forma");
  assert.match(roteador, /"Recentes — Roquetify"/,
    "o titulo do Historico mudou de forma");

  // **E o OUTRO `document.title`** - *o da coleccao publica, que o `#101` me
  // faria esquecer.*
  const todos = [...limpo.matchAll(/document\.title = [^\n]*/g)].map((m) => m[0]);
  assert.ok(todos.length >= 2,
    `so encontrei ${todos.length} \`document.title\` — *e ha pelo menos DOIS*`);
  for (const linha of todos) {
    assert.doesNotMatch(linha, /—[\u201c\u201d]/,
      `este \`document.title\` ainda leva o \`—"\`: ${linha.slice(0, 60)}`);
  }
});
