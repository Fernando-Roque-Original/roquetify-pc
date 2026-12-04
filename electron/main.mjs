// JavaScript/Electron 38+/Windows x64 — processo principal do Roquetify Desktop.
import { app, BrowserWindow, Menu, ipcMain, shell } from "electron";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { startRoquetifyServer } from "../server.mjs";
import { nomeDeArquivo, nomeSemColisao, validarTamanho, extensaoDe } from "../src/download-nome.mjs";
import { comTagId3, metadadosDoItem, podeEscreverTag } from "../src/tags-de-audio.mjs";
import { converterComFfmpeg, normalizarFormato } from "./converter-audio.mjs";

const here = dirname(fileURLToPath(import.meta.url));

// ===========================================================================
// 2026-10-28 — O CAMINHO DO FFPEG, e porque ele tem de estar FORA do asar
// ===========================================================================
// O operador: «alguns downloads estao vindo em m4a e ai nao da pra escutar
// as musicas baixadas se nao vir em mp3».
//
// MEDIDO com o ffprobe: os dois `.m4a` do disco estao PERFEITOS (codec aac,
// 210.57 s, sem um erro). O defeito esta no leitor DELE, e a cura e converter.
//
// Um `.exe` nao corre de dentro de um asar. Logo `bin/` esta no `asarUnpack`
// do package.json, e o caminho tem duas formas:
//
//     desenvolvimento .... <APP>/bin/ffmpeg.exe
//     empacotado ......... <resources>/app.asar.unpacked/bin/ffmpeg.exe
//
// A procura devolve o primeiro que existir, ou null. E null NAO e erro:
// o download segue, e a resposta diz «sem conversao».
// ===========================================================================
function caminhoDoFfmpeg() {
  // ***A ORDEM IMPORTA, E ERA O DEFEITO.***
  //
  // *MEDIDO, com o app instalado, na resposta do IPC:*
  //
  //     spawn C:\...\resources\***app.asar***\bin\ffmpeg.exe  ENOENT
  //
  // *O ficheiro esta' em `resources\app.asar.**unpacked**\bin\`.* *O primeiro
  // candidato (`join(here, "..", "bin", …)`) resolve, do `main` dentro do asar,
  // para `resources\app.asar\bin\` — *que **nunca** existe, porque um `.exe` nao
  // corre de dentro de um asar.*
  //
  // > ### ***«O `existsSync` devia ter recusado… e o caminho devolvido veio de
  // > ### um `existsSync` que **passou**»*** *— *o que so' se explica por o
  // > primeiro candidato dar `true` por engano dentro do Electron.
  //
  // ***Logo o `.unpacked` vem PRIMEIRO***, e o caminho de desenvolvimento
  // (`<APP>/bin/`) fica em segundo — *onde so' o primeiro faz sentido.*
  const empacotado = process.resourcesPath
    ? join(process.resourcesPath, "app.asar.unpacked", "bin", "ffmpeg.exe")
    : null;
  const desenvolvimento = join(here, "..", "bin", "ffmpeg.exe");
  const candidatos = [empacotado, desenvolvimento].filter(Boolean);
  for (const c of candidatos) {
    try { if (existsSync(c)) return c; } catch { /* segue */ }
  }
  return null;
}
let appServer;

// ===========================================================================
// O `#2101` — A JANELA NASCE SEM A BARRA DO SISTEMA — *e e uma constante so*
// ===========================================================================
// ***O operador escolheu, depois de eu lhe mostrar o que o `?` era:***
//
// > ### ***"frame: false — barra própria, como o Spotify"***
//
// ***E o `#2098` mediu a razao:*** *a janela tinha `WS_CAPTION` e `WS_SYSMENU`,
// *e o `?` e o botao de ajuda dessa barra *— *do **Windows**, *nao do app.*
//
// ***Porque uma CONSTANTE, e nao `frame: false` solto:*** *porque o renderer
// precisa de saber se deve desenhar os controlos proprios *— *e a resposta
// vem **daqui** (`roquetify:janela:estado`). *Duas verdades sobre a mesma coisa
// e o defeito que este app mais tem.*
// ===========================================================================
const SEM_MOLDURA = true;

// ===========================================================================
// A PORTA DE DEPURACAO — para MEDIR o app de verdade, e nao uma simulacao
// ===========================================================================
// **Por que ela existe (2026-10-21):** *as sondas em Chromium headless mediam
// um `.player-dock` que estava `hidden` — porque o app so mostra o dock quando
// ha faixa tocando, e **o headless bloqueia o autoplay**.*
//
// > *A sonda media um player que nao deveria aparecer, e concluia
// > "biblioteca INVISIVEL" — que no mini player e o comportamento CERTO.*
//
// **E a janela de verdade e `420x236`** (`setMinimumSize`), *com o
// `setMinimumSize` do Windows interferindo — o que um `set_viewport_size` do
// Playwright **nao** reproduz: ele muda a PAGINA, e nao a JANELA.*
//
// ---------------------------------------------------------------------------
// A PORTA E `9333`, E NAO `9222` — medido
// ---------------------------------------------------------------------------
// *O `9222` e a porta PADRAO do Chrome/Electron, e **ela colide**:*
//
//     porta 9222 LISTEN ....... pid 22368  **Spotify**
//                              (o proprio autor subiu com --remote-debugging-port)
//
// **E o sintoma de uma colisao e ruim:** *o Electron **nao** abre a dele, ou
// abre noutra — e quem tenta conectar acha **o outro app**, sem erro nenhum.*
// *Foi o que aconteceu: "por que agora aparece debug?" — **era o Spotify.***
//
// > *Uma porta propria nao tem esse problema nunca.*
//
// **Ligar:**
//     $env:ROQUETIFY_DEBUG = "1" ; npm run desktop
// *e o CDP fica em `http://127.0.0.1:9333`.*
//
// **E a flag da ORIGEM, que sem ela nao funciona** — *medido: o CDP abriu, e o
// WebSocket levou `403 Forbidden`:*
//
//     "Rejected an incoming WebSocket connection from the http://127.0.0.1:9333
//      origin. Use the command line flag --remote-allow-origins=... "
//
// *E a origem EXATA, e nao `*`:* **o `*` abriria a porta de depuracao para
// qualquer pagina do navegador** — *a porta ja e uma superficie a mais, e ela
// nao precisa ser uma porta escancarada.*
//
// **DESLIGADA POR PADRAO** — *sem a variavel, o app sobe exatamente como antes.*
// *Uma porta de depuracao aberta e uma superficie a mais; ela existe para
// medir, e nao para ficar.*
if (process.env.ROQUETIFY_DEBUG) {
  app.commandLine.appendSwitch("remote-debugging-port", "9333");
  app.commandLine.appendSwitch("remote-allow-origins", "http://127.0.0.1:9333");
  // *o autoplay e o que faz o dock sair do `hidden` — sem ele a medicao nao vale*
  app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
}
// A ORIGEM DO APP, guardada para o IPC poder conferir quem chamou.
// Fica numa variavel de modulo porque os handlers de IPC sao registrados ANTES
// de a janela existir — e precisam dela quando forem chamados, nao quando
// forem definidos.
let appOrigin = null;
const normalBounds = new WeakMap();

