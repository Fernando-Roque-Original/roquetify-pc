// language: JavaScript
//
// A CAPA DE UM PRESET — um desenho, e nao uma imagem
// ---------------------------------------------------------------------------
// O `spicetify/marketplace` usa `manifest.preview` — um caminho de imagem que o
// card carrega. **Os tres caminhos foram considerados, e descartados:**
//
//     imagem remota ...... o card avisa o servidor de quem a hospeda que voce
//                          abriu a galeria. *Isso e rastreamento.*
//     base64 no arquivo .. bonito, sem rede — e **um preset vira binario
//                          disfarcado de JSON** (~80 KB por capa).
//     captura de tela .... exige um navegador para gerar o que ja esta no dado.
//
// **A decisao do operador:** *"Desenho gerado pelo app, sem imagem."*
//
// > *Um quadrado com as cores do tema diz mais que uma captura de 200x200.*
//
// ---------------------------------------------------------------------------
// E O QUE ESTE TESTE PROTEGE
// ---------------------------------------------------------------------------
// 1. **a capa nao faz NENHUM pedido de rede** — nem `img`, nem `url()`, nem `fetch`;
// 2. as cores saem do tema, e nao de um literal qualquer;
// 3. um tema ou destaque desconhecido **nao deixa a capa vazia**.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { desenharCapa, desenharTags } from '../src/preset-capa.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Um `document` minimo: cria elementos com `style`, `classList` e `append`. */
function documentoFalso() {
  function criar(tag) {
    const el = {
      tagName: tag,
      className: "",
      children: [],
      attributes: {},
      style: {},
      textContent: "",
      setAttribute(k, v) { this.attributes[k] = v; },
      append(...filhos) { this.children.push(...filhos); },
      // Um `querySelectorAll` raso, o bastante para os testes contarem.
      querySelectorAll(sel) {
        const alvo = sel.replace(/^\./, "");
        const achados = [];
        const anda = (no) => {
          for (const f of no.children ?? []) {
            if (String(f.className).split(/\s+/).includes(alvo)) achados.push(f);
            anda(f);
          }
        };
        anda(this);
        return achados;
      },
    };
    return el;
  }
  return { createElement: criar };
}

test('a capa e feita de ELEMENTOS, e nao de uma imagem', () => {
  // =======================================================================
  // A GUARDA DE REDE
  // =======================================================================
  // **Uma capa remota avisa o servidor de quem a hospeda que voce abriu a
  // galeria.** Este teste existe para que essa porta nao abra por acidente.
  const doc = documentoFalso();
  const capa = desenharCapa({ theme: "dark", accent: "green" }, doc);

  assert.equal(capa.tagName, "div");
  // Nenhum filho e uma imagem.
  const tags = [];
  const anda = (no) => { for (const f of no.children) { tags.push(f.tagName); anda(f); } };
  anda(capa);
  assert.ok(!tags.includes("img"), 'a capa tem um `<img>` — a decisao era um desenho');
  assert.ok(tags.length >= 4, `a capa so tem ${tags.length} elemento(s)`);
});

test('a capa nao usa URL nem `fetch` — nem no codigo, nem no estilo', async () => {
  const fonte = await readFile(join(APP, 'src', 'preset-capa.mjs'), 'utf8');
  const semComentarios = fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

  for (const proibido of ['fetch(', 'http://', 'https://', 'url(', 'new Image', 'XMLHttpRequest']) {
    assert.ok(!semComentarios.includes(proibido),
      `o modulo usa \`${proibido}\` — a capa nao pode pedir nada da rede`);
  }
});

test('as cores saem do TEMA — os quatro temas do app', () => {
  const doc = documentoFalso();
  const vistos = new Map();
  for (const tema of ['dark', 'black', 'midnight', 'soft']) {
    const capa = desenharCapa({ theme: tema, accent: "green" }, doc);
    vistos.set(tema, capa.style.background);
  }
  // Os quatro tem tem de dar fundos DIFERENTES — senao a capa nao distingue.
  assert.equal(new Set(vistos.values()).size, 4,
    `dois temas deram a mesma capa: ${[...vistos].map(([k, v]) => `${k}=${v}`).join(' ')}`);
});

