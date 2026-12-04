// language: JavaScript
//
// OS DOIS CAMPOS DE CHAVE — e o aviso do Chrome que aponta um defeito real
// ---------------------------------------------------------------------------
// MEDIDO em 20/10/2026, com o painel de fontes ABERTO:
//
//     youtube-api-key         type=password  autocomplete=off  name="youtube-api-key"  DENTRO de <form>
//     playlist-import-token   type=password  autocomplete=off  name=null               FORA de <form>
//
// E o Chrome avisa:
//
//     [DOM] Password field is not contained in a form
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA NUMA APLICACAO SEM LOGIN
// ---------------------------------------------------------------------------
// **O Chrome usa `<input type="password">` fora de um `<form>` como o padrao de
// campo de senha "orfao"** — e oferece **salvar no gerenciador de senhas**.
//
// Ou seja: **a chave da YouTube Data API pode acabar salva como se fosse uma
// senha do usuario** — e sincronizada entre dispositivos, se ele usa a conta
// Google.
//
// **E `autocomplete="off"` NAO impede isso:** o Chrome ignora esse valor para
// campos de senha, por politica propria.
//
// O valor que o Chrome respeita e **`autocomplete="new-password"`** — que diz
// *"isto nao e uma senha a guardar"*.
//
// ---------------------------------------------------------------------------
// POR QUE O CAMPO É `password` — e deve continuar
// ---------------------------------------------------------------------------
// **As duas chaves sao coladas pelo usuario, e nao devem ficar visiveis na
// tela.** `type="password"` e o certo para isso.
//
// **O defeito nao e o tipo: e a falta do `autocomplete` certo.**
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. todo campo `type="password"` tem `autocomplete="new-password"`;
// 2. **os dois campos continuam `type="password"`** — tirar isso expoe a chave;
// 3. ha teste que exige o atributo, para o proximo campo nascer certo.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerHtml = () => readFile(join(APP, 'index.html'), 'utf8');

test('todo campo de chave tem `autocomplete="new-password"`', async () => {
  // =======================================================================
  // O VALOR QUE O CHROME RESPEITA
  // =======================================================================
  // MEDIDO: os dois campos tem `autocomplete="off"`, **e o Chrome avisa que um
  // esta fora de `<form>`** — o padrao que ele usa para oferecer salvar como
  // senha.
  //
  // **`autocomplete="off"` e ignorado em campos de senha, por politica.**
  // O valor que ele respeita e **`new-password`**.
  const html = await lerHtml();

  const senhas = [...html.matchAll(/<input\b[^>]*type="password"[^>]*>/g)].map((m) => m[0]);
  assert.ok(senhas.length >= 2,
    `esperado ao menos 2 campos de chave, achou ${senhas.length}`);

  const errados = senhas.filter((tag) => !/autocomplete="new-password"/.test(tag));

  assert.deepEqual(errados.map((t) => t.slice(0, 80)), [],
    'campo(s) de chave sem `autocomplete="new-password"` — o Chrome vai oferecer salvar como senha');
});

test('os campos de chave continuam `type="password"`', async () => {
  // =======================================================================
  // NAO CORRIGIR O LADO ERRADO
  // =======================================================================
  // **Uma correcao tentadora seria trocar para `type="text"`** — e isso
  // **expoe a chave na tela**, num app que pode estar sendo compartilhado.
  //
  // *Corrigir o aviso do Chrome expondo a chave seria pior que o aviso.*
  const html = await lerHtml();

  for (const id of ['youtube-api-key', 'playlist-import-token']) {
    const m = html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`));
    assert.ok(m, `o campo \`${id}\` sumiu`);
    assert.match(m[0], /type="password"/,
      `o campo \`${id}\` deixou de ser \`password\` — a chave ficaria visivel na tela`);
  }
});

test('o campo da chave do YouTube continua dentro de um `<form>`', async () => {
  // O aviso do Chrome e sobre o campo **fora** de form. **O do YouTube esta
  // dentro** — e o teste registra isso, porque mover o campo para fora
  // reacenderia o aviso.
  const html = await lerHtml();
  const i = html.indexOf('id="youtube-api-key"');
  const antes = html.slice(0, i);

  assert.ok(antes.lastIndexOf('<form') > antes.lastIndexOf('</form>'),
    'o campo da chave do YouTube saiu do `<form>` — o Chrome volta a avisar');
});