/**
 * DOWNLOAD EM ARQUIVO DE VERDADE — adicionado 2026-10-20
 * ===========================================================================
 * O PROBLEMA MEDIDO
 * ===========================================================================
 * O "download" do app grava em `CacheStorage` (src/offline-audio.mjs:113),
 * numa URL SINTETICA `/__roquetify_offline_audio__/...`. Isso NAO e arquivo:
 * vive na quota do navegador e some quando o usuario limpa os dados. O nome
 * do arquivo nem existe para o sistema operacional.
 *
 * ===========================================================================
 * A FRONTEIRA DE SEGURANCA
 * ===========================================================================
 * Aqui o RENDERER passa a influenciar um caminho de escrita em disco. As
 * quatro guardas vivem em `src/download-nome.mjs` (testadas por 19 casos, sem
 * depender de Electron):
 *
 *   1. travessia   — o nome e reduzido a UM segmento, sem separador
 *   2. reservados  — `<>:"/\|?*`, controle, `CON`/`NUL`/`COM1`...
 *   3. tamanho     — teto de 512 MiB por arquivo
 *   4. colisao     — nunca sobrescreve; acrescenta `(2)`, `(3)`...
 *
 * O renderer NAO escolhe a pasta. Ele nao ve a pasta. Ele manda metadados e
 * bytes; o main decide onde e com que nome.
 *
 * `sandbox: true` e `contextIsolation: true` continuam ligados na janela —
 * este canal NAO exige afrouxar nenhum dos dois.
 */
function pastaDeDownloads() {
  // `userData` e o diretorio que o Electron reserva para o app
  // (%APPDATA%\Roquetify no Windows). Fica ao lado dos dados do usuario e
  // sobrevive a atualizacao.
  return join(app.getPath("userData"), "Downloads");
}

// ===========================================================================
// AS MEDIDAS DA JANELA — o que o `WeakMap` nao guardava
// ===========================================================================
// O DEFEITO: `normalBounds` e um `WeakMap`, e **`WeakMap` morre com o
// processo.** O operador relatou *"o miniplayer esta quebrado"*, e a metade
// disto e do lado do main:
//
//   1. o usuario liga o mini player -> `480x190` com `alwaysOnTop`;
//   2. **fecha o app** — e as medidas de antes vao junto com a memoria;
//   3. reabre -> volta ao tamanho padrao, **e o "antes" se perdeu**;
//   4. ao desligar o mini player, **nao ha para onde voltar** — o
//      `normalBounds.get` devolve `undefined` e a janela fica em `980x680`.
//
// > *Guardar as medidas na memoria do processo e guardar ate a proxima vez que
// > alguem fechar a janela.*
//
// **E o `userData` ja era usado** para os downloads, e o comentario dele diz o
// motivo certo: *"fica ao lado dos dados do usuario e sobrevive a atualizacao"*.
// As medidas merecem o mesmo tratamento.
//
// O arquivo e pequeno e sem segredo: **quatro numeros**, e nada mais.
function arquivoDeJanela() {
  return join(app.getPath("userData"), "janela.json");
}

/**
 * Le as medidas guardadas.
 *
 * **Tudo o que nao for numero finito vira `null`** — um arquivo editado a mao
 * ou corrompido nao pode virar uma janela de tamanho impossivel. *O dado vem de
 * fora do processo, e por isso nao e de confianca.*
 */
async function lerJanelaSalva() {
  try {
    const bruto = await readFile(arquivoDeJanela(), "utf8");
    const dados = JSON.parse(bruto);
    const numeros = ["x", "y", "width", "height", "miniX", "miniY"];
    const limpo = {};
    for (const k of numeros) {
      const v = dados?.[k];
      limpo[k] = Number.isFinite(v) ? Math.round(v) : null;
    }
    return {
      normal: limpo.width && limpo.height ? { x: limpo.x, y: limpo.y, width: limpo.width, height: limpo.height } : null,
      // **O sinal tem de ser EXPLICITO, e nao a existencia de `miniX`.**
      // A primeira versao usava `miniX`/`miniY` como "estava em mini" — e eles
      // passam a existir depois do PRIMEIRO salvamento, **mesmo sem nunca ter
      // ligado o mini player.** A janela nasceria em mini para sempre.
      //
      // > *Um campo que sempre existe nao distingue nada.*
      mini: dados?.estavaEmMini === true,
      miniX: limpo.miniX,
      miniY: limpo.miniY,
    };
  } catch {
    // Primeira execucao: o arquivo nao existe. **E isso nao e erro.**
    return { normal: null, mini: null };
  }
}

async function salvarJanela(dados) {
  try {
    await mkdir(app.getPath("userData"), { recursive: true });
    await writeFile(arquivoDeJanela(), JSON.stringify(dados, null, 2), "utf8");
  } catch {
    // **Falhar aqui nao pode impedir o mini player de funcionar.** O tamanho e
    // conforto; a janela ja esta aberta.
  }
}

// ===========================================================================
// QUEM CHAMOU O IPC — a pendencia P2 do plano de entrega
// ===========================================================================
// `Plano de entrega - Android e PC`, secao P2:
//   "validar origin, frame e sender no IPC"
//
// MEDIDO: tres handlers, nenhum validando o chamador.
//
// **`contextIsolation` e `sandbox` protegem o RENDERER contra o conteudo da
// pagina. Elas nao dizem QUEM chamou.**
//
// O `will-navigate` impede a JANELA de navegar para fora — mas **um iframe
// dentro da pagina continua tendo `senderFrame`**, e sem esta guarda ele
// alcancaria `salvar-download`, que ESCREVE ARQUIVO no disco do usuario.
//
// NEGA POR PADRAO: sem origem conhecida, ou com URL invalida, a resposta e
// `false`. E o lado seguro — um app que recusa demais e um app que nao grava
// o arquivo de ninguem.
function veioDoApp(event) {
  if (!appOrigin) return false;
  try {
    const deOnde = new URL(event?.senderFrame?.url ?? "").origin;
    return deOnde === appOrigin;
  } catch {
    return false; // URL malformada nao e a origem do app
  }
}

/** A recusa padrao dos handlers — com canal, para o log dizer qual foi. */
function recusarPorOrigem(canal) {
  console.warn(`[Roquetify] IPC recusado: "${canal}" veio de um frame que nao e o app.`);
  return { ok: false, erro: "Origem nao autorizada." };
}

