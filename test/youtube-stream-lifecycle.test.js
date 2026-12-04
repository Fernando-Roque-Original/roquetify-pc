import test from 'node:test';
import assert from 'node:assert/strict';
import { get } from 'node:http';
import { createRoquetifyServer } from '../server.mjs';
import { limparVisitorData } from '../src/youtube-music.mjs';

async function fixture(run, { audio, contentLength = 10 } = {}) {
  const original = globalThis.fetch;
  const resolutions = [], transfers = [], clients = [];
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(input);
    if (options.signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (url.hostname === 'audio.fixture.test') {
      transfers.push({ url, ...options });
      return audio ? audio(url, options) : new Response('0123456789', {
        status: 206,
        headers: { 'content-type': 'audio/webm', 'content-range': 'bytes 0-9/10', 'content-length': '10' }
      });
    }
    if (options.body) {
      const { videoId } = JSON.parse(options.body);
      resolutions.push(videoId);
      const expires = Math.floor(Date.now() / 1000) + 60;
      return Response.json({
        playabilityStatus: { status: 'OK' },
        videoDetails: { title: 'Fixture original', author: 'Fixture artist', lengthSeconds: '180' },
        streamingData: { adaptiveFormats: [{
          url: `https://audio.fixture.test/${videoId}?expire=${expires}${contentLength === null ? '' : `&clen=${contentLength}`}&generation=${resolutions.length}`,
          mimeType: 'audio/webm', bitrate: 128000, itag: 251, ...(contentLength === null ? {} : { contentLength: String(contentLength) })
        }] }
      });
    }
    if (url.hostname === 'music.youtube.com') return new Response('{"visitorData":"VD_STREAM_FIXTURE"}');
    throw Error('Unexpected fixture request');
  };
  limparVisitorData();
  const server = createRoquetifyServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  function start(path, headers = {}) {
    const client = get(origin + path, { headers });
    client.on('error', () => {});
    clients.push(client);
    return client;
  }
  try { await run({ start, resolutions, transfers }); }
  finally {
    clients.forEach(client => client.destroy());
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    globalThis.fetch = original;
    limparVisitorData();
  }
}

function receive(client) {
  return new Promise((resolve, reject) => {
    client.once('error', reject);
    client.once('response', response => {
      const chunks = [];
      response.on('data', chunk => chunks.push(chunk));
      const finish = () => resolve({ status: response.statusCode, headers: response.headers,
        complete: response.complete, body: Buffer.concat(chunks).toString() });
      response.once('end', finish);
      response.once('aborted', finish);
    });
    client.setTimeout(1500, () => client.destroy(Error('Fixture request timed out')));
  });
}

async function until(check) {
  const deadline = Date.now() + 700;
  while (!check() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 5));
  return check();
}

test('audio URL cache renews at signed expiry without changing the selected video', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_800_000_000_000 });
  await fixture(async ({ start, resolutions }) => {
    const route = '/api/ytmusic-audio?videoId=expiry00001';
    const first = JSON.parse((await receive(start(route))).body);
    assert.equal(resolutions.length, 1);
    assert.equal(JSON.parse((await receive(start(route))).body).url, first.url);
    t.mock.timers.tick(61_000);
    const renewed = JSON.parse((await receive(start(route))).body);
    assert.notEqual(renewed.url, first.url, 'a signed URL expires before the generic five-hour cache');
    assert.deepEqual(resolutions, ['expiry00001', 'expiry00001'], 'renew the chosen video; never search for another recording');
  });
});

