// Medicao: qual degrau da cascata InnerTube ainda entrega faixa COMPLETA?
//
// ===========================================================================
// A PERGUNTA, E POR QUE ELA VEM DE FORA
// ===========================================================================
// O `src/youtube-music.mjs` usa a cascata VISIONOS -> IOS -> ANDROID ->
// ANDROID_VR, nesta ordem, e a ordem veio de MEDICAO (o comentario no arquivo
// diz isso: "Nao reordenar sem medir de novo").
//
// Uma pesquisa externa (tabela INNERTUBE_CLIENTS do yt-dlp) trouxe um alerta
// sobre o ULTIMO degrau. Citacao literal:
//
//   "Since 2026.08.17, ALL formats (including live HLS and itag 18) are 403'd
//    with version 1.65.10"
//
// O nosso ANDROID_VR esta em 1.60.19, nao 1.65.10. Entao o alerta PODE nao se
// aplicar — ou pode se aplicar de outro jeito. Nao se assume nem um nem outro.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE, E O QUE ELA NAO MEDE
// ===========================================================================
// Mede, POR DEGRAU: status do player, quantos formatos vieram, se o formato
// escolhido tem URL direta ou `cipher`, e o TAMANHO DECLARADO.
//
// NAO baixa o audio. O tamanho vem do `contentLength` que o proprio YouTube
// declara — e a relacao tamanho/duracao e o que prova se e faixa completa.
//
// A REGRA DO ADR-003 e sobre o que TOCA, entao o veredito final e por
// bytes/segundo: um formato que declara menos que ~100 kbps para uma faixa de
// estudio e suspeito; uma URL que existe mas nao baixa nao conta.
//
// Roda com: node sondas/medir-degraus-da-cascata.mjs
import { CLIENTS, pegarVisitorData } from '../src/youtube-music.mjs';

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';

// Uma faixa por tipo: hit pop, faixa longa, e uma brasileira.
// A variedade importa porque a restricao por degrau PODE ser por catalogo.
const FAIXAS = [
  { videoId: 'J7p4bzqLvCw', nome: 'Blinding Lights / The Weeknd', segundos: 200 },
  { videoId: 'LqmRIG1plVU', nome: 'Tempo Perdido / Legiao Urbana', segundos: 205 },
  { videoId: 'o50J2xg8-sU', nome: 'Negro Drama / Racionais MCs', segundos: 428 },
];

const UA_PADRAO = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * Monta a requisicao EXATAMENTE como `tentarClientes` faz em
 * `src/youtube-music.mjs`.
 *
 * =====================================================================
 * POR QUE ESTA FUNCAO FOI REESCRITA — o 400 era MEU
 * =====================================================================
 * A primeira versao desta sonda montava o contexto do zero e mandava:
 *
 *     'x-youtube-client-name': String(client.clientNameNum || '')
 *
 * Para IOS, ANDROID e ANDROID_VR — que NAO declaram `clientNameNum` — isso
 * envia o cabecalho **presente e VAZIO**. Resultado medido: HTTP 400 em
 * ~80 ms nos tres, enquanto o VISIONOS (o unico COM `clientNameNum`) dava
 * 200 em 126-228 ms.
 *
 * Aquele 400 NAO era o YouTube recusando os clientes. Era o servico
 * rejeitando um pedido malformado — e o proprio codigo do app documenta a
 * regra que eu violei:
 *
 *     "O numero do cliente no cabecalho tem de bater com o nome no corpo,
 *      senao o servidor recusa. So os clientes novos o declaram."
 *
 * Se eu tivesse aceitado o 400 como resposta, teria concluido "3 degraus
 * mortos" e removido tres redes de seguranca do app por causa de um bug meu.
 * Cabecalho presente-e-vazio e uma coisa; cabecalho ausente e outra.
 *
 * A correcao nao e "tentar de novo": e usar a montagem DO APP, incluindo
 * `contextoEstatico` (VISIONOS) e `context` (os demais), que eu ignorava.
 */