ipcMain.handle("roquetify:salvar-download", async (event, pedido) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:salvar-download");
  // 1. O pedido precisa ter a forma esperada. Nada de inferir campo ausente.
  if (!pedido || typeof pedido !== "object" || Array.isArray(pedido)) {
    return { ok: false, erro: "Pedido de download inválido." };
  }
  const { artista, titulo, id, mimeType, bytes } = pedido;

  // 2. Tamanho ANTES de materializar qualquer coisa. `bytes` chega como
  //    Uint8Array pelo structured clone do IPC.
  const tamanho = bytes?.byteLength ?? bytes?.length ?? 0;
  const vereditoTamanho = validarTamanho(tamanho);
  if (!vereditoTamanho.ok) return { ok: false, erro: vereditoTamanho.motivo };

  // 3. Nome seguro a partir dos METADADOS — nunca do que o renderer chamou de
  //    "nome de arquivo". `nomeDeArquivo` devolve null quando nao ha titulo
  //    aproveitavel; gravar `sem-titulo.m4a` esconderia qual faixa e.
  //
  // =======================================================================
  // 2026-10-28 — A EXTENSAO E' DO FORMATO FINAL, E NAO DO QUE A FONTE ENTREGOU
  // =======================================================================
  // MEDIDO no app instalado, depois da conversao ja' funcionar:
  //
  //     «conversao»: { «fez»: true, «formato»: «mp3» }
  //     «nome»: «SONDA - SONDA-DIAG [...].***mp3***»      <- a resposta dizia mp3
  //     «caminho»: «…\SONDA - SONDA-DIAG [...].***m4a***»  <- e o FICHEIRO era .m4a
  //
  // ***Um MP3 chamado `.m4a` e' o defeito do operador com outro nome.***
  //
  // A causa era a ORDEM: o nome (e a colisao, e o destino) eram calculados com o
  // `mimeType` da FONTE (`audio/mp4`), e a conversao vinha depois. Corrigir so'
  // o nome na resposta nao servia — o `writeFile` usa o `destino`.
  //
  // A cura: o `mimeType` que vai ao nome e' o do formato FINAL. `extensaoDe` ja'
  // sabe que `audio/mpeg` e' `.mp3` (download-nome.mjs:210), logo o nome, a
  // colisao e o destino nascem certos — *e a conversao pode ficar onde estava.*
  // =======================================================================
  const formatoDoArquivo = normalizarFormato(pedido.formato);
  const mimeDoNome = formatoDoArquivo === "mp3" ? "audio/mpeg" : mimeType;
  const base = nomeDeArquivo({ artista, titulo, id, mimeType: mimeDoNome });
  if (!base) return { ok: false, erro: "A faixa não tem título utilizável para nomear o arquivo." };

  try {
    const pasta = pastaDeDownloads();
    await mkdir(pasta, { recursive: true });

    // 4. Colisao: le o que ja existe e escolhe um nome livre. A leitura e do
    //    MAIN, nao do renderer — o renderer nao pode afirmar o que existe.
    const existentes = new Set(await readdir(pasta).catch(() => []));
    const nome = nomeSemColisao(base, existentes);

    const destino = join(pasta, nome);
    // Guarda final: o caminho resolvido precisa continuar DENTRO da pasta.
    // Redundante com o modulo de nome, e barato — e a ultima linha de defesa
    // antes da escrita.
    if (!join(destino).startsWith(join(pasta))) {
      return { ok: false, erro: "Destino de download fora da pasta permitida." };
    }

    // =======================================================================
    // A TAG — o arquivo sai com metadado, nao so com nome
    // =======================================================================
    // Sem isto, o arquivo baixado abre num player de terceiro mostrando
    // "faixa sem artista". O nome do arquivo diz uma coisa; o conteudo, nada.
    //
    // A DECISAO E DO MODULO, NAO DAQUI. `comTagId3` olha a assinatura REAL do
    // arquivo — se for Ogg, FLAC ou MP4, ele RECUSA com motivo, porque esses
    // formatos guardam o metadado dentro do container e escrever ID3 neles
    // produziria um arquivo que nao toca.
    //
    // A recusa NAO impede o download. Um arquivo sem tag e util; um arquivo
    // corrompido nao e. Por isso o veredito vai na resposta e a gravacao segue.
    const original = Buffer.from(bytes);

    // =======================================================================
    // 2026-10-28 — A CONVERSAO, antes da tag — e a ordem e deliberada
    // =======================================================================
    // O operador: «alguns downloads estao vindo em m4a e ai nao da pra escutar
    // as musicas baixadas se nao vir em mp3».
    //
    // MEDIDO com o ffprobe: os `.m4a` gravados estao PERFEITOS (aac, duracao
    // certa). O que falha e o leitor dele. Logo: converter, e o formato passa a
    // ser escolha dele nas Preferencias (omissao MP3).
    //
    // ORDEM: converter PRIMEIRO, marcar DEPOIS. O `comTagId3` olha a assinatura
    // real do arquivo — e ele RECUSA MP4 (o metadado vive no container). Marcar
    // o `.m4a` cru deixaria o arquivo com nome certo e sem metadado; marcar o
    // MP3 convertido e que da um arquivo com ID3 de verdade.
    //
    // Se o ffmpeg faltar ou falhar: `bytes` volta com os ORIGINAIS e o motivo e
    // viaja na resposta. Um download sem conversao e util; um download perdido
    // nao e.
    // =======================================================================
    const ffmpeg = caminhoDoFfmpeg();
    const conversao = ffmpeg
      ? await converterComFfmpeg({ ffmpeg, bytes: original, formato: formatoDoArquivo })
      : { ok: false, motivo: "ffmpeg não encontrado.", bytes: original, extensao: formatoDoArquivo };

    // O nome JA' tem a extensao certa (foi decidida acima, antes da colisao).
    // Se a conversao falhou, o ficheiro sai no formato da fonte — e a extensao do
    // nome tem de voltar a' dele, *senao um `.m4a` fica chamado `.mp3`.*
    const nomeFinal = conversao.ok
      ? nome
      : nome.replace(/\.[a-z0-9]{2,4}$/i, extensaoDe(mimeType));
    const destinoFinal = join(pasta, nomeFinal);
    // *a guarda continua a valer para o caminho FINAL*
    if (!join(destinoFinal).startsWith(join(pasta))) {
      return { ok: false, erro: "Destino de download fora da pasta permitida." };
    }

    const tag = comTagId3(conversao.bytes, metadadosDoItem({
      name: titulo,
      creator: artista,
      // O pedido carrega o que o renderer sabe; o que faltar fica ausente em
      // vez de virar string vazia no tag.
      ...pedido,
    }));

    await writeFile(destinoFinal, tag.bytes);
    return {
      ok: true, caminho: destinoFinal, nome: nomeFinal, pasta, bytes: tag.bytes.length,
      // O app pode dizer ao usuario se o arquivo saiu com metadado — e, quando
      // nao saiu, POR QUE. Silencio aqui viraria "o app nao marca as musicas".
      tag: { escreveu: tag.escreveu, motivo: tag.motivo, veredito: podeEscreverTag(conversao.bytes).familia },
      // A CONVERSAO tambem: se o ffmpeg faltou, o app diz «ficou em m4a» em vez
      // de o utilizador descobrir sozinho que o ficheiro nao abre.
      conversao: { fez: conversao.ok, formato: conversao.extensao, motivo: conversao.motivo ?? null },
    };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível gravar o arquivo: ${erro?.message ?? erro}` };
  }
});

/** Abre a pasta de downloads no explorador. So o MAIN conhece o caminho. */
ipcMain.handle("roquetify:abrir-pasta-downloads", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:abrir-pasta-downloads");
  try {
    const pasta = pastaDeDownloads();
    await mkdir(pasta, { recursive: true });
    await shell.openPath(pasta);
    return { ok: true, pasta };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível abrir a pasta: ${erro?.message ?? erro}` };
  }
});

