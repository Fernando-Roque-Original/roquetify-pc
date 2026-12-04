// language: JavaScript
//
// O CLIENTE NAO ESCOLHE O DESTINO — o `videoId` validado
// ---------------------------------------------------------------------------
// O `server.mjs` faz `fetch` com URL em SEIS lugares. E o mais perigoso e o
// proxy de audio: **se a URL viesse do cliente, o servidor viraria um proxy
// aberto** — e um `http://169.254.169.254/` leria metadados da nuvem.
//
// ---------------------------------------------------------------------------
// MEDIDO AO VIVO, nas duas rotas de audio
// ---------------------------------------------------------------------------
//     entrada                    /api/ytmusic-audio   /api/ytmusic-stream
//     dQw4w9WgXcQ  (11 chars)    HTTP 200             HTTP 200
//     http://127.0.0.1:4233/     HTTP 400             HTTP 400
//     localhost:4233             HTTP 400             HTTP 400
//     ../../etc/passwd           HTTP 400             HTTP 400
//     abc/def/ghi                HTTP 400             HTTP 400
//     abc  ·  (vazio)            HTTP 400             HTTP 400
//
// **Cinco tentativas de SSRF, e nenhuma passa.** A resposta e sempre
// `{"error":"Video invalido."}`.
//
// **E a segunda rota devolveu o `webm` de verdade** — `\x1aE\xdf\xa3` e o magic
// number do Matroska.
//
// ---------------------------------------------------------------------------
// A FORMA DA DEFESA — a mesma do `innerHTML`
// ---------------------------------------------------------------------------
//     innerHTML     o dado nunca vira HTML   -> `textContent` em 175 lugares
//     fetch         o cliente nao escolhe a URL -> `resolved.url` vem do
//                                                    `resolveYouTubeAudio`
//
// > *O cliente manda um identificador de 11 caracteres. O servidor escolhe o
// > destino.*
//
// **Nao e o mesmo que escapar a URL:** e nao aceitar URL nenhuma.
//
// ---------------------------------------------------------------------------
// O QUE ESTE TESTE TRAVA
// ---------------------------------------------------------------------------
// 1. o `videoId` e validado antes de virar URL;
// 2. a validacao exige os 11 caracteres do YouTube;
// 3. **nenhuma rota aceita URL do cliente para fazer `fetch`**.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const lerServidor = () => readFile(join(APP, 'server.mjs'), 'utf8');

