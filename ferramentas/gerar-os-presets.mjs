/**
 * OS PRESETS DOS OITO TEMAS — e a pasta que nao existia.
 *
 * ===========================================================================
 * O QUE O OPERADOR PEDIU, com estas palavras
 * ===========================================================================
 *     "cade a galeria de temas? igual do spicify e do shredos67?"
 *     — e, no item (9): **"COM CREDITO DO AUTOR"**
 *
 * ===========================================================================
 * E O QUE FALTAVA, medido em 22/10/2026
 * ===========================================================================
 *     ** NAO existe pasta de presets/temas/themes
 *
 * ***E o modulo estava pronto:*** *o `preset-de-tema.mjs` ja exportava
 * `montarPreset`, `lerPreset`, `serializarPreset`, `nomeDoArquivo`.*
 * ***E o botao "Guardar na galeria" ja existia.***
 *
 * > ***O que faltava era o CONTEUDO.*** *O usuario abria a galeria, e ela estava
 * > vazia — *como se o app nao tivesse nada para oferecer.*
 *
 * ===========================================================================
 * ESTE SCRIPT GERA OS OITO ARQUIVOS
 * ===========================================================================
 * ***E ele LE as cores do `theme.css`*** - *em vez de as repetir.*
 *
 * > ***E a licao que custou caro hoje:*** *eu escrevi as cores de cabeca, na
 * > `galeria-de-temas.mjs`, e **errei sete das oito** — *o `hazy` e **claro** e
 * > o `retroblur` e **marrom**, e eu pintei os dois ao contrario.*
 *
 * ***Agora ha uma fonte so:*** *o CSS. E se ele mudar, os presets sao regerados.*
 *
 * Uso:  node ferramentas/gerar-os-presets.mjs
 */

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

// **As tags vem do modulo do app** - *nao de uma lista escrita aqui.*
import { tagsDoVisual, temFundoClaro, VERSAO_DO_PRESET } from "../src/preset-de-tema.mjs";

// ===========================================================================
// E O `URL.pathname` NAO DESESCODA O `%20` — medido em 22/10/2026
// ===========================================================================
// ***A primeira execucao falhou com:***
//
//     ENOENT: no such file or directory, open
//     'C:\Users\ferna\Desktop\03%20-%20Projetos%20e%20C%C3%B3digo\...'
//
// > ***A pasta chama-se `03 - Projetos e Codigo`, com ESPACOS.***
// > ***E o `URL.pathname` os devolve como `%20`** — *porque ele e uma parte de
// > URL, e nao um caminho de ficheiro.*
//
// ***O `fileURLToPath` e a API que faz a conversao certa** — *e ela existe
// exactamente para isto.*
// ===========================================================================
const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const CSS_TEMA = readFileSync(join(RAIZ, "src/theme.css"), "utf8");
const CSS_BASE = readFileSync(join(RAIZ, "styles.css"), "utf8");

/** *As variaveis de um tema, lidas do CSS de verdade.* */
function variaveisDe(id) {
  if (id === "dark") {
    const bloco = CSS_BASE.match(/:root\s*\{([^}]*)\}/);
    return bloco ? pares(bloco[1]) : {};
  }
  const bloco = CSS_TEMA.match(
    new RegExp(`html\\[data-theme="${id}"\\]\\s*\\{([^}]*)\\}`)
  );
  return bloco ? pares(bloco[1]) : {};
}

function pares(corpo) {
  const saida = {};
  for (const [, nome, valor] of corpo.matchAll(/--([a-z-]+)\s*:\s*([^;]+)/g)) {
    saida[nome] = valor.trim();
  }
  return saida;
}

/**
 * **Os oito, com o credito.**
 *
 * ***E o credito e o ponto:*** *um tema portado sem o nome de quem o fez e um
 * tema roubado - *e o operador pediu o credito **duas vezes**.*
 */