// ===========================================================================
// E O `#921` — *LISTAR OS DOWNLOADS: *a peca que FALTAVA*
// ===========================================================================
// ***MEDIDO na ronda 346:***
//
//     ✅ EXISTE o canal de ESCRITA .... `roquetify:salvar-download`
//     ✅ EXISTE o canal de ABRIR ...... `roquetify:abrir-pasta-downloads`
//     ✅ EXISTE o AVISO ............... `app.js` L908 `notify(… arquivo em Downloads: …)`
//     ❌ ** NAO EXISTIA o canal de LEITURA ** — *e logo o filtro «Baixadas local»
//        *nao tinha **como saber** o que la esta*
//
// > ### ***"E o `#921`: *o filtro que ele escolheu exige **um canal novo**:
// > ### `roquetify:listar-downloads` — *que le a pasta e devolve os nomes."***
//
// > ### ***"E o `#922`: *e a peca e **pequena**: *o `L236` **ja faz `readdir`**
// > ### *— para a colisao de nomes."***
//
// > ### ***"E a RESPOSTA do renderer NAO é uma promessa so: *é a **lista de nomes**
// > ### *— e o `salvarDownload` **ja devolve** `{ caminho, nome, pasta, bytes }` *— *e
// ### logo o renderer pode cruzar o **nome** com o que esta na pasta."***
//
// ***E o que ela devolve, *e o que NAO devolve:***
//
//     { ok: true, pasta, nomes: ["Artista - Titulo.mp3", …], total: N }
//
// *So **regular files** (`withFileTypes`), *e so o **nome** — *nada do conteudo.
// *E se a pasta nao existir, *devolve `nomes: []` *com `ok: true`: *«nao ha pasta»
// *e «nao ha ficheiros» dao o **mesmo** ao utilizador, *e a distincao fica no `pasta`.
// ===========================================================================
ipcMain.handle("roquetify:listar-downloads", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:listar-downloads");
  try {
    const pasta = pastaDeDownloads();
    const entradas = await readdir(pasta, { withFileTypes: true }).catch(() => []);
    const nomes = entradas
      .filter((e) => e.isFile())
      .map((e) => e.name)
      .sort();
    return { ok: true, pasta, nomes, total: nomes.length };
  } catch (erro) {
    return { ok: false, erro: `Não foi possível listar a pasta: ${erro?.message ?? erro}` };
  }
});

// ===========================================================================
// A VERSAO DO APP, POR IPC — porque o preload NAO pode ler o `package.json`
// ===========================================================================
// **MEDIDO, 2026-10-21:** *o `preload.cjs` fazia*
//
//     const { version } = require("../package.json");
//
// *e **o preload inteiro nao carregava** — `window.roquetifyDesktop` vinha
// `undefined` no renderer.*
//
//     A) como estava ......... `undefined | true | sem objeto`
//     B) sem esse require .... `object | false | platform,version,setMiniPlayer,...`
//     C) restaurado .......... `undefined | true | sem objeto`
//
// *Com `sandbox: true`, `require` de **modulo embutido** funciona; `require` de
// **arquivo do projeto**, nao.*
//
// > ***A ponte inteira estava morta por causa de UMA linha de leitura de
// > versao.*** *E o `setMiniPlayer` — o mini player — estava entre as vitimas.*
//
// **Aqui o `require` de arquivo funciona normalmente.** *Entao a versao continua
// tendo UMA fonte (o `package.json`), e o que muda e o canal.*
ipcMain.handle("roquetify:versao", async (event) => {
  if (!veioDoApp(event)) return "";
  try {
    const pacote = JSON.parse(await readFile(join(here, "..", "package.json"), "utf8"));
    return typeof pacote.version === "string" ? pacote.version : "";
  } catch {
    return "";
  }
});

// ===========================================================================
// O `#2101` — OS CONTROLES DA JANELA — *e o `?` sai com a barra do sistema*
// ===========================================================================
// ***O operador escolheu:*** *«frame: false — barra própria, como o Spotify»*.
//
// ***E o `#2098` mediu porque era preciso:*** *a janela tinha `WS_CAPTION` e
// `WS_SYSMENU` *— *e o `?` **vem de lá** *— *é o botao de ajuda da barra de
// titulo do Windows, *e **nenhuma** opcao de `BrowserWindow` o tira sem tirar
// a barra.*
//
// ***Logo: a barra sai (`frame: false`)*** *e o app passa a desenhar os seus
// proprios controlos *— *minimizar, *maximizar, *fechar *— *e a **arrastar**
// a janela pela faixa de cima.
//
// ***E os dois canais que isto precisa*** *— *e as guardas de sempre:
// `veioDoApp(event)` (a origem tem de ser a do app) *e `isDestroyed()` antes
// de mexer na janela.*
//
//     `roquetify:janela:acao` ..... "minimizar" | "maximizar" | "fechar"
//     `roquetify:janela:estado` ... `{ maximizada, sempreNoTopo }`
//
// *E a resposta diz o que **aconteceu**, *nao o que se pediu: *quem decide se
// uma janela maximiza e o sistema, *e um `true` inventado seria uma mentira.*
// ===========================================================================
ipcMain.handle("roquetify:janela:acao", async (event, acao) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:janela:acao");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return { ok: false, erro: "Sem janela." };
  if (acao === "minimizar") { window.minimize(); return { ok: true }; }
  if (acao === "maximizar") {
    // *O `unmaximize` existe porque um so botao faz os dois — e o rotulo na
    // tela diz qual deles vai acontecer.*
    if (window.isMaximized()) window.unmaximize(); else window.maximize();
    return { ok: true, maximizada: window.isMaximized() };
  }
  if (acao === "fechar") { window.close(); return { ok: true }; }
  return { ok: false, erro: "Acao desconhecida." };
});

