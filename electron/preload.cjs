// JavaScript/Electron 44+ — ponte mínima para a interface.
//
// ===========================================================================
// POR QUE ESTE ARQUIVO E CommonJS (.cjs) E NAO ES MODULE (.mjs)
// ===========================================================================
// DESCOBERTO EM EXECUCAO REAL, 2026-10-20 — e os 703 testes nao podiam pegar:
//
//     Unable to load preload script: electron\preload.mjs
//     SyntaxError: Cannot use import statement outside a module
//
// Com `sandbox: true` (que este app usa, e que NAO deve ser afrouxado), o
// preload NAO e carregado como ES module — ele roda num contexto de sandbox
// que carrega o arquivo como script classico. Um `import` ali e erro de
// sintaxe, o script inteiro nao executa, e `window.roquetifyDesktop` NUNCA
// existe.
//
// EFEITO: tudo que passa por esta ponte estava morto. O `setMiniPlayer` ja
// existia antes e tambem nao funcionava. O download em arquivo que esta rodada
// implementou dependia dela para existir.
//
// POR QUE A SUITE NAO PEGOU: `node --test` roda os modulos em Node puro, onde
// `.mjs` e ES module e `import` funciona. O erro so aparece dentro do Electron,
// com sandbox ligado. **Teste unitario nao substitui execucao no runtime real.**
//
// A ALTERNATIVA SERIA `sandbox: false` para poder usar `.mjs`. Isso entregaria
// acesso a Node no renderer — que e exatamente o que `sandbox: true` existe
// para impedir. Nao vale a pena trocar isolamento por conveniencia de sintaxe.

const { contextBridge, ipcRenderer } = require("electron");

// ===========================================================================
// A VERSAO VEM POR IPC — e nao do `package.json` com `require`
// ===========================================================================
// **MEDIDO EM EXECUCAO REAL, 2026-10-21 — e foi o experimento de uma variavel
// que provou, com o antes, o depois e o antes de novo:**
//
//     A) o preload COMO ESTAVA ..... `undefined | true | sem objeto`
//     B) SEM o `require("../package.json")`
//                                ... `object | false | platform,version,
//                                     setMiniPlayer,salvarDownload,abrirPastaDownloads`
//     C) RESTAURADO (controle) ..... `undefined | true | sem objeto`
//
// > ***A mudanca alterou o resultado, e o controle o devolveu.***
//
// **A linha era esta:**
//
//     const { version } = require("../package.json");     <<< O DEFEITO
//
// *Com `sandbox: true`, o preload roda num contexto onde `require` de **modulo
// embutido** (`electron`) funciona — e `require` de **arquivo do projeto** nao.
// Ele estoura, **o arquivo inteiro nao executa**, e `window.roquetifyDesktop`
// **nunca existe**.*
//
// ***E o defeito e o MESMO que ja tinha sido corrigido uma linha acima:***
// *o `preload.mjs` → `preload.cjs` foi a correcao do `import`; este era o
// `require` de arquivo.* **A causa era a mesma familia; a linha era outra.**
//
// ---------------------------------------------------------------------------
// E POR QUE NAO E `process.versions.electron`
// ---------------------------------------------------------------------------
// **Porque o numero que a tela mostra e a versao DO APP** — *`"Desktop 5.1.0 ·
// win32"` — e nao a do Electron.*
//
// *E foi exatamente esse o defeito que motivou a ler o `package.json` antes:*
// **estava escrito `"4.0.0"` enquanto o pacote era `5.1.0`, e o app dizia ao
// usuario uma versao que nao era a dele.**
//
// **A correcao mantem o valor unico (o `package.json`) e troca o CANAL:** *o
// processo principal le o arquivo — onde o `require` de arquivo funciona
// normalmente — e o preload o busca por IPC.*
const versaoDoApp = ipcRenderer.invoke("roquetify:versao").catch(() => "");

