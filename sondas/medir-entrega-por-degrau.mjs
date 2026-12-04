// Medicao: quanto cada degrau REALMENTE ENTREGA ao baixar?
//
// ===========================================================================
// POR QUE ESTA SONDA EXISTE — a diferenca entre DECLARAR e ENTREGAR
// ===========================================================================
// A sonda anterior (`medir-degraus-da-cascata.mjs`) mediu o `contentLength`
// que o /player DECLARA. Resultado:
//
//     VISIONOS   3.350.747 B   (200 s -> 134 kbps)
//     IOS        3.350.747 B   -> IDENTICO
//     ANDROID    3.350.747 B   -> IDENTICO
//
// **Mas o cofre registra outra coisa**, em `src/youtube-music.mjs`:
//
//     "O VISIONOS vem primeiro por MEDICAO, nao por preferencia: e o unico que
//      entrega o arquivo inteiro. O IOS, que era o primeiro, para em
//      1048576 bytes."
//
// As duas medidas nao podem estar certas ao mesmo tempo. Ou:
//   (a) o IOS melhorou desde aquela medicao, ou
//   (b) a limitacao do IOS esta na ENTREGA, nao no que ele declara.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE
// ===========================================================================
// Baixa o audio de verdade, por degrau, e compara os BYTES RECEBIDOS com o
// `contentLength` DECLARADO. E o unico jeito de separar (a) de (b).
//
// A REGRA DO ADR-003 e sobre o que TOCA. Um tamanho declarado nao toca. Por
// isso a medicao certa e a de bytes no corpo da resposta.
//
// NOTA DE CUSTO: isto baixa ~3-8 MB por degrau. Sao 4 degraus x 3 faixas =
// ate ~50 MB. Roda uma vez, e por isso a sonda aceita um limite de faixas.
//
// Roda com: node sondas/medir-entrega-por-degrau.mjs
import { CLIENTS, pegarVisitorData } from '../src/youtube-music.mjs';

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const UA_PADRAO = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// O numero magico que o cofre nomeia. Se um degrau parar aqui, confirma.
const TETO_HISTORICO = 1048576;

const FAIXAS = [
  { videoId: 'J7p4bzqLvCw', nome: 'Blinding Lights / The Weeknd', segundos: 200 },
  { videoId: 'o50J2xg8-sU', nome: 'Negro Drama / Racionais MCs', segundos: 428 },
];