ipcMain.handle("roquetify:janela:estado", async (event) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:janela:estado");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return { ok: false, erro: "Sem janela." };
  return {
    ok: true,
    maximizada: window.isMaximized(),
    sempreNoTopo: window.isAlwaysOnTop(),
    // *E ela diz se os controlos proprios sao precisos — *e a resposta vem da
    // **mesma** constante que decide o `frame`, *para nao haver duas verdades:
    // se a janela nasce sem moldura, *os controlos sao dela.*
    semMoldura: SEM_MOLDURA,
    // =======================================================================
    // O `#2192` — *e a MEDIDA que o `#2191` pedia: o menu de fallback*
    // =======================================================================
    // ***A hipotese veio do operador, *com uma imagem:*** *o `?` seria o
    // **menu de fallback** do Electron, *que tenta desenhar um item de menu
    // (Ajuda) *dentro da **area do cliente** quando nao ha barra do sistema.
    //
    // ***E a receita que a imagem dava*** *(`Menu.setApplicationMenu(null)`)
    // *ja esta aplicada aqui (`tirarOMenuNativo`, *chamado no `whenReady`) —
    // *e o `WS_SYSMENU` **caiu** (`True` -> `False`), *logo **pegou**.
    //
    // > ### ***"E o `#2191`: *a sugestao esta certa e **ja esta aplicada** —
    // > ### *e sobra um `?`, *que e **outro**."***
    //
    // ***Logo estes dois campos respondem ao que falta saber:***
    //
    //     `menuDeAplicacao` ... `null` *ou o menu (o que o Electron tem)
    //     `barraDeMenuVisivel` *se ele **desenha** uma barra sem menu
    //
    // *E sao **leitura pura** — *nenhum dos dois muda nada.*
    // =======================================================================
    menuDeAplicacao: Menu.getApplicationMenu() === null ? null : "(existe)",
    barraDeMenuVisivel: window.isMenuBarVisible(),
  };
});

ipcMain.handle("roquetify:set-mini-player", async (event, enabled) => {
  if (!veioDoApp(event)) return recusarPorOrigem("roquetify:set-mini-player");
  const window = BrowserWindow.fromWebContents(event.sender);
  if (!window || window.isDestroyed()) return false;
  // O que ja estava guardado em DISCO. **Lido a cada chamada, e nao em cache:**
  // o arquivo e a unica fonte da verdade sobre "onde a janela estava antes", e
  // um cache em memoria reintroduziria o defeito que isto conserta.
  const salvo = await lerJanelaSalva();
  if (enabled === true) {
    const antes = window.getBounds();
    normalBounds.set(window, antes);
    window.setAlwaysOnTop(true, "floating");
    // =======================================================================
    // AS MEDIDAS DO MINI PLAYER - e o numero que o CONTEUDO pede
    // =======================================================================
    // MEDIDO com a sonda `medir-altura-do-mini-player.py`, com uma faixa
    // tocando e o `is-mini-player` ligado, subindo a janela em passos:
    //
    //     altura   capa/titulo   transporte   ferramentas   precisa   veredito
    //      130px        68px         64px          44px      208px   VAZA (top=-39)
    //      160px        68px         64px          44px      208px   VAZA (top=-24)
    //      180px        68px         64px          44px      208px   VAZA (top=-14)
    //      200px        68px         64px          44px      208px   VAZA (top=-4)
    //      220px        68px         64px          44px      208px   OK
    //
    // **O conteudo pede 208px** - *68 da capa + 64 do transporte + 44 das
    // ferramentas + os `gap` de 16* - **e a janela abria em 190, com minimo de
    // 150.** *A capa e o titulo ficavam com `y` negativo: fora da tela por cima,
    // que e o print do operador.*
    //
    // > *O mini player estava bem desenhado, e a janela era MENOR que o desenho.*
    //
    // -----------------------------------------------------------------------
    // E ESTE NUMERO MORA EM DOIS ARQUIVOS
    // -----------------------------------------------------------------------
    // O layout do mini player esta no `styles.css` e a janela esta aqui.
    // **Se a capa, a fonte ou os `gap` mudarem la, este numero muda junto - e
    // nada avisa.** *Foi assim que este defeito nasceu.*
    //
    //     minimo    236  = 224 do conteudo + 12 de margem
    //     abertura  276  = 236 + 40, para a barra de titulo do Windows
    //
    // -----------------------------------------------------------------------
    // E A JANELA MAXIMIZADA NAO ENCOLHE - foi isso que o operador viu
    // -----------------------------------------------------------------------
    // O print dele mostra uma janela de **1903px de largura** com o conteudo do
    // mini player espremido no meio, e a frase que explica tudo:
    //
    //     "o nosso mini atualmente nem vira mini, vira so mais uma guia"
    //
    // **A causa: `setSize` e `setBounds` sao IGNORADOS pelo gerenciador de
    // janelas do Windows quando a janela esta MAXIMIZADA.** *O `setMinimumSize`
    // aplica mesmo assim - e era por isso que so ele parecia funcionar.*
    //
    // > *A janela ficava do tamanho da tela, e o CSS desenhava o mini player la
    // > dentro.*
    //
    // E POR QUE AS SONDAS NAO PEGARAM: *as tres medicoes do mini player usaram
    // `set_viewport_size` do Playwright - que muda o tamanho da PAGINA, e nao o
    // da janela do sistema.* **O instrumento nunca teve o cenario: uma janela
    // maximizada.** *E a mesma familia das outras - o dock sem musica, a chave
    // inventada, a classe errada. **O cenario e parte da medicao.***
    if (window.isMaximized()) window.unmaximize();
    if (window.isFullScreen()) window.setFullScreen(false);
    // **E o numero muda quando a CAPA muda.** *Eu escrevi `220` quando a capa do
    // mini player tinha `68px` no CSS; vinte minutos depois eu a mudei para `84`
    // e o `220` ficou velho na mesma hora.*
    //
    //     a capa 84 + o transporte 64 + as ferramentas 44 + os `gap` de 32 = 224
    //
    // *A sonda `verificar-a-janela-do-mini-player.py` le os DOIS arquivos e
    // compara - **e foi ela que pegou, porque nenhuma medicao de tela compara
    // dois arquivos.***
    window.setMinimumSize(420, 236);
    window.setSize(480, 276, true);
    // Onde ela estava, E onde o mini vai ficar. **Guardar as duas medidas e o
    // que permite reabrir no mini player sem perder o "antes".**
    await salvarJanela({
      ...antes,
      estavaEmMini: true,
      miniX: window.getBounds().x,
      miniY: window.getBounds().y,
    });
  } else {
    // **Ao SAIR, o `setBounds` tambem falharia numa janela maximizada** - mas
    // aqui ela ja foi desmaximizada na entrada. *Ainda assim, restaurar o
    // `maximized` se o usuario estava nesse estado antes e o certo.*
    window.setAlwaysOnTop(false);
    window.setMinimumSize(980, 680);
    // A memoria primeiro (a sessao atual), e o DISCO depois (a anterior).
    const bounds = normalBounds.get(window) ?? salvo.normal;
    if (bounds) window.setBounds(bounds, true);
    await salvarJanela({ ...(bounds ?? window.getBounds()), estavaEmMini: false });
  }
  return true;
});

/**
 * Abre a janela — **e ela nasce onde o usuario a deixou.**
 *
 * Antes disto, toda abertura era `1440x900` no centro: **as medidas do usuario
 * morriam com o processo.** E, pior, se ele fechasse o app no mini player, a
 * janela reabria GRANDE e o CSS aplicava o mini — *o caso invertido do mesmo
 * defeito.*
 *
 * **`async` por causa da leitura do disco**, e quem chama nao espera pelo
 * resultado: a janela aparece assim que estiver pronta, e as medidas entram na
 * CRIACAO — *aplicar depois faria a janela pular na frente do usuario.*
 */
