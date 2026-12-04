// Medicao: o SEEK funciona — o CDN entrega o byte pedido na posicao pedida?
//
// ===========================================================================
// A LACUNA, e ela e a ultima do `P0 evidencia`
// ===========================================================================
// `ROQUEFITY/03 - Gestao/Backlog.md:73`:
//
//   "- [ ] P0 evidencia: corpus real autorizado, top-1/recusas/falso aceite e
//    recorrencia/reproducao/**seek**/EOF ate o fim."
//
// **O EOF do ARQUIVO ja foi fechado** ([[A faixa TERMINA]]): bytes exatos e a
// duracao lida dentro do container. **O que falta e o SEEK na reproducao.**
//
// ===========================================================================
// POR QUE "seekable: true" NAO E PROVA
// ===========================================================================
// A tabela de provedores declara `seekable: true` para o youtube-music. **Isso
// e uma DECLARACAO do app, nao uma medicao do CDN.** A licao de hoje, medida
// varias vezes: *"declarar nao e entregar"*.
//
// Um `seekable: true` que nao se confirma tem um sintoma exato: o usuario
// arrasta a barra, e **a faixa volta ao inicio** (ou trava) — sem erro.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — e por que o Range e a prova
// ===========================================================================
// O `<audio>` faz seek pedindo um `Range: bytes=N-` ao servidor. Se o CDN
// **ignorar** o Range e devolver o arquivo desde o byte 0, o seek nao funciona
// — e o app so descobre tentando.
//
// Entao a sonda mede tres coisas:
//
//   A) o servidor ACEITA `Range`?  (HTTP 206, e nao 200)
//   B) devolve o TRECHO pedido?    (o primeiro byte e o do offset pedido)
//   C) o trecho e do MEIO da faixa? (nao do inicio, o que seria um Range ignorado)
//
// **A terceira e a que separa "aceita Range" de "honra Range".**
//
// Roda com: node sondas/medir-seek-da-faixa.mjs
import { pegarVisitorData } from '../src/youtube-music.mjs';

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Uma faixa LONGa de proposito: o seek no meio de 8 MB e onde um Range
// ignorado seria mais visivel (o app teria de baixar 4 MB para "buscar" 3 min).
const FAIXA = { videoId: 'iXQUu5Dti4g', nome: 'Stairway to Heaven' };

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
    .sort((a, b) => b.bps - a.bps)[0] ?? null;
}

/** Pede um trecho e devolve o que REALMENTE veio. */
async function pedirTrecho(url, inicio, fim) {
  const r = await fetch(url, {
    headers: { 'user-agent': UA, range: `bytes=${inicio}-${fim}` },
    signal: AbortSignal.timeout(45000),
  });
  const tipo = (r.headers.get('content-type') ?? '').split(';')[0];
  const contentRange = r.headers.get('content-range') ?? '(ausente)';
  const buf = Buffer.from(await r.arrayBuffer());
  return { status: r.status, tipo, contentRange, buf };
}

console.log('='.repeat(92));
console.log('O SEEK FUNCIONA? — o CDN entrega o byte pedido na posicao pedida?');
console.log('='.repeat(92));
console.log();

const visitorData = await pegarVisitorData();
console.log(`  visitorData: ${visitorData ? 'obtido' : 'AUSENTE'}`);
console.log();

const fmt = await resolver(FAIXA.videoId, visitorData);
if (!fmt) { console.log('  [XX] sem formato de audio'); process.exit(1); }

const total = Number(fmt.contentLength) || 0;
console.log(`  ${FAIXA.nome}   itag ${fmt.itag}   declarado: ${total} B`);
console.log();

// ---------------------------------------------------------------------------
// A) O Range e ACEITO?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('A) O SERVIDOR ACEITA Range?  (206 = sim, 200 = ignorou)');
console.log('-'.repeat(92));

const MEIO = Math.floor(total / 2);
const a = await pedirTrecho(fmt.url, MEIO, MEIO + 4095);
console.log(`  pedido   : bytes=${MEIO}-${MEIO + 4095}  (o MEIO da faixa)`);
console.log(`  HTTP     : ${a.status}`);
console.log(`  Content-Range: ${a.contentRange}`);
console.log(`  recebido : ${a.buf.length} B`);
const aceitaRange = a.status === 206;
console.log(`  ${aceitaRange ? '[ok]' : '[XX]'} ${aceitaRange ? 'HTTP 206 — o Range foi aceito' : `HTTP ${a.status} — o Range foi IGNORADO`}`);
console.log();

// ---------------------------------------------------------------------------
// B) o Range vem do INICIO ou do MEIO?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('B) O trecho e do MEIO, ou o servidor mandou desde o byte 0?');
console.log('-'.repeat(92));