contextBridge.exposeInMainWorld("roquetifyDesktop", Object.freeze({
  platform: process.platform,
  // **Uma Promise.** *O `app.js` a resolve quando precisar — e se ela falhar,
  // a tela mostra o que der, em vez de a ponte inteira nao existir.*
  versao: versaoDoApp,
  setMiniPlayer: (enabled) => ipcRenderer.invoke("roquetify:set-mini-player", enabled === true),
  setAlwaysOnTop: (ativo) => ipcRenderer.invoke("roquetify:set-always-on-top", ativo === true),

  // ---------------------------------------------------------------------------
  // DOWNLOAD EM ARQUIVO DE VERDADE
  // ---------------------------------------------------------------------------
  // A interface NAO escolhe pasta e NAO monta caminho. Ela manda metadados e
  // bytes; o processo principal aplica as quatro guardas (travessia,
  // reservados, tamanho, colisao) e decide o nome final.
  //
  // `bytes` precisa ser um Uint8Array: o structured clone do IPC transporta
  // ArrayBuffer nativamente, sem serializar para JSON (que inflaria o tamanho
  // e perderia precisao em binario).
  //
  // Devolve `{ ok, caminho, nome, pasta, bytes }` ou `{ ok: false, erro }`.
  salvarDownload: (pedido) => ipcRenderer.invoke("roquetify:salvar-download", pedido),
  abrirPastaDownloads: () => ipcRenderer.invoke("roquetify:abrir-pasta-downloads"),

  // =========================================================================
  // O `#927` — *LISTAR os downloads: *a peca que faltava, exposta*
  // =========================================================================
  // ***MEDIDO na ronda 346:*** *existia o canal de ESCRITA e o de ABRIR —
  // *e **nao** existia o de **LEITURA** — *e logo o filtro «Baixadas local»
  // *nao tinha **como saber** o que esta na pasta.*
  //
  // > ### ***"E o `#929`: *um canal que o renderer **nao alcanca** é um canal
  // > ### **morto** — *e é o `#192`: *uma correccao que **nao vence** nao é
  // > ### correccao."***
  //
  // ***O que devolve:***
  //
  //     `{ ok: true, pasta, nomes: ["Artista - Titulo.mp3", …], total: N }`
  //
  // *So os **nomes** — *nada do conteudo *— *e so **ficheiros** (o main filtra
  // por `isFile()`). *E se a pasta nao existir, *`nomes: []` *com `ok: true`.
  // =========================================================================
  listarDownloads: () => ipcRenderer.invoke("roquetify:listar-downloads"),

  // =========================================================================
  // O `#2044` — *e o MENU do topo precisa de chegar a pagina*
  // =========================================================================
  // ***O menu vive no processo principal*** *(`criarOMenuDoApp`, *no `main.mjs`)
  // *— *e o painel de ajuda vive na **pagina** (`#ajuda-panel`).*
  //
  // > ### ***"E o `#2045`: *sem esta ponte, o item «Ajuda e atalhos» do menu
  // > ### **nao teria como** abrir o painel — *e seria mais um item vazio,
  // > ### como o `?` que ele mandou arrancar."***
  //
  // ***Como funciona:*** *o main faz `webContents.send("roquetify:menu", acao)`
  // *e o `app.js` ouve *e faz *— *`"ajuda"` abre o painel, *`"sobre"` mostra a
  // versao, *`"mini-player"` alterna.
  //
  // *Devolve uma funcao que **desinscreve** — *um ouvinte que nao se pode tirar
  // e um ouvinte que se acumula.*
  // =========================================================================
  aoEscolherNoMenu: (chamada) => {
    if (typeof chamada !== "function") return () => {};
    const ouvinte = (_evento, acao) => chamada(String(acao || ""));
    ipcRenderer.on("roquetify:menu", ouvinte);
    return () => ipcRenderer.removeListener("roquetify:menu", ouvinte);
  }

  ,

  // =========================================================================
  // O #2103 — *os controles da JANELA PROPRIA (sem barra do sistema)*
  // =========================================================================
  // ***O operador escolheu rame: false*** *— *e a janela deixa de ter os
  // botoes do Windows. *Estes dois canais sao o que os substitui.*
  //
  // *O cao recebe um dos tres nomes conhecidos; *o estado so responde.*
  // *Nenhum deles le ou escreve ficheiros — *e os dois passam pela mesma guarda
  // de origem no processo principal (eioDoApp).*
  // =========================================================================
  janelaAcao: (acao, valor) => {
    if (acao && typeof acao === "object" && !Array.isArray(acao)) {
      const valObj = typeof acao.valor === "boolean"
        ? { valor: acao.valor }
        : (typeof acao.valor === "string" && acao.valor.length <= 32 ? { valor: acao.valor } : {});
      return ipcRenderer.invoke("roquetify:janela:acao", {
        acao: String(acao.acao || ""),
        ...valObj,
      });
    }
    if (typeof valor === "boolean") {
      return ipcRenderer.invoke("roquetify:janela:acao", String(acao || ""), valor);
    }
    if (typeof valor === "string" && valor.length <= 32) {
      return ipcRenderer.invoke("roquetify:janela:acao", String(acao || ""), valor);
    }
    return ipcRenderer.invoke("roquetify:janela:acao", String(acao || ""));
  },
  janelaEstado: () => ipcRenderer.invoke("roquetify:janela:estado"),
  configurarNativo: (acao, valor) => (
    typeof valor === "boolean"
      ? ipcRenderer.invoke("roquetify:janela:acao", String(acao || ""), valor)
      : ipcRenderer.invoke("roquetify:janela:acao", String(acao || ""))
  ),
  atualizarEstadoPlayer: (estado) => ipcRenderer.invoke("roquetify:estado-player", estado),
  escolherPastaMusicas: () => ipcRenderer.invoke("roquetify:escolher-pasta-musicas"),

  // =========================================================================
  // O `#2211` — *e a janela AVISA quando muda de estado*
  // =========================================================================
  // ***MEDIDO na ronda 58:*** *a janela estava **maximizada** e o botao dizia
  // «Maximizar», *com o `□` simples *— *porque o estado so era lido **uma
  // vez**, *no arranque, *e a janela **muda depois** (o Electron maximiza-a a
  // seguir ao `ready-to-show`).*
  //
  // > ### ***"E a `#247`: *ler o estado **uma vez** nao chega — *ele
  // > ### **muda**, *e quem o muda e o **sistema**."***
  //
  // ***E o `main` emite `roquetify:janela:mudou`*** *nos eventos `maximize`,
  // `unmaximize`, `restore`, `focus` e os de ecra inteiro — *e entrega o
  // **mesmo** objecto que o `janelaEstado` devolve.*
  //
  // *Devolve a funcao que desinscreve: *um ouvinte que nao se pode tirar e um
  // ouvinte que se acumula.*
  // =========================================================================
  aoMudarAJanela: (chamada) => {
    if (typeof chamada !== "function") return () => {};
    const ouvinte = (_evento, estado) => chamada(estado);
    ipcRenderer.on("roquetify:janela:mudou", ouvinte);
    return () => ipcRenderer.removeListener("roquetify:janela:mudou", ouvinte);
  },

  // Ponte RFC 8252 (OAuth no navegador externo do sistema) + foco na janela do app.
  abrirUrlExterna: (url) => ipcRenderer.invoke("roquetify:abrir-url-externa", String(url || "")),
  focarJanela: () => ipcRenderer.invoke("roquetify:focar-janela")
}));