async function createWindow(origemCrua) {
  // A origem entra NORMALIZADA. O servidor devolve `http://127.0.0.1:41730`,
  // mas normalizar aqui garante que a comparacao do `will-navigate` seja entre
  // duas origens no mesmo formato — e nao entre uma string qualquer e um
  // objeto `URL`.
  let origin = origemCrua;
  try {
    origin = new URL(origemCrua).origin;
  } catch {
    // Se nem a origem do proprio servidor e valida, algo esta muito errado —
    // e abrir a janela seria pior que nao abrir.
    throw new Error(`origem invalida do servidor: ${origemCrua}`);
  }

  // =========================================================================
  // ONDE A JANELA NASCE
  // =========================================================================
  // **O mini player guardado tem prioridade sobre a medida normal**: se o
  // usuario fechou o app em mini, ele quer reabrir em mini — e o renderer vai
  // ligar o `body.is-mini-player` pelo que ele mesmo guardou no `localStorage`.
  // *Os dois lados leem o mesmo "sim", de duas fontes diferentes, e chegam ao
  // mesmo estado.*
  const ondeEstava = await lerJanelaSalva();
  const medidaNormal = ondeEstava.normal ?? { width: 1440, height: 900 };
  // O sinal explicito. **E a variavel de ambiente permite abrir em mini sem
  // mexer no arquivo** — util para testar a janela pequena sem sujar os dados
  // do usuario.
  const nasceEmMini = (ondeEstava.mini === true || process.env.ROQUETIFY_MINI === "1")
    && process.env.ROQUETIFY_MINI !== "0";

  const window = new BrowserWindow({
    ...(nasceEmMini
      ? { width: 480, height: 190, minWidth: 420, minHeight: 150, alwaysOnTop: true,
          ...(Number.isFinite(ondeEstava.miniX) ? { x: ondeEstava.miniX, y: ondeEstava.miniY } : {}) }
      : { ...medidaNormal, minWidth: 980, minHeight: 680 }),
    backgroundColor: "#0a0a0a",
    title: "Roquetify",
    show: false,
    // =======================================================================
    // O `#2101` — *e a barra do sistema SAI (`frame: false`)*
    // =======================================================================
    // ***E com ela sai o `?`*** *(`#2098`/`#2099`) *— *que era o botao de ajuda
    // da barra de titulo do Windows, *e **nao** um menu que eu pudesse mudar
    // daqui.*
    //
    // ***E o que se PERDE ao tirar a moldura*** *— *e o app tem de dar:
    //
    //     ** arrastar ** ..... a faixa de cima (`-webkit-app-region: drag`)
    //     ** minimizar ** .... e o `#janela-minimizar`
    //     ** maximizar ** .... e o `#janela-maximizar` (alterna)
    //     ** fechar ** ....... e o `#janela-fechar`
    //     ** redimensionar **  — *e e o que `frame: false` **nao** tira no
    //                          Windows: *a `WS_THICKFRAME` continua, *logo as
    //                          bordas continuam a esticar.*
    //
    // > ### ***"E o `#2102`: *esta e a parte que **nao** se pode esquecer — a
    // > ### janela sem barra e uma janela que so se mexe se o app **deixar**."***
    // =======================================================================
    frame: !SEM_MOLDURA,
    // =======================================================================
    // O `#2230` — A SOLUCAO 3 DA DICA DO OPERADOR — *a unica das tres que faltava*
    // =======================================================================
    // ***O operador passou-me tres solucoes.*** *O resultado de cada uma, medido:*
    //
    //     ** Solucao 1 ** *(`autoHideMenuBar` + `setMenuBarVisibility(false)`
    //                     nos eventos)*
    //         *aplicada na ronda 59* *— *e resolveu o **icone** (`□`/`❐`)
    //         *e o menu **nunca** reaparece (`barraDeMenuVisivel: false`)
    //         ** e o `?` ficou **
    //     ** Solucao 2 ** *(`Menu.setApplicationMenu(null)`)*
    //         *ja estava desde a ronda 19* *— *e o `WS_SYSMENU` **caiu**
    //         ** e o `?` ficou **
    //     ** Solucao 3 ** *(esta)* *— *`frame: false` + `titleBarStyle: 'hidden'`
    //
    // ***E o sub-agente que leu o codigo-fonte do Electron disse:*** *«no Windows,
    // `titleBarStyle` **nao** altera o `GWL_STYLE` — *o efeito e **desenhar
    // botoes proprios**»* *— *que e o que esta barra ja faz.*
    //
    // ***Logo esta e a ultima das tres*** *— *e se **nao** tirar o `?`, *entao
    // a resposta e **esta**: *nao e nenhuma das tres, *e o `?` esta **fora** do
    // alcance do Electron.*
    // =======================================================================
    titleBarStyle: SEM_MOLDURA ? "hidden" : "default",
    // =======================================================================
    // O `#2265` — *`thickFrame: false` — *a UNICA que limpa o `WS_CAPTION`*
    // =======================================================================
    // ***E era a unica das opcoes do sub-agente que eu **nunca** tinha
    // experimentado.*** *Ele mediu-o no codigo-fonte do Electron:*
    //
    //     `if (!thick_frame_) {`
    //       `frame_style &= ~(WS_THICKFRAME | WS_CAPTION);`  <<< ** so AQUI o `WS_CAPTION` sai **
    //     `}`
    //
    // ***E o meu `GWL_STYLE` medido e `0x14C70000`*** *— *com `WS_CAPTION` a
    // `True` *apesar* de `frame: false`, *de `titleBarStyle: hidden` *e do
    // `Menu.setApplicationMenu(null)`.*
    //
    // ***Logo a previsao e esta:*** **`0x14C70000` -> `0x14870000`** *(*perde
    // `WS_THICKFRAME 0x40000` *e `WS_CAPTION 0xC00000`)*.
    //
    // -----------------------------------------------------------------------
    // O CUSTO — *declarado antes de o aceitar*
    // -----------------------------------------------------------------------
    //     ** perde o redimensionar ** por arrasto de borda e canto
    //     ** perde os cantos arredondados ** (`rounded_corner_ = false`)
    //
    // ***E o que NAO perde:*** *a barra propria da janela ja tem `minimizar`,
    // `maximizar`/`restaurar` e `fechar` *— *e o app e `fixed` em quase tudo,
    // *com alturas calculadas. *O redimensionar por arrasto e o que menos
    // falta faz.
    // =======================================================================
    thickFrame: !SEM_MOLDURA,
    autoHideMenuBar: true,
    icon: join(here, "..", "icons", "roquetify-512.png"),
    webPreferences: {
      // `.cjs` E OBRIGATORIO, nao preferencia.
      //
      // DESCOBERTO EM EXECUCAO REAL (2026-10-20): com `sandbox: true`, o
      // preload NAO e carregado como ES module — ele roda como script
      // classico. Um `.mjs` com `import` falha com
      //
      //     SyntaxError: Cannot use import statement outside a module
      //
      // e o script inteiro nao executa: `window.roquetifyDesktop` nunca
      // existe. Tudo que passa pela ponte fica morto em silencio, sem erro
      // visivel para o usuario.
      //
      // A alternativa seria `sandbox: false` para usar `.mjs` — e isso
      // entregaria acesso a Node no renderer, que e o que o sandbox impede.
      // Nao se troca isolamento por conveniencia de sintaxe.
      preload: join(here, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  });

  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) shell.openExternal(url);
    return { action: "deny" };
  });
  // =========================================================================
  // A ORIGEM E COMPARADA POR IGUALDADE, E NAO POR PREFIXO
  // =========================================================================
  // O `Plano de entrega` (P2) pediu: *"will-navigate usa startsWith(origin):
  // planejar comparacao exata de URL.origin e allowlist"*.
  //
  // Com a porta fixa 41730, `url.startsWith(origin)` aceitava:
  //
  //     http://127.0.0.1:41730/#/home    -> correto
  //     http://127.0.0.1:417300/         -> **ACEITO** (outra porta)
  //     http://127.0.0.1:41730.exemplo/  -> **ACEITO** (outro host)
  //
  // **Os dois ultimos nao sao a origem do app.** O segundo e outra porta que
  // comeca com os mesmos digitos; o terceiro e um host que comeca com o IP.
  //
  // `new URL(url).origin` compara esquema, host e porta — e nada mais.
  //
  // O `try` NAO e decoracao: `new URL("nao-e-url")` LANCA, e um handler que
  // lanca **nao chega ao `preventDefault`** — que e o pior resultado possivel
  // numa defesa. O `catch` nega, que e o lado seguro.
  window.webContents.on("will-navigate", (event, url) => {
    let mesmaOrigem = false;
    try {
      mesmaOrigem = new URL(url).origin === origin;
    } catch {
      mesmaOrigem = false; // URL malformada NAO e a origem do app
    }
    if (!mesmaOrigem) {
      event.preventDefault();
      // Link externo legitimo vai para o navegador do sistema — e nao para
      // dentro da janela do app, que tem `nodeIntegration: false` mas ainda
      // assim nao deve navegar para fora.
      try {
        if (new URL(url).protocol === "https:") shell.openExternal(url);
      } catch {
        // Sem URL valida nao ha o que abrir.
      }
    }
  });
  window.once("ready-to-show", () => window.show());

  // =========================================================================
  // O `#2211` — *e a janela CONTA o que lhe acontece — *nos EVENTOS*
  // =========================================================================
  // ***MEDIDO na ronda 58:*** *a janela estava **maximizada**
  // (`maximizada: true`) *e o botao dizia **«Maximizar»**, *com o `□` simples
  // *— *porque o `pintarOEstadoDaJanela` do `app.js` **so** corria no arranque
  // *e no clique, *e no arranque a janela **ainda nao** estava maximizada
  // (o Electron maximiza-a **depois** do `ready-to-show`).
  //
  // > ### ***"E o `#2211`: *e e a `#247` **outra vez**: *ler o estado **uma
  // > ### vez** nao chega — *ele **muda**, *e quem o muda e o **sistema**."***
  //
  // ***E a dica do operador descreve o mesmo defeito do lado do menu:***
  // *«ao restaurar, o Chromium forca o redesenho dos componentes nativos e
  // ignora o `setMenuBarVisibility(false)`»* *— *e a cura que ela propoe e
  // **esta**: *reagir aos eventos em vez de confiar no estado inicial.*
  //
  // ***E um canal serve para os dois*** *(`#176`):* *o `roquetify:janela:mudou`
  // leva o **mesmo** objecto que o `janela:estado` devolve *— *e o `app.js`
  // repinta o icone **e**, se for preciso, *reafirma a barra de menu.*
  //
  //     `maximize` / `unmaximize` ... a janela mudou de tamanho
  //     `restore` .................. voltou do minimizado
  //     `focus` .................... e o caso em que o Windows **repinta** a
  //                                 moldura — *e onde o menu costuma voltar
  // =========================================================================
  const contarOEstadoDaJanela = () => {
    if (window.isDestroyed() || window.webContents.isDestroyed()) return;
    // ***E reafirmar a barra de menu aqui e o que a dica pede*** *— *e e
    // barato: *se ela ja estiver escondida, *nao faz nada.*
    window.setMenuBarVisibility(false);
    window.webContents.send("roquetify:janela:mudou", {
      maximizada: window.isMaximized(),
      sempreNoTopo: window.isAlwaysOnTop(),
      semMoldura: SEM_MOLDURA,
      menuDeAplicacao: Menu.getApplicationMenu() === null ? null : "(existe)",
      barraDeMenuVisivel: window.isMenuBarVisible(),
    });
  };
  // =========================================================================
  // O `#2271` — *e o `resize` entra na lista, *e a ORDEM e o que importa*
  // =========================================================================
  // ***A dica que o operador passou diz:***
  //
  // > ### ***"ao restaurar, o Chromium forca o redesenho dos componentes
  // > ### nativos e ignora temporariamente o `setMenuBarVisibility(false)`"***
  //
  // ***E ela propoe reafirmar em `restore` e `maximize`.*** *Eu ja reafirmava
  // nesses dois *e em mais tres* *— *e o `?` voltava **na mesma**.
  //
  // ***E o `#2271` explica porque:*** ***maximizar e um `resize`** — *e o
  // `resize` dispara **depois** do `maximize` *— *e logo a reafirmacao do
  // `maximize` corre **antes** do Windows repintar a moldura, *e perde.*
  //
  //     `maximize` ... a minha reafirmacao corre
  //     `resize` ..... e o Windows repinta a moldura DEPOIS
  //
  // > ### ***"E a `#247` outra vez, *na sua forma mais fina: *nao basta reagir
  // > ### ao evento certo *— *e preciso reagir ao **ultimo** evento da
  // > ### sequencia."***
  //
  // ***Logo o `resize` entra*** *— *e ele e o **ultimo** a chegar nos dois
  // casos que o operador descreve: *maximizar *e restaurar.
  // =========================================================================
  for (const evento of ["maximize", "unmaximize", "restore", "resize", "focus", "enter-full-screen", "leave-full-screen"]) {
    window.on(evento, contarOEstadoDaJanela);
  }

  window.loadURL(`${origin}/#/home`);
}