const TEMAS = [
  { id: "dark", nome: "Escuro", autor: "Roquetify", descricao: "O tema de sempre: fundo #121212 e destaque verde.", origem: "do app" },
  { id: "black", nome: "Preto", autor: "Roquetify", descricao: "Preto puro, para tela OLED.", origem: "do app" },
  { id: "midnight", nome: "Azul noturno", autor: "Roquetify", descricao: "Azul profundo, com superficies frias.", origem: "do app" },
  { id: "soft", nome: "Painel suave", autor: "Roquetify", descricao: "Cinza-azulado claro, para sessões longas.", origem: "do app" },
  { id: "fluent", nome: "Fluent", autor: "Spicetify (MIT)", descricao: "Portado do Spicetify. Cinza neutro, ao estilo do Fluent Design.", origem: "do Spicetify" },
  { id: "galaxy", nome: "Galaxy", autor: "Spicetify (MIT)", descricao: "Portado do Spicetify. Roxo profundo, com brilho de nebulosa.", origem: "do Spicetify" },
  { id: "hazy", nome: "Hazy", autor: "Spicetify (MIT)", descricao: "Portado do Spicetify. Tema CLARO: fundo #e8ecf2 e superficies brancas.", origem: "do Spicetify" },
  { id: "retroblur", nome: "Retroblur", autor: "Spicetify (MIT)", descricao: "Portado do Spicetify. Marrom quente, com sabor de madeira e valvula.", origem: "do Spicetify" },
];

/** *A pasta que nao existia.* */
const DESTINO = join(RAIZ, "presets");
if (!existsSync(DESTINO)) mkdirSync(DESTINO, { recursive: true });

let escritos = 0;
for (const tema of TEMAS) {
  const vars = variaveisDe(tema.id);
  if (!vars.base) {
    console.error(`  ** o tema "${tema.id}" nao tem regra no CSS — pulando`);
    continue;
  }

  // **O formato do `preset-de-tema.mjs`**, com a versao que ele declara.
  //
  // ---------------------------------------------------------------------------
  // E EU INVENTEI UM CAMPO `fonte` E UM VOCABULARIO DE TAGS
  // ---------------------------------------------------------------------------
  // ***Medido em 22/10/2026, no `preset-de-tema.mjs`:***
  //
  //     CHAVES_ACEITAS = ["formato", "nome", "autor", "descricao", "tags", "aparencia"]
  //
  // ***E o `lerPreset` rejeita o resto, com esta mensagem:***
  //
  //     "O preset tem campo(s) que este app nao aceita: fonte.
  //      Um visual aqui e so tema, destaque e densidade - nunca codigo."
  //
  // > ***A minha ideia de guardar as cores medidas num campo `fonte` fazia o app
  // > RECUSAR os oito presets.***
  //
  // ***E eu tambem inventei `color` e `retro` como tags** - *que nao existem no
  // vocabulario deles.*
  //
  // > ***"Ler o validador antes de escrever o que ele valida."***
  //
  // ***E as TAGS nao se escrevem: o `tagsDoVisual` ja as deriva do visual.***
  // *E ele le a claridade do `--base` de verdade* - *o que corrigiu o `hazy`,
  // que eu teria marcado `dark`.*
  // ---------------------------------------------------------------------------
  const aparencia = {
    theme: tema.id,
    // **O destaque do tema, quando ele tem um proprio.**
    accent: "green",
    density: "comfortable",
  };
  const preset = {
    formato: VERSAO_DO_PRESET,
    nome: tema.nome,
    autor: tema.autor,
    descricao: tema.descricao,
    aparencia,
    // **As tags vem do modulo do app** - *nao de uma lista escrita aqui.*
    tags: tagsDoVisual(aparencia),
  };

  const arquivo = join(DESTINO, `${tema.id}.json`);
  writeFileSync(arquivo, JSON.stringify(preset, null, 2) + "\n", "utf8");
  escritos++;
  // **A claridade vem do modulo do app** - *e nao de uma conta escrita aqui.*
  const claro = temFundoClaro(tema.id) ? "CLARO" : "escuro";
  console.log(
    `  ${tema.id.padEnd(11)} ${tema.nome.padEnd(16)} ${vars.base.padEnd(9)} ${claro.padEnd(7)} ${preset.tags.join(" ").padEnd(18)} ${tema.autor}`
  );
}

console.log(`\n  ${escritos} presets escritos em presets/`);