async function pedirPlayer(faixa, client, visitorData) {
  // Mesma escolha do app: cliente que exige visitorData usa `contextoEstatico`,
  // os outros usam `context`.
  const contexto = client.exigirVisitorData
    ? { ...(client.contextoEstatico ?? {}), visitorData }
    : { ...(client.context ?? {}) };

  // Cliente que exige visitorData e nao tem nenhum nao tem como funcionar —
  // o app tambem pula, em vez de gastar um pedido para receber LOGIN_REQUIRED.
  if (client.exigirVisitorData && !contexto.visitorData) {
    return { erro: 'sem visitorData (pulado, como o app faz)', ms: 0 };
  }

  const cabecalhos = {
    'content-type': 'application/json',
    'user-agent': client.userAgent || UA_PADRAO,
    'x-goog-api-format-version': '2',
    'accept-language': 'en-US,en;q=0.9',
  };
  // A REGRA: o cabecalho so vai quando o cliente DECLARA o numero.
  if (client.clientNameNum) {
    cabecalhos['x-youtube-client-name'] = String(client.clientNameNum);
    cabecalhos['x-youtube-client-version'] = client.clientVersion;
    cabecalhos.origin = 'https://music.youtube.com';
  }
  if (contexto.visitorData) cabecalhos['x-goog-visitor-id'] = contexto.visitorData;

  const corpo = {
    context: {
      client: {
        clientName: client.name,
        clientVersion: client.clientVersion,
        hl: 'en',
        gl: 'US',
        ...contexto,
      },
    },
    videoId: faixa.videoId,
    contentCheckOk: true,
    racyCheckOk: true,
  };

  const url = `https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`;
  const inicio = Date.now();
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(20000),
    });
    const ms = Date.now() - inicio;
    if (!r.ok) {
      // O corpo do 400 diz QUAL campo o servico recusou. Sem isso, um 400 e
      // indistinguivel de "cliente morto" — foi o que me enganou.
      let detalhe = '';
      try {
        const texto = await r.text();
        detalhe = texto.replace(/\s+/g, ' ').slice(0, 160);
      } catch { /* o corpo pode nao vir */ }
      return { erro: `HTTP ${r.status}${detalhe ? ' — ' + detalhe : ''}`, ms };
    }
    const json = await r.json();
    return { json, ms };
  } catch (erro) {
    return { erro: erro?.name === 'TimeoutError' ? 'timeout 20 s' : (erro?.message ?? String(erro)), ms: Date.now() - inicio };
  }
}

/** Extrai o melhor formato de audio e classifica. */
function analisarFormatos(json, segundosEsperados) {
  const status = json?.playabilityStatus?.status ?? '(sem status)';
  const motivo = json?.playabilityStatus?.reason ?? '';
  const detalhe = json?.playabilityStatus?.errorScreen?.playerErrorMessageRenderer?.reason?.simpleText ?? '';
  const formatos = json?.streamingData?.adaptiveFormats ?? [];
  const deAudio = formatos.filter(f => String(f.mimeType ?? '').startsWith('audio/'));

  if (!deAudio.length) return { status, motivo: motivo || detalhe, formatos: formatos.length, audio: 0 };

  // O melhor por bitrate declarado.
  const comBitrate = deAudio
    .map(f => ({ ...f, bps: Number(f.bitrate) || 0 }))
    .sort((a, b) => b.bps - a.bps);
  const melhor = comBitrate[0];

  const tamanho = Number(melhor.contentLength) || 0;
  const temUrl = typeof melhor.url === 'string' && melhor.url.length > 0;
  const temCipher = typeof melhor.signatureCipher === 'string' || typeof melhor.cipher === 'string';
  const kbps = segundosEsperados > 0 && tamanho > 0
    ? Math.round((tamanho / segundosEsperados) * 8 / 1000)
    : 0;

  return {
    status,
    motivo: motivo || detalhe,
    formatos: formatos.length,
    audio: deAudio.length,
    itag: melhor.itag,
    mime: String(melhor.mimeType ?? '').split(';')[0],
    kbps,
    tamanho,
    segundosDeclarados: tamanho > 0 && melhor.bps ? Math.round(tamanho / (melhor.bps / 8)) : 0,
    via: temUrl ? 'url direta' : (temCipher ? 'cipher' : 'sem url'),
  };
}