console.log(`  Content-Range diz: ${a.contentRange}`);
// A prova: o `Content-Range` tem de comecar no offset pedido.
const comecaNoPedido = a.contentRange.includes(`bytes ${MEIO}-`);
console.log(`  ${comecaNoPedido ? '[ok]' : '[XX]'} ${comecaNoPedido
  ? 'o servidor comecou exatamente no byte pedido'
  : 'o servidor NAO comecou no byte pedido'}`);

// E o tamanho: um Range de 4 KB nao pode devolver o arquivo inteiro de 8 MB.
const tamanhoHonrado = a.buf.length <= 4096 + 16;
console.log(`  ${tamanhoHonrado ? '[ok]' : '[XX]'} ${tamanhoHonrado
  ? `devolveu ${a.buf.length} B — o tamanho pedido`
  : `devolveu ${a.buf.length} B — o ARQUIVO INTEIRO, ignorando o Range`}`);
console.log();

// ---------------------------------------------------------------------------
// C) dois trechos DIFERENTES dao conteudo DIFERENTE?
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('C) Dois offsets diferentes devolvem conteudo DIFERENTE?');
console.log('-'.repeat(92));
console.log('   (se devolvessem igual, o Range seria decorativo e o seek nao funcionaria)');
console.log();

const perto = await pedirTrecho(fmt.url, 0, 4095);
const inicio = await pedirTrecho(fmt.url, MEIO, MEIO + 4095);
const fim = await pedirTrecho(fmt.url, total - 4096, total - 1);

const iguais = perto.buf.equals(inicio.buf);
console.log(`  inicio (byte 0)          : ${perto.buf.length} B   HTTP ${perto.status}`);
console.log(`  meio   (byte ${MEIO}) : ${inicio.buf.length} B   HTTP ${inicio.status}`);
console.log(`  fim    (byte ${total - 4096}) : ${fim.buf.length} B   HTTP ${fim.status}`);
console.log();
const conteudoDiferente = !iguais;
console.log(`  ${conteudoDiferente ? '[ok]' : '[XX]'} ${conteudoDiferente
  ? 'os trechos sao DIFERENTES — o Range e real, nao decorativo'
  : 'os trechos sao IGUAIS — o Range nao esta sendo honrado'}`);

// O primeiro byte do trecho do meio tem de ser diferente do primeiro byte do
// inicio. Se forem iguais, o servidor mandou o inicio de novo.
const primeiroByteDiferente = perto.buf[0] !== inicio.buf[0];
console.log(`  ${primeiroByteDiferente ? '[ok]' : '[~~]'} primeiro byte: inicio=${perto.buf[0]} meio=${inicio.buf[0]}`);
console.log();

// ---------------------------------------------------------------------------
// D) o ULTIMO byte existe? (o seek ate o fim depende disso)
// ---------------------------------------------------------------------------
console.log('-'.repeat(92));
console.log('D) O ULTIMO byte da faixa existe?');
console.log('-'.repeat(92));
const ultimoOk = fim.buf.length === 4096 && fim.status === 206;
console.log(`  pedido   : bytes=${total - 4096}-${total - 1}  (o FIM)`);
console.log(`  recebido : ${fim.buf.length} B   HTTP ${fim.status}`);
console.log(`  ${ultimoOk ? '[ok]' : '[XX]'} ${ultimoOk
  ? 'o fim da faixa e alcancavel por Range — o seek ate o fim funciona'
  : 'o fim da faixa NAO foi entregue'}`);
console.log();

// ---------------------------------------------------------------------------
console.log('='.repeat(92));
console.log('VEREDITO');
console.log('='.repeat(92));
console.log();
const falhas = [!aceitaRange, !comecaNoPedido, !tamanhoHonrado, !conteudoDiferente, !ultimoOk].filter(Boolean).length;
console.log(`  ${aceitaRange ? '[ok]' : '[XX]'} A) o servidor aceita Range (HTTP 206)`);
console.log(`  ${comecaNoPedido ? '[ok]' : '[XX]'} B) comeca no byte pedido`);
console.log(`  ${tamanhoHonrado ? '[ok]' : '[XX]'} B) devolve o tamanho pedido, nao o arquivo inteiro`);
console.log(`  ${conteudoDiferente ? '[ok]' : '[XX]'} C) trechos diferentes dao conteudo diferente`);
console.log(`  ${ultimoOk ? '[ok]' : '[XX]'} D) o ultimo byte e alcancavel`);
console.log();
console.log(falhas === 0
  ? '  ==> O SEEK FUNCIONA. O `seekable: true` da tabela esta CONFIRMADO por medicao,'
  : `  ==> ${falhas} de 5 REPROVAM. O seek NAO esta provado.`);
if (falhas === 0) {
  console.log('      e nao apenas declarado. A barra de progresso pode levar a');
  console.log('      qualquer ponto da faixa sem baixar o que veio antes.');
}
console.log();
process.exit(falhas === 0 ? 0 : 1);
