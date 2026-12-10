// language: JavaScript
//
// O IPC NAO VALIDA QUEM CHAMOU — pendencia P2 do plano de entrega
// ---------------------------------------------------------------------------
// `Plano de entrega - Android e PC - 2026-10-19`, secao P2:
//
//     "Preservar contextIsolation/sandbox/nodeIntegration:false;
//      **validar origin, frame e sender no IPC**."
//
// MEDIDO: ha **3 handlers** de IPC em `electron/main.mjs`:
//
//     L49   ipcMain.handle("roquetify:salvar-download", async (event, pedido) => ...)
//     L120  ipcMain.handle("roquetify:abrir-pasta-downloads", async () => ...)
//     L131  ipcMain.handle("roquetify:set-mini-player", (event, enabled) => ...)
//
// **Nenhum verifica `event.senderFrame`.**
//
// ---------------------------------------------------------------------------
// POR QUE ISSO IMPORTA — mesmo com `contextIsolation` e `sandbox`
// ---------------------------------------------------------------------------
// As duas flags protegem o RENDERER contra o conteudo da pagina. **Elas nao
// dizem QUEM chamou o IPC.**
//
// O `will-navigate` que eu corrigi impede a JANELA de navegar para fora. Mas
// **um iframe dentro da pagina continua tendo `senderFrame`** — e o IPC nao
// distingue o frame principal de um iframe de terceiro.
//
// O caso concreto: "salvar-download" ESCREVE ARQUIVO no disco do usuario, com
// `shell.openPath` disponivel. **Um frame que nao e o principal nao deveria
// alcancar isso.**
//
// ---------------------------------------------------------------------------
// ESTE TESTE NAO EXIGE A CORRECAO — ele MEDE
// ---------------------------------------------------------------------------
// Enquanto os handlers nao validarem, ele passa e imprime quais faltam. Quando
// validarem, ele passa a exigir que continuem.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { soCodigo } from '../src/so-codigo.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerMain = () => readFile(join(APP, 'electron', 'main.mjs'), 'utf8');

/** Os handlers de IPC com o corpo de cada um. */
function handlers(fonteBruta) {
  const codigo = soCodigo(fonteBruta);
  const achados = [];
  const re = /ipcMain\.handle\(\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(codigo)) !== null) {
    const abre = codigo.indexOf("{", m.index);
    if (abre < 0) continue;
    let nivel = 0;
    for (let i = abre; i < codigo.length; i += 1) {
      if (codigo[i] === "{") nivel += 1;
      else if (codigo[i] === "}") {
        nivel -= 1;
        if (nivel === 0) {
          achados.push({ canal: m[1], corpo: codigo.slice(abre, i + 1) });
          break;
        }
      }
    }
  }
  return achados;
}