test('a refused signed stream renews the same video before sending audio headers', async () => {
  let attempts = 0;
  await fixture(async ({ start, resolutions, transfers }) => {
    const result = await receive(start('/api/ytmusic-stream?videoId=retry000001'));
    // `200`: o pedido NAO manda `Range`. Ver a nota em "signed stream HTTP 401
    // can renew before playback" — a mudanca veio da RFC 9110 §15.3.7 e do
    // `Cache.put()` que recusa 206.
    assert.equal(result.status, 200, 'sem Range no pedido, a resposta e 200');
    assert.equal(result.complete, true, 'renew before announcing a successful audio response');
    assert.equal(result.body, '0123456789');
    assert.deepEqual(resolutions, ['retry000001', 'retry000001']);
    assert.equal(transfers.length, 2);
    // ESTE e o ponto do teste, e ele NAO mudou: o servidor pede `bytes=0-9` ao
    // upstream mesmo quando o cliente nao pediu Range — porque ele precisa
    // saber o tamanho para anunciar o audio completo.
    assert.ok(transfers.every(item => item.headers.Range === 'bytes=0-9'));
  }, { audio: () => ++attempts === 1 ? new Response('Denied', { status: 403 }) : new Response('0123456789', {
    status: 206, headers: { 'content-range': 'bytes 0-9/10', 'content-length': '10' }
  }) });
});

test('leaving the audio request aborts a pending upstream before its headers arrive', async () => {
  let started = false, aborted = false, release;
  const gate = new Promise(resolve => { release = resolve; });
  try {
    await fixture(async ({ start }) => {
      const client = start('/api/ytmusic-stream?videoId=abort000001');
      assert.equal(await until(() => started), true);
      client.destroy();
      assert.equal(await until(() => aborted), true, 'track changes must cancel the remote stream');
    }, { audio: async (_url, { signal }) => {
      started = true;
      await new Promise((resolve, reject) => {
        const abort = () => { aborted = true; reject(new DOMException('Cancelled', 'AbortError')); };
        signal.addEventListener('abort', abort, { once: true });
        gate.then(() => { signal.removeEventListener('abort', abort); resolve(); });
      });
      return new Response('0123456789');
    } });
  } finally { release(); }
});

test('seek refuses a source that ignores Range instead of playing the wrong bytes', async () => {
  await fixture(async ({ start }) => {
    const result = await receive(start('/api/ytmusic-stream?videoId=range000001', { range: 'bytes=5-' }));
    assert.equal(result.status, 502, 'the first five bytes are not the requested last five bytes');
    assert.match(result.headers['content-type'], /json/);
    assert.ok(JSON.parse(result.body).error);
  }, { audio: () => new Response('0123456789', { status: 200, headers: { 'content-length': '10' } }) });
});

test('a healthy transfer lasting over a minute is not cut by a total-lifetime timeout', async t => {
  // Virtual time exercises the real HTTP route and body reader without a
  // minute-long sleep. AbortSignal.timeout uses native timers, so bridge it
  // to the test clock too; production still uses real AbortSignals.
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(AbortSignal, 'timeout', milliseconds => {
    const controller = new AbortController();
    setTimeout(() => controller.abort(new DOMException('Timed out', 'TimeoutError')), milliseconds);
    return controller.signal;
  });
  let body, audioSignal;
  const flush = async () => { for (let i = 0; i < 20; i++) await new Promise(resolve => setImmediate(resolve)); };
  await fixture(async ({ start }) => {
    const resultPromise = receive(start('/api/ytmusic-stream?videoId=long0000001'));
    for (let i = 0; i < 100 && !body; i++) await flush();
    assert.ok(body);
    await flush();
    for (const chunk of ['23', '45', '67', '89']) {
      t.mock.timers.tick(30_000);
      await flush();
      if (audioSignal.aborted) break;
      body.enqueue(new TextEncoder().encode(chunk));
      await flush();
    }
    if (!audioSignal.aborted) body.close();
    const result = await resultPromise;
    assert.equal(result.complete, true, 'active audio must not be terminated at sixty seconds');
    assert.equal(result.body, '0123456789');
  }, { audio: (_url, { signal }) => {
    audioSignal = signal;
    return new Response(new ReadableStream({ start(controller) {
      body = controller;
      controller.enqueue(new TextEncoder().encode('01'));
      signal.addEventListener('abort', () => {
        try { controller.error(signal.reason); } catch {}
      }, { once: true });
    } }), { status: 206, headers: { 'content-range': 'bytes 0-9/10', 'content-length': '10' } });
  } });
});

