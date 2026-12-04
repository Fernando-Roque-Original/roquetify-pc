/**
 * OS OITO PRESETS — e o app ACEITA todos eles.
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
 * ***E o modulo estava pronto:*** *o `preset-de-tema.mjs` ja sabia ler e
 * escrever.* ***E o botao "Guardar na galeria" ja existia.***
 *
 * > ***O que faltava era o CONTEUDO.***
 *
 * ===========================================================================
 * E ESTE TESTE ACHEGA DOIS DEFEITOS QUE EU CAUSEI
 * ===========================================================================
 * ***1. O campo `fonte` que eu inventei.***
 * *O `lerPreset` tem uma lista FECHADA de chaves, e recusa o resto:*
 *
 *     "O preset tem campo(s) que este app nao aceita: fonte.
 *      Um visual aqui e so tema, destaque e densidade - nunca codigo."
 *
 * ***2. As tags escritas a mao.*** *Eu inventei `color` e `retro`, e marquei o
 * `hazy` como `dark` - *mesmo ele sendo o unico tema CLARO do app.*
 *
 * > ***E os dois eram silenciosos:*** *o primeiro faria o app recusar os oito;
 * > o segundo faria o `hazy` sumir de quem filtrasse por `light`.*
 *
 * ***Este teste chama o `lerPreset` DE VERDADE em cada arquivo.***
 * *Nao compara strings: usa o mesmo caminho que o botao "Importar visual" usa.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  lerPreset,
  tagsDoVisual,
  temFundoClaro,
  VERSAO_DO_PRESET,
} from "../src/preset-de-tema.mjs";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));
const PASTA = join(RAIZ, "presets");

/** *O validador do app, o mesmo que o `theme-bootstrap` usa.* */
function normalizar(entrada) {
  return {
    theme: typeof entrada?.theme === "string" ? entrada.theme : "dark",
    accent: typeof entrada?.accent === "string" ? entrada.accent : "green",
    density: typeof entrada?.density === "string" ? entrada.density : "comfortable",
  };
}

/** *Os oito, lidos do disco.* */
function osPresets() {
  if (!existsSync(PASTA)) return [];
  return readdirSync(PASTA)
    .filter((n) => n.endsWith(".json"))
    .sort()
    .map((nome) => ({
      nome,
      id: nome.replace(/\.json$/, ""),
      bruto: JSON.parse(readFileSync(join(PASTA, nome), "utf8")),
    }));
}

test("a pasta de presets existe e tem os oito", () => {
  const lista = osPresets();
  assert.equal(lista.length, 8, `esperava 8 presets, e ha ${lista.length}`);
  assert.deepEqual(
    lista.map((p) => p.id),
    ["black", "dark", "fluent", "galaxy", "hazy", "midnight", "retroblur", "soft"]
  );
});

/**
 * **E ESTE E O TESTE QUE PEGA O CAMPO `fonte`.**
 *
 * *Ele chama o `lerPreset`, que e o caminho do botao "Importar visual".*
 */
test("o app ACEITA os oito — pelo `lerPreset` de verdade", () => {
  for (const { nome, bruto } of osPresets()) {
    const saida = lerPreset(bruto, normalizar);
    assert.equal(
      saida.ok,
      true,
      `o preset "${nome}" foi RECUSADO pelo app: ${saida.ok ? "" : saida.erro}`
    );
  }
});

test("cada preset tem as SEIS chaves que o app aceita, e nenhuma a mais", () => {
  const aceitas = ["aparencia", "autor", "descricao", "formato", "nome", "tags"];
  for (const { nome, bruto } of osPresets()) {
    assert.deepEqual(
      Object.keys(bruto).sort(),
      aceitas,
      `o preset "${nome}" tem chaves diferentes das aceitas`
    );
  }
});

test("o formato e o que o app le", () => {
  for (const { nome, bruto } of osPresets()) {
    assert.equal(
      bruto.formato,
      VERSAO_DO_PRESET,
      `o preset "${nome}" e do formato ${bruto.formato}`
    );
  }
});

/**
 * **O CREDITO — o operador pediu duas vezes.**
 */
test("todos tem autor, e o nome do autor nao e vazio", () => {
  for (const { nome, bruto } of osPresets()) {
    assert.ok(bruto.autor, `o preset "${nome}" nao tem autor`);
    assert.ok(bruto.autor.length > 2, `o autor do "${nome}" e curto demais`);
  }
});

test("os quatro PORTADOS dizem que sao do Spicetify, e com a licenca", () => {
  const portados = ["fluent", "galaxy", "hazy", "retroblur"];
  for (const { id, bruto } of osPresets()) {
    if (!portados.includes(id)) continue;
    assert.match(bruto.autor, /Spicetify/, `o "${id}" nao credita o Spicetify`);
    // **A licenca tambem** - *MIT e o que permite o porte.*
    assert.match(bruto.autor, /MIT/, `o "${id}" nao diz a licenca`);
    assert.match(bruto.descricao, /Portado/i, `o "${id}" nao diz que foi portado`);
  }
});

test("os quatro do APP dizem Roquetify", () => {
  for (const { id, bruto } of osPresets()) {
    if (["fluent", "galaxy", "hazy", "retroblur"].includes(id)) continue;
    assert.match(bruto.autor, /Roquetify/, `o "${id}" nao credita o Roquetify`);
  }
});

/**
 * **E ESTE PEGA O `hazy` MARCADO COMO ESCURO.**
 */
test("o `hazy` e o UNICO marcado `light`, e os outros sete sao `dark`", () => {
  for (const { id, bruto } of osPresets()) {
    const claro = bruto.tags.includes("light");
    if (id === "hazy") {
      assert.ok(claro, "o hazy devia ter a tag `light` - ele e o tema claro");
    } else {
      assert.ok(
        !claro,
        `o "${id}" nao devia ter a tag \`light\` — so o hazy e claro`
      );
      assert.ok(bruto.tags.includes("dark"), `o "${id}" devia ter a tag \`dark\``);
    }
  }
});

test("as tags sao as que o `tagsDoVisual` deriva — nao escritas a mao", () => {
  for (const { nome, bruto } of osPresets()) {
    assert.deepEqual(
      bruto.tags,
      tagsDoVisual(bruto.aparencia),
      `as tags do "${nome}" nao sao as derivadas do visual`
    );
  }
});

test("o `temFundoClaro` concorda com o que o CSS diz", () => {
  // **A tabela do modulo tem de bater com o `theme.css`** - *senao o teste da
  // galeria pega, e este tambem.*
  assert.equal(temFundoClaro("hazy"), true);
  for (const id of ["dark", "black", "midnight", "soft", "fluent", "galaxy", "retroblur"]) {
    assert.equal(temFundoClaro(id), false, `o "${id}" nao devia ser claro`);
  }
  // **E um tema que nao existe cai no padrao do app: escuro.**
  assert.equal(temFundoClaro("inventado"), false);
});

test("a aparencia de cada preset aponta para um tema REAL", () => {
  const reais = ["dark", "black", "midnight", "soft", "fluent", "galaxy", "hazy", "retroblur"];
  for (const { nome, bruto } of osPresets()) {
    assert.ok(
      reais.includes(bruto.aparencia.theme),
      `o preset "${nome}" aponta para o tema "${bruto.aparencia.theme}", que nao existe`
    );
  }
});

test("o id do arquivo e o tema que ele aplica", () => {
  for (const { id, bruto } of osPresets()) {
    assert.equal(
      bruto.aparencia.theme,
      id,
      `o arquivo "${id}.json" aplica o tema "${bruto.aparencia.theme}"`
    );
  }
});