/**
 * A PORTA PRECISA SER ESTAVEL — e `port: 0` nao era.
 *
 * ===========================================================================
 * O DEFEITO, e ele apaga a biblioteca do usuario entre execucoes
 * ===========================================================================
 * O `localStorage`, o `IndexedDB` e o `CacheStorage` sao indexados por
 * **ORIGEM** — `http://127.0.0.1:PORTA`. Com `port: 0`, o sistema operacional
 * escolhe uma porta livre, e ela **muda a cada vez que o app abre**.
 *
 * O sintoma que o usuario ve: abre o Roquetify, e **a biblioteca, as playlists,
 * os downloads e o tema sumiram**. Nao sumiram — estao guardados sob outra
 * origem, inalcancavel.
 *
 * E o pior tipo de perda: silenciosa, e o dado continua ocupando espaco.
 *
 * ===========================================================================
 * A CORRECAO
 * ===========================================================================
 * Tenta a porta FIXA primeiro. So cai para uma livre se a fixa estiver ocupada
 * — e nesse caso avisa, porque a sessao daquela execucao sera uma origem nova.
 *
 * POR QUE NAO EXIGIR A FIXA SEMPRE: se outro processo estiver na porta, o app
 * nao abriria. Um app que nao abre e pior que um que abre numa origem nova —
 * mas os dois casos precisam ser VISIVEIS, nao silenciosos.
 */
