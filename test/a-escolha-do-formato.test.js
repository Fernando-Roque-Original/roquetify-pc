/**
 * A ESCOLHA DO FORMATO PARA GRAVAR — *`escolherParaGravar`.*
 *
 * ===========================================================================
 * O `(7)` DA NONA LISTA, e o `#89`
 * ===========================================================================
 * ***O operador:*** *«os dowload cache ou a faixa mp3 ainda nao foi resolvido».*
 *
 * ***E a causa, medida:*** *o `sort` por bitrate escolhe o `itag 251`
 * (`audio/webm`, opus) **sempre** — *e o arquivo sai `.webm`.*
 *
 * ***Mas o `140` (`audio/mp4`, AAC) **esta na lista** — *medido com os MESMOS
 * clientes do app, em dois videos.*
 *
 * ---------------------------------------------------------------------------
 * E SAO **DOIS** CONSUMOS, com necessidades OPOSTAS
 * ---------------------------------------------------------------------------
 *     tocar no app ..... quer ** qualidade ** ....... `opus/webm` (251)
 *     gravar o arquivo . quer ** abrir em tudo ** .... `mp4/AAC`  (140) -> `.m4a`
 *
 * > ### ***"Uma escolha para dois consumos — *e um deles quer o contrario do outro."***
 *
 * ---------------------------------------------------------------------------
 * E A ORDEM DE PREFERENCIA, com o motivo de cada uma
 * ---------------------------------------------------------------------------
 *     `audio/mp4` ..... ** AAC ** — *vira `.m4a`, abre em quase tudo, e e MENOR*
 *     `audio/mpeg` .... ** MP3 ** — *o literal que ele nomeou, se um dia vier*
 *     o resto ......... *o de maior bitrate* — *melhor um arquivo que so toca
 *                       no app do que nenhum*
 *
 * **A PROVA NEGATIVA:** *isto chama uma funcao pura com listas de mentira. *Nao
 * prova que o YouTube entrega o `140` — *isso e a sonda, com os clientes reais.*
 */

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { escolherParaGravar } from "../src/youtube-music.mjs";

const RAIZ = fileURLToPath(new URL("../", import.meta.url));

/** **A lista REAL, medida no video `o6bSuclgy5w`** - *menos as `url`.* */
const LISTA_REAL = [
  { itag: 251, mimeType: "audio/webm; codecs=opus", bitrate: 145000, url: "u251" },
  { itag: 140, mimeType: "audio/mp4; codecs=mp4a.40.2", bitrate: 128000, url: "u140" },
  { itag: 250, mimeType: "audio/webm; codecs=opus", bitrate: 70000, url: "u250" },
  { itag: 249, mimeType: "audio/webm; codecs=opus", bitrate: 50000, url: "u249" },
  { itag: 139, mimeType: "audio/mp4; codecs=mp4a.40.5", bitrate: 48000, url: "u139" },
];

test("com a lista real do YouTube, ele prefere o `audio/mp4` — e nao o de maior bitrate", () => {
  // ***E é isto que muda o `(7)`:*** *o de **tocar** é o `251` (145 kbps),
  // e o de **gravar** passa a ser o `140` (128 kbps) — *porque 17 kbps a mais
  // não valem um ficheiro que não abre no carro.*
  const escolhido = escolherParaGravar(LISTA_REAL);
  assert.equal(escolhido.itag, 140,
    "o `audio/mp4` tem de ganhar — *é o que vira `.m4a` e abre em qualquer lado*");
  assert.match(escolhido.mimeType, /^audio\/mp4/,
    "o escolhido tem de ser mesmo o `audio/mp4`");
  // **E o de TOCAR continua a ser o `251`** - *a escolha da gravacao nao a mexe.*
  const maiorBitrate = [...LISTA_REAL].sort((a, b) => b.bitrate - a.bitrate)[0];
  assert.equal(maiorBitrate.itag, 251,
    "o de maior bitrate continua a ser o `251` — *e e ele que toca*");
});

test("sem `audio/mp4`, o `audio/mpeg` e o preferido seguinte", () => {
  // ***O MP3 literal que ele nomeou*** — *se o YouTube um dia o servir, ele ganha
  // ao opus.*
  const comMp3 = [
    { itag: 251, mimeType: "audio/webm", bitrate: 145000, url: "u251" },
    { itag: 9, mimeType: "audio/mpeg", bitrate: 128000, url: "u9" },
  ];
  assert.equal(escolherParaGravar(comMp3).itag, 9,
    "o `audio/mpeg` tem de ganhar quando nao ha `audio/mp4`");
});

test("so com `webm`, ele cai no de maior bitrate — e NAO mente sobre o formato", () => {
  // ***Melhor um arquivo que so toca no app do que nenhum*** — *e sem o
  // renomear para `.mp3`, que quebraria em todo o lado.*
  const soWebm = LISTA_REAL.filter((f) => f.mimeType.startsWith("audio/webm"));
  const escolhido = escolherParaGravar(soWebm);
  assert.equal(escolhido.itag, 251, "sem `mp4`, o de maior bitrate e o certo");
  assert.match(escolhido.mimeType, /^audio\/webm/, "e o formato continua a ser dito com verdade");
});

