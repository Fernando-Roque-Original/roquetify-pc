// language: JavaScript
//
// O QUE O APP PRECISA DO RUNTIME — e o que sobra
// ---------------------------------------------------------------------------
// MEDIDO no pacote de 20/10:
//
//     app.asar (o Roquetify inteiro)   1,1 MB   <- 2% do total
//     Electron e suas DLLs            54,5 MB   <- 98%
//     .exe portable                   95,8 MB
//
// **Nao ha gordura no app para cortar.** O que da para reduzir e o runtime — e
// cada corte tem um preco.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. `icudtl.dat` NAO pode ser cortado — o app usa `Intl` com `pt-BR`;
// 2. `LICENSES.chromium.html` NAO pode ser cortado — obrigacao legal;
// 3. `ffmpeg.dll` NAO pode ser cortado — decodificador de audio do Electron;
// 4. se `electronLanguages` for restringido, `pt-BR` tem de estar na lista.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Os fontes que a interface usa. */
async function fontes(pasta = 'src') {
  const caminho = join(APP, pasta);
  const nomes = await readdir(caminho).catch(() => []);
  const saida = [];
  for (const nome of nomes.filter((n) => /\.(mjs|js)$/.test(n))) {
    saida.push(await readFile(join(caminho, nome), 'utf8'));
  }
  return saida;
}

test('o app usa `Intl` com locale explicito — `icudtl.dat` e obrigatorio', async () => {
  // Sem os dados do ICU, `Intl.DateTimeFormat("pt-BR")` cairia para o padrao
  // do sistema — e a data do historico mudaria de formato conforme o
  // computador. 10,4 MB para a data sair sempre igual.
  const textos = await fontes();
  const usos = textos.flatMap((t) => [...t.matchAll(/Intl\.\w+\(["']([\w-]+)["']/g)].map((m) => m[1]));

  if (usos.length === 0) return; // se um dia nao usar, o corte passa a ser possivel

  assert.ok(usos.every((l) => l === 'pt-BR'),
    `o app usa Intl com locale fixo; achou: ${[...new Set(usos)].join(', ')}`);
});

test('o `main` nao cria menu nativo — os `locales` do Chromium nao aparecem', async () => {
  // Os ficheiros `.pak` de `locales/` traduzem os menus de contexto do Chromium
  // (copiar, colar, inspecionar). O Roquetify **nao os expoe**: `autoHideMenuBar:
  // true` e nenhuma chamada a `Menu`/`setApplicationMenu`/`contextMenu`.
  //
  // Isso e o que torna seguro restringir `electronLanguages`.
  //
  // ===========================================================================
  // O `#2068` — *e esta guarda procurava a PALAVRA `Menu`, e nao a CHAMADA*
  // ===========================================================================
  // ***MEDIDO na ronda 15:*** *um **comentario** que explica porque o app nao
  // usa menu nativo *— *a escrever `locales/` e a palavra `Menu` *— *fazia a
  // guarda **cair** *— *embora o app **nao** criasse menu nenhum.*
  //
  // > ### ***"E a `#243`: *a guarda nao distinguia «**usar** o `Menu`» de
  // > ### «**mencionar** a palavra» — *e uma guarda que mata a **documentacao**
  // > ### da regra que defende e uma guarda ao **contrario**."***
  //
  // ***E o que ela quer proibir e o **menu nativo**:*** *a chamada que o
  // **cria** (`buildFromTemplate`) *e a que o **poe** (`setApplicationMenu`).
  // *E o que ela **permite**: `autoHideMenuBar: true` *— *que e como o app
  // **esconde** o menu por omissao do Electron.
  //
  // ***E ha um caso que parece contradizer isto e nao contradiz:***
  // `Menu.setApplicationMenu(null)` **poe** um menu *— *vazio — *para o tirar
  // do ecra. *Essa chamada **existe mesmo** e e para ficar: *um `?` que nao faz
  // nada era o defeito. *Logo a guarda verifica as duas coisas em separado:
  // **nao construir** menu, *e *— *se mexer no menu de aplicacao — *so o pode
  // fazer para o **anular**. *Uma chamada a `setApplicationMenu` sem `null`
  // continua a fazer a guarda cair, *que e o que interessa.*
  // ===========================================================================
  const fonte = await readFile(join(APP, 'electron', 'main.mjs'), 'utf8');
  assert.ok(!/Menu\s*\.\s*buildFromTemplate/.test(fonte),
    'o main CONSTROI um menu nativo — restringir `electronLanguages` deixaria de ser seguro');
  const porDoMenu = [...fonte.matchAll(/setApplicationMenu\s*\(([^)]*)\)/g)];
  assert.ok(porDoMenu.every((m) => /^\s*null\s*$/.test(m[1])),
    'o main POE um menu de aplicacao que nao e nulo — os `locales` do Chromium passariam a aparecer');
  assert.ok(!/contextMenu/.test(fonte),
    'o main expoe menu de contexto do Chromium');
});

test('os arquivos que NAO podem ser cortados estao identificados', async () => {
  // Guarda de documentacao: se alguem for otimizar o pacote, estes tres
  // precisam de um aviso que ele encontre.
  const fonte = await readFile(
    join(APP, 'sondas', 'medir-tamanho-do-pacote.mjs'), 'utf8').catch(() => null);
  if (fonte === null) return; // a sonda ainda nao existe

  for (const arquivo of ['LICENSES.chromium.html', 'icudtl.dat', 'ffmpeg.dll']) {
    assert.ok(fonte.includes(arquivo),
      `a sonda de tamanho tem de avisar sobre \`${arquivo}\``);
  }
});

test('se `electronLanguages` for restringido, `pt-BR` esta na lista', async () => {
  const pkg = JSON.parse(await readFile(join(APP, 'package.json'), 'utf8'));
  const idiomas = pkg.build?.electronLanguages;
  if (idiomas === undefined) return; // nao restringido: nada a conferir

  assert.ok(Array.isArray(idiomas), '`electronLanguages` tem de ser uma lista');
  assert.ok(idiomas.includes('pt-BR'),
    'restringir os idiomas sem `pt-BR` quebraria a internacionalizacao do app');
});