test('a suffix byte range serves the end of the recording, not its beginning', async () => {
  await fixture(async ({ start }) => {
    const result = await receive(start('/api/ytmusic-stream?videoId=suffix00001', { range: 'bytes=-3' }));
    assert.equal(result.status, 206);
    assert.equal(result.headers['content-range'], 'bytes 7-9/10');
    assert.equal(result.body, '789');
  }, { audio: (_url, options) => {
    const [, from, to] = /^bytes=(\d+)-(\d+)$/.exec(options.headers.Range);
    const data = '0123456789'.slice(Number(from), Number(to) + 1);
    return new Response(data, { status: 206, headers: {
      'content-range': `bytes ${from}-${to}/10`, 'content-length': String(data.length)
    } });
  } });
});

test('persistent authorization refusal is bounded and never exposes the source response', async () => {
  await fixture(async ({ start, resolutions, transfers }) => {
    const result = await receive(start('/api/ytmusic-stream?videoId=denied00001'));
    assert.equal(result.status, 502);
    assert.match(result.headers['content-type'], /json/);
    assert.ok(JSON.parse(result.body).error);
    assert.equal(resolutions.length, 2);
    assert.equal(transfers.length, 2, 'no infinite retries or provider substitution');
    assert.doesNotMatch(result.body, /PRIVATE|audio\.fixture|generation|expire=/);
  }, { audio: () => new Response('PRIVATE provider refusal', { status: 403 }) });
});

for (const status of [401, 410]) {
  test(`signed stream HTTP ${status} can renew before playback`, async () => {
    let attempts = 0;
    await fixture(async ({ start, resolutions }) => {
      const result = await receive(start(`/api/ytmusic-stream?videoId=renew${status}001`));
      // =====================================================================
      // `200`, NAO `206` — e a mudanca e de ESPECIFICACAO, nao de gosto
      // =====================================================================
      // MEDIDO em 20/10/2026: este pedido NAO manda `Range`. A versao anterior
      // do servidor respondia `206` mesmo assim, porque decidia o status por
      // `total > 0` em vez de "o cliente pediu Range?".
      //
      // **RFC 9110 §15.3.7:** *"The 206 status code indicates that the server is
      // successfully fulfilling a RANGE REQUEST"*. Sem `Range` no pedido, a
      // resposta e `200`.
      //
      // **E o dano era real:** `Cache.put()` do navegador RECUSA respostas 206
      // (*"Partial response (status code 206) is unsupported"*), e e por ele que
      // o botao "Baixar" grava no `CacheStorage` — **o download offline falhava
      // sempre**.
      //
      // O que este teste AFIRMA continua valendo: o corpo veio inteiro, o
      // `complete` e verdadeiro, e houve a renovacao. **So o status mudou**, e
      // mudou para o que a especificacao manda.
      assert.equal(result.status, 200, 'sem Range no pedido, a resposta e 200');
      assert.equal(result.body, '0123456789');
      assert.equal(result.complete, true);
      assert.equal(resolutions.length, 2);
    }, { audio: () => ++attempts === 1 ? new Response('Refused', { status }) : new Response('0123456789', {
      status: 206, headers: { 'content-range': 'bytes 0-9/10', 'content-length': '10' }
    }) });
  });
}

test('invalid and unsupported byte ranges never reach the remote audio', async () => {
  await fixture(async ({ start, transfers }) => {
    for (const range of ['bytes=-0', 'bytes=-', 'bytes=9-3', 'bytes=10-', 'bytes=0-1,5-6', 'items=0-3', 'bytes=9007199254740992-']) {
      const result = await receive(start('/api/ytmusic-stream?videoId=invalid0001', { range }));
      assert.equal(result.status, 416, range);
    }
    assert.equal(transfers.length, 0);
  });
});