/** Monta a requisicao como o app monta, e devolve o melhor formato. */
async function obterFormato(faixa, client, visitorData) {
  const contexto = client.exigirVisitorData
    ? { ...(client.contextoEstatico ?? {}), visitorData }
    : { ...(client.context ?? {}) };
  if (client.exigirVisitorData && !contexto.visitorData) return { erro: 'sem visitorData' };

  const cabecalhos = {
    'content-type': 'application/json',
    'user-agent': client.userAgent || UA_PADRAO,
    'x-goog-api-format-version': '2',
    'accept-language': 'en-US,en;q=0.9',
  };
  if (client.clientNameNum) {
    cabecalhos['x-youtube-client-name'] = String(client.clientNameNum);
    cabecalhos['x-youtube-client-version'] = client.clientVersion;
    cabecalhos.origin = 'https://music.youtube.com';
  }
  if (contexto.visitorData) cabecalhos['x-goog-visitor-id'] = contexto.visitorData;

  const r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`, {
    method: 'POST',
    headers: cabecalhos,
    body: JSON.stringify({
      context: { client: { clientName: client.name, clientVersion: client.clientVersion, hl: 'en', gl: 'US', ...contexto } },
      videoId: faixa.videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) return { erro: `HTTP ${r.status}` };
  const json = await r.json();
  const status = json?.playabilityStatus?.status;
  if (status !== 'OK') return { erro: status ?? 'sem status' };

  const deAudio = (json?.streamingData?.adaptiveFormats ?? [])
    .filter(f => String(f.mimeType ?? '').startsWith('audio/'))
    .map(f => ({ ...f, bps: Number(f.bitrate) || 0 }))
    .sort((a, b) => b.bps - a.bps);
  if (!deAudio.length) return { erro: 'sem formato de audio' };

  const escolhido = deAudio[0];
  if (typeof escolhido.url !== 'string') {
    return { erro: `sem url direta (${escolhido.signatureCipher ? 'cipher' : 'desconhecido'})` };
  }
  return { escolhido, declarado: Number(escolhido.contentLength) || 0, itag: escolhido.itag };
}

/** Baixa e conta os bytes que CHEGARAM. */
async function medirEntrega(url, declarado) {
  const inicio = Date.now();
  try {
    const r = await fetch(url, {
      headers: { 'user-agent': UA_PADRAO, range: `bytes=0-${declarado > 0 ? declarado - 1 : 8_000_000}` },
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) return { erro: `HTTP ${r.status}` };
    const contentLength = Number(r.headers.get('content-length')) || 0;
    const contentRange = r.headers.get('content-range') ?? '';
    const buf = await r.arrayBuffer();
    const ms = Date.now() - inicio;
    return {
      recebidos: buf.byteLength,
      declaradoNoHeader: contentLength,
      contentRange,
      ms,
      kbps: Math.round((buf.byteLength * 8) / (ms / 1000) / 1000),
    };
  } catch (erro) {
    return { erro: erro?.name === 'TimeoutError' ? 'timeout 60 s' : (erro?.message ?? String(erro)) };
  }
}

console.log('='.repeat(88));
console.log('QUANTO CADA DEGRAU REALMENTE ENTREGA? (bytes baixados vs declarados)');
console.log('='.repeat(88));
console.log();
console.log(`  teto historico registrado no cofre: ${TETO_HISTORICO} bytes`);
console.log();

let visitorData = '';
try { visitorData = await pegarVisitorData() ?? ''; } catch { /* segue sem */ }

const placar = new Map();

for (const faixa of FAIXAS) {
  console.log('-'.repeat(88));
  console.log(`${faixa.nome}   (${faixa.segundos} s)`);
  console.log('-'.repeat(88));

  for (const client of CLIENTS) {
    let f;
    try { f = await obterFormato(faixa, client, visitorData); }
    catch (erro) { f = { erro: erro?.message ?? String(erro) }; }

    if (f.erro) {
      console.log(`  ${client.name.padEnd(12)} player: ${f.erro}`);
      continue;
    }

    const entrega = await medirEntrega(f.escolhido.url, f.declarado);
    if (entrega.erro) {
      console.log(`  ${client.name.padEnd(12)} itag ${f.itag}   declarado ${f.declarado} B   DOWNLOAD: ${entrega.erro}`);
      continue;
    }

    // O veredito: os bytes que chegaram batem com o que foi declarado?
    const completo = entrega.recebidos >= f.declarado;
    const parouNoTeto = entrega.recebidos === TETO_HISTORICO;
    const marca = completo ? '[ok] COMPLETO' : (parouNoTeto ? '[XX] TETO 1048576' : '[~~] PARCIAL');

    console.log(`  ${client.name.padEnd(12)} itag ${f.itag}  ${marca}`);
    console.log(`  ${''.padEnd(12)} declarado  ${String(f.declarado).padStart(9)} B`);
    console.log(`  ${''.padEnd(12)} recebido   ${String(entrega.recebidos).padStart(9)} B   (${entrega.ms} ms, ${entrega.kbps} kbps efetivo)`);
    if (entrega.contentRange) console.log(`  ${''.padEnd(12)} range      ${entrega.contentRange}`);

    if (!placar.has(client.name)) placar.set(client.name, []);
    placar.get(client.name).push({ completo, recebidos: entrega.recebidos, declarado: f.declarado });
    console.log();
  }
}

console.log('='.repeat(88));
console.log('VEREDITO — o que TOCA, por degrau');
console.log('='.repeat(88));
console.log();
for (const [nome, medidas] of placar) {
  const completos = medidas.filter(m => m.completo).length;
  const marca = completos === medidas.length ? '[ok]' : (completos === 0 ? '[XX]' : '[~~]');
  const frac = medidas.map(m => Math.round(m.recebidos / m.declarado * 100) + '%').join(', ');
  console.log(`  ${marca} ${nome.padEnd(12)} ${completos}/${medidas.length} completos   entrega: ${frac} do declarado`);
}
console.log();
console.log('  LEITURA: "declarado igual" nao prova "entrega igual". Este e o teste');
console.log('  que o ADR-003 exige, porque a regra e sobre o que TOCA.');
console.log();