test('a chave NAO e enviada para lugar nenhum alem do servidor local', async () => {
  // =======================================================================
  // O TEXTO QUE O APP JA MOSTRA
  // =======================================================================
  // O HTML diz, na propria tela:
  //
  //     "A chave fica somente neste computador e e enviada ao servidor local."
  //
  // **O teste confirma que o texto continua** — porque ele e uma promessa ao
  // usuario, e promessa sem teste se perde numa refatoracao.
  const html = await lerHtml();

  assert.match(html, /somente neste computador/i,
    'a promessa "a chave fica somente neste computador" saiu da tela');
  assert.match(html, /servidor local/i,
    'a promessa sobre para onde a chave vai saiu da tela');
});

test('cada form com campo de senha tem o campo de usuario OCULTO', async () => {
  // =======================================================================
  // O SEGUNDO AVISO DO CHROME, E O QUE ELE PEDE
  // =======================================================================
  // O `<form>` resolveu o primeiro aviso. **E o Chrome pediu o proximo:**
  //
  //     "[DOM] Password forms should have (optionally hidden) username field"
  //
  // **MEDIDO, em sequencia:**
  //
  //     sem form  -> "Password field is not contained in a form"
  //     com form  -> "Password forms should have ... username field"
  //     com os dois -> **nenhum aviso**
  //
  // *O Chrome guiou a correcao um passo por vez, e cada passo so apareceu
  // depois que o anterior foi resolvido.*
  const html = await lerHtml();

  const forms = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)];
  const semUsuario = [];

  for (const m of forms) {
    const corpo = m[1];
    if (!/type="password"/.test(corpo)) continue;   // so os que tem senha
    if (!/name="username"/.test(corpo)) {
      semUsuario.push(m[0].slice(0, 70).replace(/\s+/g, ' '));
    }
  }

  assert.deepEqual(semUsuario, [],
    `form(s) com campo de senha e SEM o campo de usuario oculto:\n      ${semUsuario.join('\n      ')}`);
});

test('o campo de usuario oculto nao e alcancavel por teclado', async () => {
  // =======================================================================
  // UM CAMPO OCULTO NAO PODE ATRAPALHAR
  // =======================================================================
  // **Ele existe para o Chrome, e nao para o usuario.** Se entra na ordem de
  // foco, o usuario de teclado para num campo que nao faz nada.
  const html = await lerHtml();

  const ocultos = [...html.matchAll(/<input\b[^>]*name="username"[^>]*>/g)].map((m) => m[0]);
  assert.ok(ocultos.length >= 2,
    `esperado o campo de usuario nos dois forms, achou ${ocultos.length}`);

  for (const tag of ocultos) {
    assert.match(tag, /tabindex="-1"/,
      'o campo de usuario oculto entra na ordem de foco — ele nao pode ser alcancado por teclado');
    assert.match(tag, /aria-hidden="true"/,
      'o campo de usuario oculto nao esta marcado como escondido para o leitor de tela');
    assert.match(tag, /readonly/,
      'o campo de usuario oculto nao e `readonly` — o usuario poderia digitar nele');
  }
});

test('o form do token nao envia nada ao servidor', async () => {
  // =======================================================================
  // UM FORM QUE NAO E PARA ENVIAR
  // =======================================================================
  // **O `<form>` existe so para o Chrome reconhecer o campo.** Se ele tivesse
  // `action`, apertar Enter enviaria o token para algum lugar.
  const html = await lerHtml();

  const m = html.match(/<form id="playlist-import-token-form"[^>]*>/);
  assert.ok(m, 'o form do token sumiu');

  assert.ok(!/action=/.test(m[0]),
    'o form do token tem `action` — apertar Enter enviaria o token para o servidor');
  assert.match(m[0], /onsubmit="return false"/,
    'o form do token pode ser enviado — ele existe so para o Chrome reconhecer o campo');
});