console.log('='.repeat(86));
console.log('QUAL DEGRAU DA CASCATA AINDA ENTREGA FAIXA COMPLETA?');
console.log('='.repeat(86));
console.log();
console.log(`  clientes na cascata: ${CLIENTS.map(c => `${c.name}@${c.clientVersion}`).join('  ->  ')}`);
console.log();

// O visitorData vem da propria pagina do YouTube Music — e o que o app ja faz.
let visitorData = '';
try {
  visitorData = await pegarVisitorData() ?? '';
} catch (erro) {
  console.log(`  [aviso] visitorData indisponivel: ${erro?.message ?? erro}`);
}
console.log(`  visitorData: ${visitorData ? visitorData.slice(0, 24) + '... (obtido)' : 'AUSENTE'}`);
console.log();

const resumo = [];

for (const faixa of FAIXAS) {
  console.log('-'.repeat(86));
  console.log(`${faixa.nome}   (${faixa.segundos} s)`);
  console.log('-'.repeat(86));

  for (const client of CLIENTS) {
    const { json, erro, ms } = await pedirPlayer(faixa, client, visitorData);
    if (erro) {
      console.log(`  ${client.name.padEnd(12)} ${String(ms + ' ms').padStart(8)}   FALHA: ${erro}`);
      resumo.push({ faixa: faixa.nome, client: client.name, ok: false, erro });
      continue;
    }
    const a = analisarFormatos(json, faixa.segundos);
    const marca = a.status === 'OK' ? '[ok]' : '[XX]';
    console.log(`  ${client.name.padEnd(12)} ${String(ms + ' ms').padStart(8)}   ${marca} ${a.status}${a.motivo ? ' — ' + a.motivo.slice(0, 46) : ''}`);
    if (a.itag) {
      console.log(`  ${''.padEnd(12)} ${''.padStart(8)}        itag ${a.itag} ${a.mime} ${a.kbps} kbps  ${a.tamanho} B  via ${a.via}`);
    }
    resumo.push({ faixa: faixa.nome, client: client.name, status: a.status, itag: a.itag, kbps: a.kbps, via: a.via, ok: a.status === 'OK' && a.itag });
  }
  console.log();
}

console.log('='.repeat(86));
console.log('RESUMO POR DEGRAU');
console.log('='.repeat(86));
console.log();

const porCliente = new Map();
for (const r of resumo) {
  if (!porCliente.has(r.client)) porCliente.set(r.client, { ok: 0, total: 0, kbps: [], falhas: [] });
  const c = porCliente.get(r.client);
  c.total += 1;
  if (r.ok) { c.ok += 1; if (r.kbps) c.kbps.push(r.kbps); }
  else c.falhas.push(`${r.faixa}: ${r.status ?? r.erro}`);
}

for (const [nome, c] of porCliente) {
  const media = c.kbps.length ? Math.round(c.kbps.reduce((a, b) => a + b, 0) / c.kbps.length) : 0;
  const barra = c.ok === c.total ? '[ok]' : (c.ok === 0 ? '[XX]' : '[~~]');
  console.log(`  ${barra} ${nome.padEnd(12)} ${c.ok}/${c.total} com formato   ${media ? media + ' kbps medio' : ''}`);
  for (const f of c.falhas) console.log(`        ${f.slice(0, 76)}`);
}

console.log();
console.log('  LEITURA: um degrau com 0/3 esta morto e deve sair da cascata.');
console.log('  Um degrau com taxas mistas e instavel — o custo de tentar e uma ida a rede.');
console.log();