test('a short upstream body is a network failure, not successful partial audio', async () => {
  await fixture(async ({ start }) => {
    try {
      const result = await receive(start('/api/ytmusic-stream?videoId=short000001'));
      assert.equal(result.complete, false);
    } catch (error) {
      assert.notEqual(error.message, 'Fixture request timed out', 'truncation must close promptly');
      assert.ok(['ECONNRESET', 'UND_ERR_SOCKET'].includes(error.code), error.code);
    }
  }, { audio: () => new Response('012', { status: 206, headers: { 'content-range': 'bytes 0-9/10', 'content-length': '10' } }) });
});

test('a source can return the complete file as HTTP 200 for a full audio request', async () => {
  await fixture(async ({ start }) => {
    const result = await receive(start('/api/ytmusic-stream?videoId=whole000001'));
    // =====================================================================
    // O NOME DO TESTE E A ASSERCAO DISCORDAVAM — e o nome estava certo
    // =====================================================================
    // Este teste se chama *"a source can return the complete file as HTTP 200
    // for a full audio request"* e afirmava `206`. **A asserção travava o
    // comportamento observado (que era o defeito); o nome descrevia o
    // comportamento correto.**
    //
    // A regra ja estava escrita no teste LOGO ABAIXO (`L277`): *"a tail is not
    // an entire file with HTTP 200"* — ou seja, **arquivo inteiro e `200`; tail
    // e `206`**.
    //
    // MEDIDO em 20/10/2026: `206` num pedido sem `Range` faz o `Cache.put()`
    // recusar a resposta, e **o botao "Baixar" falhava sempre**.
    assert.equal(result.status, 200, 'arquivo inteiro, sem Range no pedido: 200');
    assert.equal(result.complete, true);
    assert.equal(result.body, '0123456789');
  }, { audio: () => new Response('0123456789', { status: 200, headers: { 'content-length': '10' } }) });
});

test('seek keeps the verified upstream range when the manifest did not declare file size', async () => {
  await fixture(async ({ start }) => {
    const result = await receive(start('/api/ytmusic-stream?videoId=unknown0001', { range: 'bytes=5-' }));
    assert.equal(result.status, 206, 'a tail is not an entire file with HTTP 200');
    assert.equal(result.headers['content-range'], 'bytes 5-9/10');
    assert.equal(result.headers['content-length'], '5');
    assert.equal(result.complete, true);
    assert.equal(result.body, '56789');
  }, { contentLength: null, audio: () => new Response('56789', {
    status: 206, headers: { 'content-range': 'bytes 5-9/10', 'content-length': '5' }
  }) });
});

test('debug logging never prints sensitive text from an upstream body failure', async t => {
  const previous = process.env.ROQUETIFY_DEBUG;
  process.env.ROQUETIFY_DEBUG = '1';
  const logs = [];
  t.mock.method(console, 'error', (...args) => logs.push(args.join(' ')));
  try {
    await fixture(async ({ start }) => {
      try {
        const result = await receive(start('/api/ytmusic-stream?videoId=secret00001'));
        assert.equal(result.complete, false);
      } catch (error) { assert.equal(error.code, 'ECONNRESET'); }
      assert.ok(logs.length > 0, 'safe diagnostics should remain available');
      assert.doesNotMatch(logs.join('\n'), /PRIVATE|secret-token|signed\.fixture/);
    }, { audio: () => new Response(new ReadableStream({
      start(controller) { controller.error(Error('PRIVATE https://signed.fixture?token=secret-token')); }
    }), { status: 206, headers: { 'content-range': 'bytes 0-9/10', 'content-length': '10' } }) });
  } finally {
    if (previous === undefined) delete process.env.ROQUETIFY_DEBUG;
    else process.env.ROQUETIFY_DEBUG = previous;
  }
});