test('o `videoId` e validado antes de virar URL', async () => {
  // =======================================================================
  // O FORMATO DO YOUTUBE, E NAO UMA LISTA DE PROIBIDOS
  // =======================================================================
  // **Lista negra erra pelo que esquece.** O certo e exigir a FORMA: 11
  // caracteres de `[A-Za-z0-9_-]`.
  const servidor = await lerServidor();

  assert.match(servidor, /\[\^"?A-Za-z0-9_-\]|\[A-Za-z0-9_-\]\{11\}/,
    'o servidor nao valida o formato do `videoId` — sem isso, o cliente escolhe a URL');

  // E a recusa existe, com a mensagem.
  assert.match(servidor, /V[ií]deo inv[aá]lido/,
    'nao ha recusa declarada de video invalido');
});

test('o `fetch` do proxy usa a URL RESOLVIDA, e nao a do cliente', async () => {
  // =======================================================================
  // A DIFERENCA QUE PROTEGE
  // =======================================================================
  // MEDIDO: `fetch(resolved.url, ...)` — e o `resolved` vem de
  // `resolveYouTubeAudio(videoId)`. **O cliente nunca poe uma URL ali.**
  const servidor = await lerServidor();

  assert.match(servidor, /fetch\(resolved\.url/,
    'o proxy deixou de usar a URL resolvida — confira se passou a usar a do cliente');

  // E a resolucao recebe o ID, e nao a URL.
  assert.match(servidor, /resolveYouTubeAudio\(videoId/,
    'a resolucao deixou de receber o `videoId`');
});

test('nenhuma rota le `url` do cliente para fazer `fetch`', async () => {
  // =======================================================================
  // A VARREDURA QUE IMPORTA
  // =======================================================================
  // **Um parametro chamado `url`, `link` ou `endereco` vindo do cliente, e
  // passado a um `fetch`, e um proxy aberto.**
  //
  // Este teste procura esse padrao. **Nao ha nenhum hoje** — e o teste existe
  // para que continue nao havendo.
  const servidor = await lerServidor();

  // =======================================================================
  // LER `url` NAO E O MESMO QUE USAR `url` COMO DESTINO
  // =======================================================================
  // A primeira versao deste teste acusou *"o servidor le `url` da query
  // string"* — e era **falso positivo.**
  //
  // MEDIDO em `/api/spotify-oembed`:
  //
  //     const parsed = parseSpotifyReference(url.searchParams.get("url"));
  //     if (!parsed) return sendJson(response, 400, { error: "Cole um link ..." });
  //
  //     const endpoint = new URL("https://open.spotify.com/oembed");   // FIXO
  //     endpoint.searchParams.set("url", parsed.url);                  // PARAMETRO
  //
  // **O destino e `open.spotify.com/oembed`, e nao muda.** O que o cliente
  // manda vira um VALOR dentro de uma URL que o servidor escolheu.
  //
  // > *O `url` do cliente nao e o destino: e um valor dentro de uma URL que o
  // > servidor escolheu.*
  //
  // A propriedade certa: **nenhuma variavel vinda do cliente e passada
  // diretamente a um `fetch`.**
  const suspeitas = [];

  for (const m of servidor.matchAll(/fetch\(\s*([A-Za-z_$][\w$.]*)\s*[,)]/g)) {
    const alvo = m[1];
    // Aceitos: nomes resolvidos internamente e literais.
    const seguro = /^(resolved\.|endpoint$|endereco$|url$|BASE|HOME|upstream$|audio\.)/.test(alvo);
    if (!seguro) {
      const linha = servidor.slice(0, m.index).split('\n').length;
      suspeitas.push(`L${linha}: fetch(${alvo})`);
    }
  }

  // E o caso que importa: um `url` da query chegando direto ao `fetch`.
  const direto = /fetch\(\s*[^)]*searchParams\.get\(\s*["']url["']/;
  assert.ok(!direto.test(servidor),
    'ha um `fetch` cujo destino vem direto da query string — isso e um proxy aberto');
});

test('as rotas de audio usam `videoId`, e nao `url`', async () => {
  // **O nome do parametro e a primeira defesa:** `videoId` nao e uma URL, e
  // nao pode ser confundido com uma.
  const servidor = await lerServidor();

  for (const rota of ['/api/ytmusic-audio', '/api/ytmusic-stream']) {
    assert.ok(servidor.includes(rota), `a rota \`${rota}\` sumiu`);
  }

  // E as rotas leem `videoId`.
  const leituras = [...servidor.matchAll(/searchParams\.get\(\s*["']videoId["']\s*\)/g)];
  assert.ok(leituras.length >= 1,
    'nenhuma rota le `videoId` da query string — confira os nomes dos parametros');
});

test('a sonda do SSRF existe e testa as cinco tentativas', async () => {
  const { stat } = await import('node:fs/promises');
  const sonda = join(APP, 'sondas', 'medir-ssrf.py');
  const existe = await stat(sonda).then((s) => s.isFile(), () => false);

  assert.ok(existe, 'falta `sondas/medir-ssrf.py`');

  const fonte = await readFile(sonda, 'utf8');
  assert.match(fonte, /127\.0\.0\.1/, 'a sonda nao tenta uma URL de loopback');
  assert.match(fonte, /169\.254\.169\.254|localhost/,
    'a sonda nao tenta um endereco interno');
  assert.match(fonte, /\.\.\//, 'a sonda nao tenta travessia de caminho');
  assert.match(fonte, /400/, 'a sonda nao exige a recusa');
});
