import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { EventEmitter } from 'node:events';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { obterOuCriarBarramentoAudio } from '../src/barramento-audio.mjs';
import { createLyricsDiscovery } from '../src/lyrics-discovery.mjs';
import { chaveItemFila, sincronizarAdicaoNoShuffle, desembaralharFila } from '../src/fila-shuffle.mjs';
import { parseId3v2 } from '../src/biblioteca-local-node.mjs';
import { criarDiscordRpc } from '../electron/discord-rpc.mjs';
import { abortarConversoes, correrComando } from '../electron/converter-audio.mjs';

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function criarAudioContextFalso({ state = 'running', falharConnectB = false } = {}) {
  const conexoes = [];
  let resumeCalls = 0;
  let resolverResume = null;
  const makeNode = (nome, extra = {}) => ({
    nome,
    ...extra,
    connect(alvo) {
      if (falharConnectB && nome === 'srcB') throw new Error('connect B falhou');
      conexoes.push(`${nome}->${alvo?.nome ?? 'dest'}`);
    },
    disconnect(alvo) {
      conexoes.push(`${nome}-/->${alvo?.nome ?? '*'}`);
    },
  });
  let srcCount = 0;
  return {
    get conexoes() { return conexoes; },
    get resumeCalls() { return resumeCalls; },
    resolverResume() { resolverResume?.(); },
    ctx: {
      state,
      currentTime: 10,
      destination: { nome: 'destination' },
      resume() {
        resumeCalls += 1;
        return new Promise((res) => {
          resolverResume = () => {
            this.state = 'running';
            res();
          };
        });
      },
      createMediaElementSource() {
        srcCount += 1;
        return makeNode(srcCount === 1 ? 'srcA' : 'srcB');
      },
      createGain() {
        return makeNode('gain', {
          gain: {
            value: 1,
            cancelScheduledValues() {},
            setValueAtTime(v) { this.value = v; },
            linearRampToValueAtTime(v) { this.value = v; },
          },
        });
      },
      createAnalyser() {
        return makeNode('analyser');
      },
    },
  };
}

test('Onda 11 (Áudio): inserirProcessador é idempotente e não duplica conexão no masterVolumeGain', () => {
  const fake = criarAudioContextFalso();
  const audioA = {};
  const bus = obterOuCriarBarramentoAudio({ audioA, AudioContextImpl: () => fake.ctx });
  assert.equal(bus.garantirMontado(), true);

  let saidaConnects = 0;
  const procIn = { nome: 'eqIn' };
  const procOut = {
    nome: 'eqOut',
    connect() { saidaConnects += 1; },
    disconnect() {},
  };

  assert.equal(bus.inserirProcessador(procIn, procOut), true);
  assert.equal(bus.inserirProcessador(procIn, procOut), true);
  assert.equal(saidaConnects, 1, 'chamar inserirProcessador com o mesmo par não pode conectar duas vezes (+6 dB)');
});

test('Onda 11 (Áudio): retomar() trata interrupted/closed e deduplica chamadas simultâneas; Deck B recupera de erro de connect', async () => {
  const fake = criarAudioContextFalso({ state: 'interrupted', falharConnectB: true });
  const audioA = {};
  const audioB = {};
  const bus = obterOuCriarBarramentoAudio({ audioA, AudioContextImpl: () => fake.ctx });
  bus.garantirMontado();

  const p1 = bus.retomar();
  const p2 = bus.retomar();
  assert.equal(fake.resumeCalls, 1, 'chamadas concorrentes devem compartilhar uma única promise de resume');
  fake.resolverResume();
  assert.equal(await p1, true);
  assert.equal(await p2, true);

  fake.ctx.state = 'closed';
  assert.equal(await bus.retomar(), false, 'AudioContext fechado nunca deve responder true em retomar()');

  assert.equal(bus.conectarDeckB(audioB), false, 'falha de connect no Deck B não pode marcar Deck B como conectado');
});

test('Onda 11 (Letras): busca global complementa resultados locais curtos e aplica offset % limit', async () => {
  const service = createLyricsDiscovery({
    apiKey: () => 'key-ok',
    fetchImpl: async () => Response.json({
      message: {
        header: { status_code: 200, available: 10 },
        body: {
          track_list: [
            { track: { track_id: 1, track_name: 'Ignorada 0', artist_name: 'A', track_length: 100 } },
            { track: { track_id: 2, track_name: 'Global 1', artist_name: 'B', track_length: 180 } },
            { track: { track_id: 3, track_name: 'Global 2', artist_name: 'C', track_length: 200 } },
          ],
        },
      },
    }),
  });
  service.remember({ id: 99, trackName: 'Local Hit', artistName: 'Artista Local', plainLyrics: 'estrelas brilham no ceu', duration: 150 });

  const res = await service.search('estrelas brilham', { limit: 2, offset: 1 });
  assert.equal(res.scope, 'global');
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].name, 'Global 1');
  assert.equal(res.items[1].name, 'Global 2');
});

