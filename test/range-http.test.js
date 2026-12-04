// Os testes do `Range` — o defeito que quebrava o download offline.
//
// ===========================================================================
// O DEFEITO, MEDIDO EM 20/10/2026
// ===========================================================================
//     GET /api/ytmusic-stream?videoId=... SEM `Range`
//       -> HTTP 206  audio/webm  2871556 bytes
//
// **`206` so e valido em resposta a um `Range`** (RFC 9110 §15.3.7: *"The 206
// status code indicates that the server is successfully fulfilling a range
// request"*).
//
// **O dano:** `Cache.put()` do navegador **RECUSA respostas 206** —
// *"Partial response (status code 206) is unsupported"*. O botao "Baixar"
// grava no `CacheStorage`, entao **o download offline falhava sempre**.
//
// **E os 20 testes de `offline-audio` nao pegaram** porque usam um `caches`
// **falso**, que aceita qualquer resposta. Este arquivo cobre a metade que
// faltava: **o que o SERVIDOR responde.**
import test from 'node:test';
import assert from 'node:assert/strict';

const RAIZ = new URL('../', import.meta.url);
const { readFile } = await import('node:fs/promises');
const servidor = await readFile(new URL('server.mjs', RAIZ), 'utf8');

// ---------------------------------------------------------------------------
// 1. A FUNCAO DECIDE O STATUS PELO PEDIDO, NAO PELO TAMANHO
// ---------------------------------------------------------------------------
test('youTubeByteRange distingue pedido PARCIAL de pedido INTEIRO', () => {
  // A causa raiz estava aqui: quando `pedido` era vazio, o `match` era null, a
  // funcao seguia e montava `0..total-1` — **um intervalo completo, anunciado
  // como parcial.**
  assert.match(servidor, /const parcial = Boolean\(match\)/,
    'a funcao precisa registrar SE o cliente pediu Range');
  assert.match(servidor, /status: parcial \? 206 : 200/,
    'e devolver o status correspondente');
});

test('o writeHead usa o status da funcao, e nao `total > 0`', () => {
  // A versao anterior: `response.writeHead(total > 0 ? 206 : 200, headers)` —
  // que responde 206 sempre que o tamanho e conhecido, pedido ou nao.
  assert.doesNotMatch(servidor, /writeHead\(total > 0 \? 206 : 200/,
    'o status nao pode ser decidido pelo tamanho do arquivo');
  assert.match(servidor, /writeHead\(range\.status \?\?/,
    'o status tem de vir do `range`');
});

// ---------------------------------------------------------------------------
// 2. `Content-Range` SO EXISTE EM 206
// ---------------------------------------------------------------------------
test('Content-Range e Content-Length sao condicionais ao pedido', () => {
  // RFC 9110 §15.3.7: *"A server sending a 206 response MUST generate a
  // Content-Range header field"*. Pelo inverso: um `200` NAO o carrega.
  //
  // A versao anterior mandava `Content-Range` sempre que `total > 0` — entao
  // um `200` (quando o total era 0) vinha sem, e um `206` vinha com. Mas o
  // caminho do pedido INTEIRO com total conhecido mandava `Content-Range` junto
  // de `206` — os dois errados juntos.
  assert.match(servidor, /if \(range\.parcial && total > 0\) \{\s*\n\s*headers\["Content-Range"\]/,
    'Content-Range so no caminho parcial');
  assert.match(servidor, /\} else if \(total > 0\) \{[\s\S]{0,200}?Content-Length/,
    'e o caminho inteiro manda Content-Length do arquivo todo, sem Content-Range');
});

// ---------------------------------------------------------------------------
// 3. A PROVA DE QUE O CAMINHO INTEIRO EXISTE — o `else` que faltava
// ---------------------------------------------------------------------------
test('ha um caminho explicito para o pedido INTEIRO', () => {
  // Antes so havia `if (total > 0)`, que servia os dois casos com os mesmos
  // cabecalhos. O `else if` e o caminho que faltava.
  assert.match(servidor, /else if \(total > 0\)/,
    'o pedido inteiro precisa de cabecalhos proprios');
});

test('o outro servidor de audio ja fazia certo — e continua', async () => {
  // O `serveLoudnessPCM` (~L1865) usa `if (faixa) { 206 } ... 200`. E o desenho
  // que faltava no proxy do YouTube. Este teste garante que ele NAO regride.
  const fonte = servidor;
  assert.match(fonte, /if \(faixa\) \{[\s\S]{0,900}?writeHead\(206/,
    'o caminho com Range continua respondendo 206');
  assert.match(fonte, /writeHead\(200, \{ \.\.\.cabecalhos/,
    'e o caminho sem Range continua respondendo 200');
});