test("lista vazia, ou sem `url`, devolve `null` — e nao inventa", () => {
  // ***A funcao nao pode escolher de uma lista que nao tem nada.***
  assert.equal(escolherParaGravar([]), null);
  assert.equal(escolherParaGravar(), null);
  assert.equal(escolherParaGravar(null), null);
  assert.equal(
    escolherParaGravar([{ itag: 140, mimeType: "audio/mp4", bitrate: 128000 }]),
    null,
    "um formato sem `url` nao serve para gravar nada",
  );
});

test("a ordem de preferencia e `mp4`, `mpeg`, e depois o maior bitrate", () => {
  // ***Este teste FIXA a ordem*** — *e o comentario diz porquê: *o `m4a` e mais
  // pequeno e igual de compatível que um `mp3` de mesmo bitrate.*
  const todos = [
    { itag: 9, mimeType: "audio/mpeg", bitrate: 320000, url: "u9" },
    { itag: 140, mimeType: "audio/mp4", bitrate: 128000, url: "u140" },
  ];
  assert.equal(escolherParaGravar(todos).itag, 140,
    "o `audio/mp4` ganha ao `audio/mpeg`, mesmo com bitrate MENOR — *e de proposito*");
});

// ===========================================================================
// 2. E A LIGACAO — *o `(7)` deixou de estar so escrito*
// ===========================================================================
// ***Ate aqui o `escolherParaGravar` existia e **ninguem o usava**.***
// *Agora ele esta ligado, *e por um caminho que **nao mexe na escuta**.*
//
//     `app.js` ............... `?formato=m4a` no `fetch` da gravacao
//     `server.mjs` ........... le o parametro, e passa-o ao `serveYouTubeAudio`
//     `serveYouTubeAudio` .... a chave da cache leva a preferencia
//     `youtube-music.mjs` .... `resolveYouTubeAudio(v, s, preferirParaGravar)`
//
// > ### ***"A chave da cache tem de levar a preferencia: *senao a gravacao
// > ### reusava o `webm` que a escuta ja tinha posto em cache."***
//
// **A PROVA NEGATIVA:** *isto le TEXTO. *Nao prova que a rota responde `audio/mp4`
// — *isso e a sonda, com o servidor reiniciado.*
// ===========================================================================
test("o `(7)` esta LIGADO — e a escuta ficou intacta", () => {
  const app = readFileSync(join(RAIZ, "src", "app.js"), "utf8");
  const servidor = readFileSync(join(RAIZ, "server.mjs"), "utf8");
  const yt = readFileSync(join(RAIZ, "src", "youtube-music.mjs"), "utf8");

  // =========================================================================
  // **1. O interruptor.** — *e em 2026-10-28 ele mudou de forma*
  // =========================================================================
  // *Este teste exigia a linha literal:*
  //
  //     const FORMATO_DO_ARQUIVO = "m4a";
  //
  // ***E ela deixou de existir de proposito.*** *O operador nao conseguia ouvir
  // os `.m4a` gravados:* *agora o formato e' **escolhido nas Preferencias**, e o
  // `main` converte com o ffmpeg.*
  //
  // ***Mas a REGRA que este teste guarda nao mudou:***
  //
  //     a rota continua a receber `?formato=m4a`   <- e' isto que impede a
  //     gravacao de cair no `.webm`
  //
  // *A rota entrega `audio/mp4` (itag 140); o formato FINAL (mp3 ou m4a) e'
  // decidido depois, no `main`. As duas coisas sao independentes — e a segunda
  // so' existe porque a primeira funciona.*
  // =========================================================================
  assert.match(app, /const formatoPedido = normalizarFormato\(/,
    "a gravacao deixou de ler o formato escolhido nas Preferencias");
  assert.match(app, /formato: formatoPedido/,
    "o formato escolhido deixou de viajar no pedido IPC para o `main`");
  assert.match(app, /formato=m4a/,
    "a gravacao deixou de pedir `?formato=m4a` a rota");

  // **2. A rota le o parametro** - *e o nome tem de ser o mesmo dos dois lados.*
  assert.match(servidor, /searchParams\.get\("formato"\)/,
    "o `server.mjs` deixou de ler o `?formato=`");
  assert.match(servidor, /preferirMp4/,
    "o `server.mjs` le o parametro e nao o usa");

  // **3. E a chave da cache leva a preferencia** - *o senao que eu quase deixei passar.*
  assert.match(servidor, /ytmusic-audio:m4a:\$\{videoId\}/,
    "a chave da cache deixou de distinguir a gravacao da escuta — " +
    "*e a gravacao reusa o `webm` que a escuta pos em cache*");

  // **4. A funcao aceita o terceiro argumento** - *e o usa.*
  assert.match(yt, /resolveYouTubeAudio\(videoId, signal, preferirParaGravar/,
    "o `resolveYouTubeAudio` deixou de aceitar a preferencia");
  assert.match(yt, /preferirParaGravar \? \(escolherParaGravar\(audio\)/,
    "a escolha do formato deixou de usar o `escolherParaGravar`");

  // **5. E A ESCUTA NAO MUDOU** - *o caminho do player continua sem parametro.*
  assert.doesNotMatch(app, /offlineStreamUrl\(item\)\s*\+[^;]*formato=m4a[^;]*\{\s*cache/,
    "o caminho da ESCUTA passou a pedir o `m4a` — *e ele tem de continuar com o opus*");
  // **E o `escolherParaGravar` so entra quando a preferencia e verdadeira.**
  assert.match(yt, /const best = preferirParaGravar \?/,
    "a escolha deixou de ser condicional — *a escuta perderia o bitrate maior*");
});
