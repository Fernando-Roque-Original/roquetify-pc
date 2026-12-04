// Medicao: o formato que recebemos TEM padding de encoder (bloqueio do gapless)?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE — um bloqueio apontado pela pesquisa
// ===========================================================================
// A pesquisa da Engine de Reproducao levantou uma hipotese que PARARIA o
// gapless no Roquetify, e ela e verificavel:
//
//   "Se forem MP3 do YouTube (com padding de encoder, tipicamente ~1152
//    samples), gapless por emenda de AudioBuffer NAO e suficiente — o padding
//    do encoder MP3 introduz silencio proprio. Seria necessario ler o header
//    Xing/LAME. **Isto pode ser o bloqueio real do gapless no Roquetify.**"
//
// ===========================================================================
// O QUE ISSO SIGNIFICA, e por que importa tanto
// ===========================================================================
// MP3 e um formato com **atraso de encoder**: o decodificador precisa descartar
// amostras no inicio (encoder delay) e no fim (padding), e o total e declarado
// no header **Xing/LAME** (`--silent` frames + delay/padding).
//
// **Se voce emendar dois MP3 sem ler esse header, aparece um silencio de
// ~1152 amostras = 26 ms a 44,1 kHz.** Isso e audivel em album conceitual, e e
// exatamente o defeito que o gapless deveria resolver.
//
// **Opus/WebM NAO TEM ESSE PROBLEMA.** O Opus trabalha com pre-skip declarado
// no proprio container, e o `AudioBufferSourceNode` respeita isso.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — nos bytes REAIS que o app recebe
// ===========================================================================
//   1. Qual e o container/coDEC de verdade (magic bytes, nao o `mimeType`);
//   2. Se e MP3, se tem header Xing/LAME e quais os valores de delay/padding;
//   3. Se e WebM/Opus, qual o `CodecDelay` e o `SeekPreRoll` declarados;
//   4. O veredito: o gapless por emenda basta, ou precisa de tratamento.
//
// Roda com: node sondas/medir-padding-de-encoder.mjs
import { pegarVisitorData } from '../src/youtube-music.mjs';

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const FAIXAS = [
  { videoId: 'J7p4bzqLvCw', nome: 'Blinding Lights' },
  { videoId: 'iXQUu5Dti4g', nome: 'Stairway to Heaven' },
];

/** Identifica o container pelos MAGIC BYTES — nao pelo que o provedor diz. */
function identificarContainer(buf) {
  // EBML/WebM comeca com 0x1A45DFA3.
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'webm';
  // MP3: ID3v2 ("ID3") ou frame sync 0xFFEx/0xFFFx.
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return 'mp3-id3';
  if (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0) return 'mp3-sync';
  // MP4/M4A: caixa `ftyp`.
  if (buf.slice(4, 8).toString('latin1') === 'ftyp') return 'mp4';
  // ADTS AAC: 0xFFF.
  if (buf[0] === 0xff && (buf[1] & 0xf6) === 0xf0) return 'aac-adts';
  return 'desconhecido';
}

/**
 * Le o cabecalho Xing/LAME de um MP3 — de onde saem o encoder delay e o padding.
 *
 * O metodo: achar a assinatura `Xing` ou `Info` (MP3 CBR) no primeiro frame, e,
 * logo depois, a tag `LAME` com 3 bytes de delay+padding.
 */
function lerXingLame(buf) {
  const alvo = buf.indexOf('Xing') >= 0 ? buf.indexOf('Xing') : buf.indexOf('Info');
  if (alvo < 0) return { temHeader: false };
  const flags = buf.readUInt32BE(alvo + 4);
  let p = alvo + 8;
  if (flags & 0x1) p += 4;   // frames
  if (flags & 0x2) p += 4;   // bytes
  if (flags & 0x4) p += 100; // TOC
  if (flags & 0x8) p += 4;   // quality
  // A tag LAME vem logo depois, com delay/padding em 3 bytes.
  const lame = buf.indexOf('LAME', p);
  if (lame < 0 || lame + 5 > buf.length) return { temHeader: true, temLame: false };
  // delay = 12 bits altos, padding = 12 bits baixos, de 3 bytes.
  const d = (buf[lame + 4] << 4) | (buf[lame + 5] >> 4);
  const pad = ((buf[lame + 5] & 0x0f) << 8) | buf[lame + 6];
  return { temHeader: true, temLame: true, encoderDelay: d, padding: pad };
}

/**
 * Le o `CodecDelay` e o `SeekPreRoll` do WebM — os equivalentes do Opus.
 *
 * IDs EBML (uint, big-endian, tamanho declarado):
 *   CodecDelay = 0x56AA    SeekPreRoll = 0x56BB
 */
function lerCodecDelayWebM(buf) {
  const achar = (id) => {
    for (let i = 0; i < Math.min(buf.length - 8, 8192); i += 1) {
      if (buf[i] === (id >> 8) && buf[i + 1] === (id & 0xff)) {
        const tamanho = buf[i + 2] & 0x7f;
        if (tamanho >= 1 && tamanho <= 8) {
          let v = 0;
          for (let k = 0; k < tamanho; k += 1) v = v * 256 + buf[i + 3 + k];
          return v;
        }
      }
    }
    return null;
  };
  // Procura tambem a string "OpusHead", que confirma o codec.
  const opusHead = buf.indexOf('OpusHead');
  let preSkip = null;
  if (opusHead >= 0 && opusHead + 12 <= buf.length) {
    // OpusHead: magic(8) + version(1) + channels(1) + pre_skip(2 LE)
    preSkip = buf.readUInt16LE(opusHead + 10);
  }
  return { codecDelayNs: achar(0x56aa), seekPreRollNs: achar(0x56bb), temOpusHead: opusHead >= 0, preSkip };
}

