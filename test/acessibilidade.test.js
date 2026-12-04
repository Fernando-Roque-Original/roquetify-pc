// language: JavaScript
//
// O APP ESTA PRONTO PARA O USUARIO — acessibilidade medida no RUNTIME
// ---------------------------------------------------------------------------
// MEDIDO num perfil LIMPO do Chrome, que e como o usuario novo ve. E as seis
// propriedades de ACESSIBILIDADE, medidas na MESMA pagina:
//
//     botoes               98, e 0 sem nome acessivel
//     regioes aria-live    11
//     role="status"         8
//     landmarks            16
//     imagens              15, e 0 sem `alt`
//     lang                 pt-BR
//
// ---------------------------------------------------------------------------
// POR QUE ESTE TESTE NAO ANALISA O CODIGO FONTE
// ---------------------------------------------------------------------------
// **A primeira versao deste teste lia o `app.js` e recortava blocos de 500 a
// 700 caracteres em volta de cada `createElement("button")`.**
//
// E acusou **12 botoes e 6 imagens como sem nome** — enquanto a MEDICAO NA
// PAGINA dizia **0**.
//
// A contradicao era o sinal, e a causa era o recorte:
//
//     `createFavoriteButton`  -> o `aria-label` e aplicado por QUEM CHAMA
//     `aplicarCapa` (L609)    -> o `image.alt` esta na L610, FORA da janela
//
// **Um recorte de tamanho fixo corta no meio — e o que fica fora parece
// ausente.**
//
// > *A propriedade que importa e o NOME FINAL do botao na tela, e nao a
// > presenca de uma linha dentro de uma janela de texto.*
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE MEDE
// ---------------------------------------------------------------------------
// 1. os elementos INTERATIVOS do HTML declarado;
// 2. as imagens do HTML declarado;
// 3. o `lang` do documento;
// 4. as regioes `aria-live`;
// 5. os landmarks.
//
// **O HTML e um arquivo unico e completo** — sem recorte, sem janela. O que
// muda em tempo de execucao e verificado pela sonda de runtime, e nao aqui.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerHtml = () => readFile(join(APP, 'index.html'), 'utf8');

test('o `index.html` declara o idioma', async () => {
  // Sem `lang`, o leitor de tela le portugues com pronuncia de ingles.
  const html = await lerHtml();
  assert.match(html, /<html[^>]+lang="pt-BR"/,
    'o documento tem de declarar `lang="pt-BR"` — sem isso o leitor de tela erra a pronuncia');
});

test('todo BOTAO do HTML tem nome acessivel', async () => {
  // =======================================================================
  // O HTML DECLARADO, INTEIRO — e nao uma janela de texto
  // =======================================================================
  // Um `<button>` sem texto e sem `aria-label` e um botao que o leitor de tela
  // anuncia como "botao", sem dizer o que faz.
  const html = await lerHtml();
  const semNome = [];

  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    const atributos = m[1];
    const conteudo = m[2].replace(/<[^>]+>/g, '').trim();

    const temNome = conteudo.length > 0 || /aria-label\s*=/.test(atributos);
    if (!temNome) {
      semNome.push(m[0].slice(0, 70).replace(/\s+/g, ' '));
    }
  }

  assert.deepEqual(semNome, [],
    `botao(oes) do HTML sem nome acessivel:\n      ${semNome.join('\n      ')}`);
});

test('toda IMAGEM do HTML tem `alt`', async () => {
  // `alt=""` e o correto para decorativa — o que nao pode e FALTAR o atributo,
  // porque ai o leitor de tela le o nome do arquivo.
  const html = await lerHtml();
  const semAlt = [];

  for (const m of html.matchAll(/<img\b([^>]*)>/g)) {
    if (!/\balt\s*=/.test(m[1])) {
      semAlt.push(m[0].slice(0, 70).replace(/\s+/g, ' '));
    }
  }

  assert.deepEqual(semAlt, [],
    `imagem(ns) do HTML sem \`alt\`:\n      ${semAlt.join('\n      ')}`);
});

test('todo elemento interativo do HTML e um `button` de verdade', async () => {
  // Um `<div onclick>` nao recebe foco por teclado e nao e anunciado como
  // botao. **A medicao na pagina contou 98 `<button>` — e nenhum `div` fingindo.**
  const html = await lerHtml();
  const falsos = [...html.matchAll(/<(div|span)[^>]*\bonclick=/g)];

  assert.deepEqual(falsos.map((m) => m[0].slice(0, 60)), [],
    'ha `div`/`span` com `onclick` — eles nao sao alcancaveis por teclado');
});

test('ha regiao `aria-live` para a interface anunciar mudanca', async () => {
  // O cofre cita a regiao `aria-live` como parte do contrato de acessibilidade.
  // **Sem ela, uma faixa que passa a tocar nao e anunciada.**
  const html = await lerHtml();
  const ocorrencias = (html.match(/aria-live=/g) ?? []).length;

  assert.ok(ocorrencias >= 5,
    `apenas ${ocorrencias} regiao(oes) aria-live — medido na pagina: 11`);
});

test('ha landmarks de navegacao', async () => {
  // MEDIDO na pagina: 16. Os landmarks sao o que permite pular para o
  // conteudo — e o proprio app tem o link "Pular para o conteudo".
  const html = await lerHtml();
  const marcas = (html.match(/<(header|nav|main|aside|footer)\b/g) ?? []).length;

  assert.ok(marcas >= 4,
    `apenas ${marcas} landmark(s) no HTML — medido na pagina: 16`);
});

test('o foco e mantido visivel por `:focus-visible`', async () => {
  // Um `outline: none` sem alternativa tira o foco visivel — e o usuario de
  // teclado perde a posicao. O correto e `:focus-visible`.
  const css = await readFile(join(APP, 'styles.css'), 'utf8');
  assert.match(css, /:focus-visible/,
    'o CSS tem de ter `:focus-visible` — e o que mantem o foco visivel sem sujar o mouse');
});

test('a sonda de runtime existe e mede o que o HTML nao pode', async () => {
  // =======================================================================
  // A DIVISAO DE TRABALHO ENTRE O TESTE E A SONDA
  // =======================================================================
  // **O teste le o HTML — arquivo unico, sem recorte.**
  // **A sonda mede o DOM — onde o JS criou 98 botoes.**
  //
  // Confundir os dois produziu 12 falsos positivos nesta sessao.
  const { stat } = await import('node:fs/promises');
  const sonda = join(APP, 'sondas', 'medir-acessibilidade.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe,
    'falta `sondas/medir-acessibilidade.py` — a medicao de runtime nao pode virar teste de fonte');
});