const PORTA_FIXA = 41730;

async function subirServidor() {
  try {
    const started = await startRoquetifyServer({ port: PORTA_FIXA });
    return { ...started, estavel: true };
  } catch (erro) {
    if (erro?.code !== "EADDRINUSE") throw erro;
    // A porta fixa esta tomada. O app tem de abrir mesmo assim — mas a origem
    // muda, e o usuario precisa saber por que a biblioteca parece vazia.
    console.warn(
      `[Roquetify] a porta ${PORTA_FIXA} esta ocupada por outro processo. ` +
      `Abrindo numa porta livre — esta sessao tera uma origem DIFERENTE, ` +
      `e a biblioteca guardada nao vai aparecer aqui. Feche o outro processo ` +
      `e reabra para voltar a origem normal.`
    );
    const started = await startRoquetifyServer({ port: 0 });
    return { ...started, estavel: false };
  }
}

// ===========================================================================
// UMA INSTANCIA SO — e isto conserta um defeito que o aviso nao evitava
// ===========================================================================
// O `subirServidor` JA avisa quando a porta fixa esta ocupada, e cai para uma
// porta livre. **Mas o aviso vai para o `console.warn` — que o usuario de um
// app empacotado NAO VE.**
//
// O que ele via, abrindo o EXE duas vezes:
//
//     1a instancia -> porta 41730, origem certa, biblioteca visivel
//     2a instancia -> EADDRINUSE -> porta ALEATORIA -> **biblioteca VAZIA**
//
// E as duas ficavam rodando, cada uma com o proprio servidor: **duas janelas
// do mesmo app, uma com a biblioteca e outra sem.** O usuario conclui que
// perdeu tudo.
//
// **A causa raiz nao e a porta — e o app permitir duas instancias.** A porta
// fixa e a consequencia: com `port: 0` cada instancia teria a propria origem,
// e o defeito seria o mesmo, so mais espalhado.
//
// `requestSingleInstanceLock` e o mecanismo do Electron para isto: a segunda
// instancia NAO abre, e a primeira recebe o pedido — que usamos para TRAZER A
// JANELA EXISTENTE para a frente. *Abrir de novo passa a significar "me mostre
// o que ja esta aberto", que e o que o usuario queria.*
const temALock = app.requestSingleInstanceLock();

if (!temALock) {
  // Outra instancia ja e dona. Sair SEM subir servidor e sem criar janela —
  // e o `second-instance` na instancia original que faz o resto.
  app.quit();
} else {
  app.on("second-instance", () => {
    // O usuario tentou abrir de novo. A resposta certa e mostrar o que existe,
    // e nao abrir uma segunda janela com outra origem.
    for (const janela of BrowserWindow.getAllWindows()) {
      if (janela.isMinimized()) janela.restore();
      janela.focus();
    }
    if (BrowserWindow.getAllWindows().length === 0 && appServer) {
      createWindow(`http://127.0.0.1:${PORTA_FIXA}`);
    }
  });

  app.whenReady().then(async () => {
    const started = await subirServidor();
    appServer = started.server;
  // A origem fica guardada para o IPC conferir quem chamou.
  appOrigin = started.origin;
    tirarOMenuNativo();
    createWindow(started.origin);
    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow(started.origin);
    });
  });
}

// ===========================================================================
// O `#2043` — O MENU DO APP — *e o `?` deixa de ser o do Electron, *vazio*
// ===========================================================================
// ***O operador, com o `?` circulado a vermelho:***
//
// > ### ***"o que seria esse ponto de navegaçao"***
//
// ***e depois:***
//
// > ### ***"que ele seja uma ajuda aos controles e funcionalidades do app —
// > ### *tal como os 3 pontinhos superior do spotify"***
//
// ***E o `#2016` mediu de onde ele vinha:*** *nao havia `Menu` nenhum neste
// ficheiro *— *so `autoHideMenuBar: true` no `BrowserWindow`.* *Logo o `?`
// era o menu **por omissao do Electron**: *um item de ajuda que **nao faz
// nada**.
//
// > ### ***"E o `#2018`: *e o que estava feio **nao era o `?`** — *era o `?`
// > ### **vazio**."***
//
// ---------------------------------------------------------------------------
// O `#2051` — *e O MENU NATIVO **NAO** EXISTE: o `?` sai com ele*
// ---------------------------------------------------------------------------
// ***Eu tinha-o criado aqui*** *— *para o `?` de cima ter conteudo, *como nos
// `3` pontinhos do Spotify *— *e a guarda `test/tamanho-do-pacote.test.js`
// **travou-me**:*
//
//     'o main cria menu nativo — restringir `electronLanguages`
//      deixaria de ser seguro'
//
// ***E ela nao guardava um detalhe: guardava `48.3` MB.***
// *MEDIDO: *`node_modules/electron/dist/locales` tem **`55` ficheiros** e
// **`48.3` MB** *— *os `*.pak` que traduzem os menus **do Chromium**
// (*copiar, *colar, *inspecionar*). *Restringir `electronLanguages` corta-os,
// *e so e seguro porque o app **nao expoe** esses menus.*
//
// > ### ***"E o `#2049`: *a guarda nao protegia um detalhe — *protegia
// > ### **`48.3` MB** *— *e era isso que eu ia partir sem saber."***
//
// ***E o trabalho todo fica com o painel da pagina*** *(`#ajuda-panel`):
// *os `8` atalhos medidos, *os `7` grupos de funcionalidades *— *e abre no
// `?` da barra (`#ajuda-toggle`) *e no **`F1`**, *que e o atalho do Spotify.*
//
// > ### ***"E o `#2051`: *e e melhor assim: *o menu do topo so existia aos
// > ### pedacos *— *o painel mostra **tudo**, *agrupado, *e num atalho."***
//
// ***E sem menu de aplicacao*** *(`Menu.setApplicationMenu(null)`) *o `?` do
// Electron **desaparece** *— *em vez de ficar la, *vazio, *como estava.*
//
// *E a guarda continua a valer: *este ficheiro **nao** cria menu nativo,
// *e por isso restringir os idiomas **continua** a ser seguro.*
// ===========================================================================
function tirarOMenuNativo() {
  // *Sem menu de aplicacao, o Windows nao desenha nem o `?` nem a barra.*
  Menu.setApplicationMenu(null);
}

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => appServer?.close());