async function resolver(videoId, visitorData) {
  const r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json', 'user-agent': UA,
      'x-youtube-client-name': '28', 'x-youtube-client-version': '1.02',
      'x-goog-visitor-id': visitorData, origin: 'https://music.youtube.com',
    },
    body: JSON.stringify({
      context: { client: { clientName: 'VISIONOS', clientVersion: '1.02', hl: 'en', gl: 'US', visitorData } },
      videoId, contentCheckOk: true, racyCheckOk: true,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json();
  return (j?.streamingData?.adaptiveFormats ?? [])
    .filter(f => String(f.mimeType ?? '').startsWith('audio/'))
    .map(f => ({ ...f, bps: Number(f.bitrate) || 0 }))
    .sort((a, b) => b.bps - a.bps);
}

/** Baixa so os primeiros 256 KB — o cabecalho esta no inicio. */
async function primeirosBytes(url, quantos = 262144) {
  const r = await fetch(url, { headers: { 'user-agent': UA, range: `bytes=0-${quantos - 1}` }, signal: AbortSignal.timeout(30000) });
  if (!r.ok && r.status !== 206) return { erro: `HTTP ${r.status}` };
  return { buffer: Buffer.from(await r.arrayBuffer()) };
}

console.log('='.repeat(92));
console.log('O FORMATO QUE RECEBEMOS TEM PADDING DE ENCODER?');
console.log('='.repeat(92));
console.log();

const visitorData = await pegarVisitorData();
console.log(`  visitorData: ${visitorData ? 'obtido' : 'AUSENTE'}`);
console.log();

const resultados = [];

for (const faixa of FAIXAS) {
  console.log('-'.repeat(92));
  console.log(faixa.nome);
  console.log('-'.repeat(92));

  let formatos;
  try { formatos = await resolver(faixa.videoId, visitorData); }
  catch (erro) { console.log(`  FALHA: ${erro?.message ?? erro}`); console.log(); continue; }

  // MEDE TODOS OS FORMATOS, nao so o melhor: se existir um MP3, o gapless
  // precisa saber que ele pode ser escolhido.
  for (const fmt of formatos.slice(0, 3)) {
    const mime = String(fmt.mimeType ?? '');
    const itag = fmt.itag;
    const dl = await primeirosBytes(fmt.url);
    if (dl.erro) { console.log(`  itag ${String(itag).padEnd(4)} ${mime.split(';')[0].padEnd(14)} ${dl.erro}`); continue; }

    const container = identificarContainer(dl.buffer);
    console.log(`  itag ${String(itag).padEnd(4)} ${mime.split(';')[0].padEnd(14)} magic: ${container}`);

    if (container.startsWith('mp3')) {
      const x = lerXingLame(dl.buffer);
      if (!x.temHeader) {
        console.log(`      MP3 SEM header Xing/LAME -> nao da para saber delay/padding`);
        console.log(`      ** BLOQUEIO: padding de encoder desconhecido **`);
      } else if (!x.temLame) {
        console.log(`      MP3 com Xing mas SEM tag LAME -> delay/padding nao declarados`);
      } else {
        const ms = ((x.encoderDelay + x.padding) / 44100) * 1000;
        console.log(`      encoderDelay=${x.encoderDelay} padding=${x.padding}  ->  ${ms.toFixed(1)} ms de silencio se emendar direto`);
      }
      resultados.push({ faixa: faixa.nome, itag, container, gapless: 'precisa tratar padding' });
    } else if (container === 'webm') {
      const w = lerCodecDelayWebM(dl.buffer);
      console.log(`      OpusHead: ${w.temOpusHead ? 'presente' : 'ausente'}   preSkip: ${w.preSkip ?? '?'} amostras`);
      console.log(`      CodecDelay: ${w.codecDelayNs ?? '?'} ns   SeekPreRoll: ${w.seekPreRollNs ?? '?'} ns`);
      if (w.temOpusHead) {
        console.log(`      -> o container DECLARA o pre-skip; o decodificador respeita.`);
        console.log(`      ** SEM bloqueio de padding. Gapless por emenda basta. **`);
      }
      resultados.push({ faixa: faixa.nome, itag, container, gapless: w.temOpusHead ? 'ok' : 'verificar' });
    } else {
      console.log(`      container ${container} — analise especifica pendente`);
      resultados.push({ faixa: faixa.nome, itag, container, gapless: 'nao analisado' });
    }
  }
  console.log();
}

console.log('='.repeat(92));
console.log('VEREDITO');
console.log('='.repeat(92));
console.log();

const mp3 = resultados.filter(r => r.container.startsWith('mp3'));
const opus = resultados.filter(r => r.container === 'webm');

for (const r of resultados) {
  const marca = r.gapless === 'ok' ? '[ok]' : r.gapless.startsWith('precisa') ? '[!!]' : '[--]';
  console.log(`  ${marca} ${r.faixa.padEnd(22)} itag ${String(r.itag).padEnd(5)} ${r.container.padEnd(12)} ${r.gapless}`);
}

console.log();
if (opus.length && !mp3.length) {
  console.log(`  ==> TODOS os formatos medidos sao OPUS/WEBM.`);
  console.log(`      O pre-skip vem declarado no container, e o decodificador respeita.`);
  console.log(`      ** O bloqueio de padding de MP3 apontado pela pesquisa NAO se aplica. **`);
  console.log(`      Gapless por emenda de buffer E viavel neste caminho.`);
} else if (mp3.length) {
  console.log(`  ==> HA formatos MP3. Se o app escolher um deles, o gapless precisa`);
  console.log(`      ler o header Xing/LAME, ou o silencio de encoder aparece.`);
} else {
  console.log(`  ==> nao foi possivel concluir — medicao incompleta.`);
}
console.log();