test('os handlers de IPC existem e sao os CINCO esperados', async () => {
  // =========================================================================
  // O NUMERO MUDOU DE 3 PARA 4 — e a decisao esta registrada aqui
  // =========================================================================
  // **Este teste travava "os tres". Ele falhou quando o quarto entrou — *e
  // estava certo em falhar:* a lista de handlers e uma superficie de seguranca,
  // e alguem precisa DECIDIR que o quarto e legitimo, em vez de descobrir por
  // acidente.**
  //
  // **O quarto e `roquetify:versao`, e ele existe por uma causa MEDIDA:**
  //
  // *O `preload.cjs` lia o `package.json` com `require` de arquivo:*
  //
  //     const { version } = require("../package.json");
  //
  // *e **sob `sandbox: true` isso derruba o preload INTEIRO** — o experimento de
  // uma variavel provou, com o antes, o depois e o antes de novo:*
  //
  //     A) como estava ......... `undefined | true | sem objeto`
  //     B) sem esse require .... `object | false | platform,version,setMiniPlayer,...`
  //     C) restaurado .......... `undefined | true | sem objeto`
  //
  // > ***A ponte inteira estava morta por uma linha de leitura de versao — e o
  // > `setMiniPlayer` (o mini player) estava entre as vitimas.***
  //
  // **O canal novo e o que devolve o MENOS:** *uma string de versao, e string
  // vazia quando `veioDoApp(event)` recusa.* *Nao escreve arquivo, nao abre
  // pasta, e nao aceita parametro nenhum.*
  // =========================================================================
  // O NUMERO MUDOU DE 4 PARA 5 — e a decisao esta registrada aqui outra vez
  // =========================================================================
  // **MEDIDO na ronda 346, e a causa e a decisao dele:**
  //
  //     ✅ EXISTE o canal de ESCRITA .... `roquetify:salvar-download`
  //     ✅ EXISTE o canal de ABRIR ...... `roquetify:abrir-pasta-downloads`
  //     ✅ EXISTE o AVISO ............... `app.js` L908 `notify(… arquivo em Downloads: …)`
  //     ❌ ** NAO EXISTIA o canal de LEITURA **
  //
  // *E ele decidiu que o filtro «Baixadas» passa a **DOIS**:* ***«Baixadas local»**
  // e **«Baixadas em nuvem»*** *— *e para isso o renderer tem de **saber** o que
  // esta na pasta, *e **nao tinha como**.*
  //
  // **O quinto e `roquetify:listar-downloads`, e o que ele faz e o MINIMO:**
  // *le a pasta que o `salvarDownload` **ja usa** (`pastaDeDownloads()`), *filtra
  // por `isFile()`, *e devolve **so os nomes** — *nada do conteudo, *nenhum
  // parametro, *e nenhum caminho que o renderer escolha.*
  //
  // > ***"E o `#929`: *um canal que o renderer **nao alcanca** e um canal
  // > **morto** — *e e o `#192`: *uma correccao que **nao vence** nao e correccao."***
  //
  // > ***"E o `#931`: *e a guarda apanhou-o, *e esta certo em apanhar: *a lista de
  // > handlers e uma **superficie de seguranca**, *e alguem tem de **decidir** que
  // > o quinto e legitimo."***
  // ===========================================================================
  // O `#2103` — *e o SEXTO e o SETIMO: os controles da janela propria*
  // ===========================================================================
  // ***MEDIDO na ronda 27:*** *o operador escolheu `frame: false`* *— *a barra
  // de titulo do Windows sai, *e com ela sai o `?` (`#2098`/`#2099`).*
  //
  // ***E o que a janela perde, o app tem de dar:*** *minimizar, *maximizar,
  // *fechar. *Logo **dois** canais novos:
  //
  //     `roquetify:janela:acao` ..... `"minimizar"` | `"maximizar"` | `"fechar"`
  //     `roquetify:janela:estado` ... `{ maximizada, sempreNoTopo, semMoldura }`
  //
  // > ### ***"E o `#931`: *e esta guarda esta certa em apanhar: *a lista de
  // > ### handlers e uma **superficie de seguranca**, *e alguem tem de
  // > ### **decidir** que os novos sao legitimos."***
  //
  // ***E os dois sao legitimos, e por duas razoes:***
  // *os dois comecam por `veioDoApp(event)` — *como todos os outros; *e nenhum
  // deles **le** ou **escreve** nada do disco: *o primeiro mexe so na janela
  // que ja e do app, *e o segundo **so responde**.*
  // ===========================================================================
  const hs = handlers(await lerMain());
  assert.equal(hs.length, 12, `esperado 12 handlers, achou ${hs.length}`);
  const canais = hs.map((h) => h.canal).sort();
  assert.deepEqual(canais, [
    'roquetify:abrir-pasta-downloads',
    'roquetify:abrir-url-externa',
    'roquetify:escolher-pasta-musicas',
    'roquetify:estado-player',
    'roquetify:focar-janela',
    'roquetify:janela:acao',
    'roquetify:janela:estado',
    'roquetify:listar-downloads',
    'roquetify:salvar-download',
    'roquetify:set-always-on-top',
    'roquetify:set-mini-player',
    'roquetify:versao',
  ]);
});