test('as cores da capa batem com o `theme.css` — a capa nao inventa cor', async () => {
  // =======================================================================
  // A CAPA E UM RETRATO, E NAO UMA IMPRESSAO
  // =======================================================================
  // **Se o `theme.css` mudar e a capa nao, ela passa a mentir sobre o visual.**
  // Este teste le os dois arquivos e compara.
  const css = await readFile(join(APP, 'src', 'theme.css'), 'utf8');
  const fonte = await readFile(join(APP, 'src', 'preset-capa.mjs'), 'utf8');
  const doc = documentoFalso();

  for (const tema of ['soft', 'black', 'midnight']) {
    const bloco = css.match(new RegExp(`html\\[data-theme="${tema}"\\]\\s*\\{([^}]+)\\}`))?.[1] ?? '';
    const base = bloco.match(/--base:\s*(#[0-9a-f]{3,8})/i)?.[1];
    assert.ok(base, `nao achei o \`--base\` do tema \`${tema}\` no \`theme.css\``);
    // E o mesmo valor tem de estar na capa.
    assert.ok(fonte.includes(base),
      `a capa nao tem o \`${base}\` do tema \`${tema}\` — o \`theme.css\` mudou e a capa ficou para tras`);
    // E o `desenharCapa` tem de devolver ESSE fundo.
    const capa = desenharCapa({ theme: tema, accent: "green" }, doc);
    assert.equal(capa.style.background, base);
  }
});

test('o `dark` e o padrao, e a capa sempre devolve alguma coisa', () => {
  const doc = documentoFalso();
  // Um tema que nao existe: cai para o `dark`, e nao devolve vazio.
  const capa = desenharCapa({ theme: "neon", accent: "green" }, doc);
  const padrao = desenharCapa({ theme: "dark", accent: "green" }, doc);
  assert.equal(capa.style.background, padrao.style.background);

  // E sem nada, tambem.
  const vazia = desenharCapa({}, doc);
  assert.ok(vazia.style.background, 'a capa ficou sem fundo');
});

test('o destaque aceita os tres nomes E a cor personalizada', () => {
  const doc = documentoFalso();
  const pontoDe = (accent) => {
    const capa = desenharCapa({ theme: "dark", accent }, doc);
    return capa.querySelectorAll(".preset-capa-ponto")[0]?.style.background;
  };

  assert.equal(pontoDe("green"), "#1ED760");
  assert.equal(pontoDe("blue"), "#66B3FF");
  assert.equal(pontoDe("amber"), "#F5BD4F");
  assert.equal(pontoDe("#ABCDEF"), "#ABCDEF");
  // Um destaque invalido cai para o verde — e nao para `undefined`.
  assert.equal(pontoDe("roxo"), "#1ED760");
  assert.ok(pontoDe(undefined), 'sem destaque, o ponto ficou sem cor');
});

test('as tags viram etiquetas, e uma lista vazia nao quebra', () => {
  const doc = documentoFalso();
  const lista = desenharTags(["dark", "retro", "blur"], doc);
  assert.equal(lista.tagName, "ul");
  assert.equal(lista.children.length, 3);
  assert.equal(lista.children[0].textContent, "dark");

  const vazia = desenharTags([], doc);
  assert.equal(vazia.children.length, 0);
  const semNada = desenharTags(undefined, doc);
  assert.equal(semNada.children.length, 0, 'a lista quebrou sem tags');
});

test('as tags do visual sao DERIVADAS — e nao pedidas', async () => {
  // =======================================================================
  // E DERIVADA QUER DIZER: NAO PODE MENTIR
  // =======================================================================
  // O arquivo nao guarda "qual tema ele e": o `aparencia.theme` ja diz. **Uma
  // tag escrita a mao envelhece quando o visual muda.**
  const { tagsDoVisual } = await import('../src/preset-de-tema.mjs');

  assert.deepEqual(tagsDoVisual({ theme: "black", accent: "green", density: "comfortable" }), ["dark", "green"]);
  assert.deepEqual(tagsDoVisual({ theme: "dark", accent: "#ABCDEF", density: "comfortable" }), ["dark", "custom-accent"]);

  // =======================================================================
  // E ESTA LINHA ESPERAVA `light` PARA O `soft` — e ela codificava o defeito
  // =======================================================================
  // ***Era:***
  //
  //     assert.deepEqual(tagsDoVisual({ theme: "soft", ... }), ["light", "amber", "compact"]);
  //
  // ***MEDIDO em 22/10/2026, lendo o `theme.css`:***
  //
  //     html[data-theme="soft"] { --base: **#141d2a** }   luminancia **0.10**  ESCURO
  //     html[data-theme="hazy"] { --base: **#e8ecf2** }   luminancia **0.87**  CLARO
  //
  // > ***O `soft` NUNCA foi claro.*** *Ele e um cinza-azulado escuro, e a nota
  // > que o chamava de "o unico de fundo claro" estava errada desde o inicio.*
  //
  // > ***E o `hazy` - o unico tema CLARO do app - nem era citado**, *porque
  // > chegou depois da nota.*
  //
  // ***O teste nao estava a testar o codigo: estava a repetir a nota errada.***
  // *Por isso ele passou por meses enquanto a tag saia errada - e so acusou
  // quando o codigo ficou certo.*
  //
  // > ***"Um teste que repete o comentario nao testa o codigo."***
  // =======================================================================
  assert.deepEqual(tagsDoVisual({ theme: "soft", accent: "amber", density: "compact" }), ["dark", "amber", "compact"]);

  // **E o `hazy`, que era o caso que faltava** - *ele E claro, e tem de sair `light`.*
  assert.deepEqual(tagsDoVisual({ theme: "hazy", accent: "green", density: "comfortable" }), ["light", "green"]);
});

test('o preset exportado leva as tags', async () => {
  const { readFile: ler } = await import('node:fs/promises');
  const fonte = await ler(join(APP, 'src', 'preset-de-tema.mjs'), 'utf8');
  const semComentarios = fonte.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/^\s*\/\/.*$/gm, ' ');

  assert.match(semComentarios, /tags: tagsDoVisual\(limpa\)/,
    'o `montarPreset` nao deriva as tags — o export sai sem rotulo');
});

test('uma tag DESCONHECIDA e descartada, e nao invalida o preset', async () => {
  // **Recusar o visual inteiro por causa de um rotulo seria desproporcional.**
  // A tag desconhecida sai, e o resto do preset vale.
  const { lerPreset } = await import('../src/preset-de-tema.mjs');
  const fonte = await readFile(join(APP, 'src', 'theme-bootstrap.js'), 'utf8');
  const sandbox = { globalThis: {} };
  new Function('globalThis', `${fonte}\nreturn globalThis.RoquetifyAppearance;`)(sandbox.globalThis);
  const n = sandbox.globalThis.RoquetifyAppearance.normalizeThemePreferences;

  const r = lerPreset({
    formato: 1, nome: 'Com tag estranha', tags: ['retro', 'neon-roxo', 'blur'],
    aparencia: { theme: 'midnight', accent: 'green', density: 'comfortable' },
  }, n);

  assert.ok(r.ok, `o preset foi recusado: ${r.erro}`);
  assert.ok(r.preset.tags.includes('retro'), 'a tag valida `retro` sumiu');
  assert.ok(r.preset.tags.includes('blur'), 'a tag valida `blur` sumiu');
  assert.ok(!r.preset.tags.includes('neon-roxo'), 'a tag desconhecida passou');
  // E as derivadas estao la.
  assert.ok(r.preset.tags.includes('dark'), 'a tag derivada do tema sumiu');
});