test('Onda 11 (Shuffle): chaveItemFila diferencia ocorrências repetidas via entryId mantendo compatibilidade sem entryId', () => {
  const a1 = { id: 'yt:abc', entryId: 'occ-1', name: 'Faixa', creator: 'Artista' };
  const a2 = { id: 'yt:abc', entryId: 'occ-2', name: 'Faixa', creator: 'Artista' };
  assert.equal(chaveItemFila({ id: 'yt:abc' }), 'yt:abc');
  assert.notEqual(chaveItemFila(a1), chaveItemFila(a2));

  const original = sincronizarAdicaoNoShuffle([a1], a2, 'fim');
  assert.equal(original.length, 2, 'segunda ocorrência da mesma faixa com entryId distinto não pode ser descartada');
  assert.equal(desembaralharFila(original, { id: 'yt:abc', entryId: 'occ-2' }).novoIndice, 1);
});

test('Onda 11 (Biblioteca Local): parseId3v2 desfaz unsync (flags & 0x80) e lê duração TLEN', () => {
  function syncsafe(n) {
    return Buffer.from([(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f]);
  }
  const makeFrame = (id, text) => {
    const body = Buffer.concat([Buffer.from([0x03]), Buffer.from(text, 'utf8')]);
    const hdr = Buffer.alloc(10);
    hdr.write(id, 0, 4, 'ascii');
    hdr.writeUInt32BE(body.length, 4);
    return Buffer.concat([hdr, body]);
  };
  const rawFrames = Buffer.concat([
    makeFrame('TIT2', 'Canção Unsync'),
    makeFrame('TPE1', 'Artista Teste'),
    makeFrame('TLEN', '215000'),
  ]);
  // Simula unsync inserindo 0x00 após 0xFF dentro da zona de payload (e marca flags = 0x80).
  const payloadComUnsync = Buffer.concat([
    rawFrames,
    Buffer.from([0xff, 0x00, 0xaa]),
  ]);
  const header = Buffer.concat([
    Buffer.from('ID3', 'ascii'),
    Buffer.from([3, 0, 0x80]),
    syncsafe(payloadComUnsync.length),
  ]);
  const meta = parseId3v2(Buffer.concat([header, payloadComUnsync]));
  assert.equal(meta.title, 'Canção Unsync');
  assert.equal(meta.artist, 'Artista Teste');
  assert.equal(meta.durationSeconds, 215);
});

test('Onda 11 (Electron): Discord RPC aborta varredura em voo no destruir() e converter-audio expõe abortarConversoes + timeout', async () => {
  let destroyedCount = 0;
  const fakeSockets = [];
  const rpc = criarDiscordRpc({
    caminhosImpl: () => ['pipe-0', 'pipe-1'],
    conectarImpl: () => {
      const sock = new EventEmitter();
      sock.destroyed = false;
      sock.destroy = () => {
        sock.destroyed = true;
        destroyedCount += 1;
      };
      fakeSockets.push(sock);
      return sock;
    },
  });
  rpc.definirAtivo(true);
  assert.equal(fakeSockets.length, 1);
  rpc.destruir();
  assert.equal(destroyedCount, 1, 'destruir() precisa cancelar e destruir o socket da tentativa em andamento');

  assert.equal(typeof abortarConversoes, 'function');
  const res = await correrComando('__comando_inexistente_onda11__', [], { timeoutMs: 500 });
  assert.equal(res.ok, false);
});

test('Onda 11 (Integridade Estrutural): sw.js, visualizador, main.mjs, qol-celular e ServidorLocal.java têm as correções aplicadas', async () => {
  const [sw, vis, mainJs, qolCel, srvJava] = await Promise.all([
    readFile(join(APP, 'sw.js'), 'utf8'),
    readFile(join(APP, 'src', 'visualizador-runtime.mjs'), 'utf8'),
    readFile(join(APP, 'electron', 'main.mjs'), 'utf8'),
    readFile(join(APP, 'src', 'qol-celular.mjs'), 'utf8'),
    readFile(resolve(APP, '..', 'roquefity-normal-celular', 'app-android', 'java', 'com', 'roquetify', 'desktop', 'ServidorLocal.java'), 'utf8'),
  ]);

  assert.match(sw, /response\.status === 200 && response\.type === "basic"/);
  assert.match(sw, /Response\.error\(\)/);
  assert.match(vis, /if \(rodando && !usandoSetInterval\) id = pedirQuadro\(passo\);/);
  assert.match(mainJs, /appServer\?\.closeAllConnections\?\.\(\)/);
  assert.match(mainJs, /abortarConversoes\(\)/);
  assert.match(mainJs, /ondeEstava\.estavaMaximizada === true/);
  assert.match(qolCel, /\.home-chip/);
  assert.match(qolCel, /pointerType !== "touch"/);
  assert.match(qolCel, /addEventListener\("touchstart", aoComecarToque, \{ passive: false \}\)/);
  assert.match(srvJava, /resSp\.httpStatus != 401 && resSp\.httpStatus != 403 && resSp\.httpStatus != 404/);
  assert.match(srvJava, /artista\.isEmpty\(\) && artistIdParam\.isEmpty\(\) && idParam\.isEmpty\(\) && faixa\.isEmpty\(\)/);
});