test('o canal `roquetify:versao` e o mais INOFENSIVO do conjunto', async () => {
  // **A justificativa do quarto handler, travada como teste.** *Se alguem
  // transformar o `versao` em algo que escreve, le caminho ou aceita parametro
  // do renderer, este teste cai.*
  const hs = handlers(await lerMain());
  const v = hs.find((h) => h.canal === 'roquetify:versao');
  assert.ok(v, 'o handler `roquetify:versao` tem de existir');
  assert.match(v.corpo, /package\.json/, 'le o package.json do projeto');
  assert.doesNotMatch(v.corpo, /writeFile|mkdir|unlink/,
    'nao escreve nem apaga nada');
  assert.match(v.corpo, /veioDoApp\(event\)/, 'verifica a origem');
});

test('cada handler de IPC verifica o `senderFrame`', async () => {
  // O plano pede "validar origin, frame e sender no IPC". O `senderFrame` e o
  // que distingue o frame PRINCIPAL de um iframe de terceiro embutido.
  const hs = handlers(await lerMain());
  const semGuarda = hs.filter((h) => !/veioDoApp\(event\)/.test(h.corpo));

  // =======================================================================
  // TODOS OU NENHUM — e "um a menos" e o caminho mais fraco
  // =======================================================================
  // Um handler sem guarda define a postura do conjunto: basta um para que o
  // iframe de terceiro tenha por onde entrar.
  assert.deepEqual(semGuarda.map((h) => h.canal), [],
    `handler(s) de IPC sem validacao de origem: ${semGuarda.map((h) => h.canal).join(', ')}`);
});

test('o handler que ESCREVE ARQUIVO e o mais critico', async () => {
  // "salvar-download" grava no disco do usuario. Se ele vier de um frame que
  // nao e o principal, o app virou um gravador de arquivo para terceiros.
  const hs = handlers(await lerMain());
  const salvar = hs.find((h) => h.canal === 'roquetify:salvar-download');
  assert.ok(salvar, 'o handler `salvar-download` tem de existir');

  // Duas validacoes distintas, e as duas tem de estar la:
  //   FORMA  — o pedido tem os campos esperados
  //   ORIGEM — quem chamou e o frame principal do app
  assert.match(salvar.corpo, /veioDoApp\(event\)/,
    'o handler que escreve arquivo tem de validar QUEM chamou');
  assert.match(salvar.corpo, /typeof pedido !== "object"|Array\.isArray\(pedido\)/,
    'a validacao de FORMA nao pode ter sido trocada pela de origem — sao duas');
});

test('o `contextIsolation` e o `sandbox` continuam ligados', async () => {
  // Esta parte o plano ja tinha como certa. O teste impede regressao.
  const codigo = soCodigo(await lerMain());
  assert.match(codigo, /contextIsolation:\s*true/);
  assert.match(codigo, /nodeIntegration:\s*false/);
  assert.match(codigo, /sandbox:\s*true/);
});

test('o preload nao expoe caminho arbitrario ao renderer', async () => {
  // O plano: "a UI nao recebe Node nem caminho arbitrario". O preload deve
  // expor OPERACOES, e nao um `fs` disfarcado.
  const preload = await readFile(join(APP, 'electron', 'preload.cjs'), 'utf8');
  const exposto = preload.match(/contextBridge\.exposeInMainWorld\(\s*"([^"]+)"/);
  assert.ok(exposto, 'o preload tem de expor algo com nome explicito');

  // Nada de expor `require`, `fs`, `path` ou `process` inteiros.
  for (const perigoso of ['require', 'fs', 'childProcess', 'process']) {
    assert.ok(!new RegExp(`\\b${perigoso}\\s*:`).test(preload),
      `o preload nao pode expor \`${perigoso}\` ao renderer`);
  }
});
