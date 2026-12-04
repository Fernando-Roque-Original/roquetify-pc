// Medicao: o WEB_REMIX entrega faixa completa? E o SABR que a pesquisa citou?
//
// ===========================================================================
// POR QUE ESTE CLIENTE, E POR QUE AGORA
// ===========================================================================
// Pesquisa externa (tabela INNERTUBE_CLIENTS do yt-dlp) apontou dois pontos:
//
//   1. o `ANDROID_VR` esta com TODOS os formatos 403'd desde ago/2026;
//   2. o **`WEB_REMIX`** e o cliente NATIVO do YouTube Music, tem
//      `not_required_for_premium = True`, e **o app NAO o usa no player**
//      (usa so na busca, em `SEARCH_CLIENT`).
//
// A cascata atual e VISIONOS -> IOS -> ANDROID -> ANDROID_VR. O WEB_REMIX nao
// esta nela.
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — e a distincao que importa
// ===========================================================================
// A licao de hoje, medida duas vezes: **declarar nao e entregar.**
//
//   IOS e ANDROID declaram 3.350.747 B  ->  HTTP 403 ao baixar
//   SoundCloud declara "full"           ->  HTTP 502 com JSON de erro
//
// Entao esta sonda mede DUAS coisas por cliente:
//   1. o que o /player DECLARA (status, itag, tamanho, url direta ou cipher);
//   2. o que o CDN ENTREGA ao baixar (bytes recebidos, content-type).
//
// So a segunda prova o ADR-003.
//
// Roda com: node sondas/medir-clientes-alternativos.mjs
import { CLIENTS, pegarVisitorData } from '../src/youtube-music.mjs';

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// O app ja testa estes quatro. Os tres abaixo NAO estao na cascata.
const ATUAIS = CLIENTS.map(c => ({ ...c, origem: 'cascata do app' }));

const ALTERNATIVOS = [
  {
    // =======================================================================
    // O CANDIDATO QUE A PESQUISA APONTOU — e que ninguem tinha testado
    // =======================================================================
    // O yt-dlp 2026.08.19 traz, verbatim:
    //
    //     _DEFAULT_CLIENTS       = ('tv_samsung', 'visionos', 'web')
    //     _DEFAULT_JSLESS_CLIENTS = ('visionos',)
    //
    // O `tv_samsung` e o **default numero 1** do yt-dlp, e NAO declara politica
    // de PO Token — o que, pelo `setdefault` do proprio yt-dlp, o deixa em
    // `required=False`.
    //
    // A pesquisa foi explicita sobre o limite dela: *"nao testei contra a API
    // real"*. **Entao testo.** Ser o default de outra ferramenta e evidencia,
    // nao prova — e hoje eu ja vi `WEB_REMIX` ser recomendado por pesquisa e
    // responder UNPLAYABLE na pratica.
    //
    // Duas marcas que o yt-dlp usa e que eu preciso replicar:
    //   - `clientName` = "TVHTML5", com `clientNameNum` 7
    //   - User-Agent de Cobalt/TV, NAO de navegador comum
    name: 'TVHTML5',
    clientVersion: '5.20260707',
    clientNameNum: 7,
    userAgent: 'Mozilla/5.0 (ChromiumStylePlatform) Cobalt/Version',
    // =======================================================================
    // A HIPOTESE QUE O TESTE ANTERIOR ABRIU
    // =======================================================================
    // MEDIDO: sem `visitorData`, o TVHTML5 devolveu **LOGIN_REQUIRED** —
    // exatamente o mesmo sintoma que o VISIONOS da quando falta a credencial.
    //
    // O yt-dlp NAO declara politica de PO Token para ele, e a pesquisa concluiu
    // `required=False`. Mas o nosso teste diz `LOGIN_REQUIRED`, entao a leitura
    // "nao exige nada" pode estar ERRADA — "nao declara" pode ser "nao
    // implementado", que e o que a propria pesquisa admitiu.
    //
    // **Testar sem a credencial nao prova que o cliente nao precisa dela.**
    // E o defeito nº 9 deste projeto: sonda que nao encontra o alvo nao e prova
    // de que o alvo nao existe.
    exigirVisitorData: true,
    context: { hl: 'en', gl: 'US' },
    origem: 'NOVO — tv_samsung COM visitorData (a hipotese do LOGIN_REQUIRED)',
  },
  {
    name: 'WEB_REMIX',
    clientVersion: '1.20250101.01.00',
    clientNameNum: 67,
    userAgent: UA,
    exigirVisitorData: true,
    context: { hl: 'en', gl: 'US' },
    origem: 'NOVO — cliente nativo do YouTube Music (ja medido: UNPLAYABLE)',
  },
  {
    name: 'WEB_EMBEDDED_PLAYER',
    clientVersion: '2.20250101.00.00',
    clientNameNum: 56,
    userAgent: UA,
    exigirVisitorData: false,
    context: { hl: 'en', gl: 'US', thirdParty: { embedUrl: 'https://www.youtube.com/' } },
    origem: 'NOVO — o yt-dlp nao declara politica de PO Token para ele',
  },
];

const FAIXAS = [
  { videoId: 'J7p4bzqLvCw', nome: 'Blinding Lights', segundos: 200 },
  { videoId: 'o50J2xg8-sU', nome: 'Negro Drama', segundos: 428 },
];

/** Pede o /player e devolve o melhor formato de audio. */
async function player(faixa, client, visitorData) {
  const contexto = client.exigirVisitorData
    ? { ...(client.contextoEstatico ?? {}), ...(client.context ?? {}), visitorData }
    : { ...(client.context ?? {}) };
  if (client.exigirVisitorData && !contexto.visitorData) return { erro: 'sem visitorData' };

  const cabecalhos = {
    'content-type': 'application/json',
    'user-agent': client.userAgent || UA,
    'x-goog-api-format-version': '2',
    'accept-language': 'en-US,en;q=0.9',
  };
  // A REGRA medida: o cabecalho so vai quando o cliente DECLARA o numero.
  // Manda-lo vazio produz HTTP 400 — foi o erro que quase condenou 3 degraus.
  if (client.clientNameNum) {
    cabecalhos['x-youtube-client-name'] = String(client.clientNameNum);
    cabecalhos['x-youtube-client-version'] = client.clientVersion;
    cabecalhos.origin = 'https://music.youtube.com';
  }
  if (contexto.visitorData) cabecalhos['x-goog-visitor-id'] = contexto.visitorData;

  let r;
  try {
    r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`, {
      method: 'POST',
      headers: cabecalhos,
      body: JSON.stringify({
        context: { client: { clientName: client.name, clientVersion: client.clientVersion, ...contexto } },
        videoId: faixa.videoId,
        contentCheckOk: true,
        racyCheckOk: true,
      }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (erro) {
    return { erro: erro?.name === 'TimeoutError' ? 'timeout 20 s' : (erro?.message ?? String(erro)) };
  }
  if (!r.ok) return { erro: `HTTP ${r.status}` };

  const json = await r.json();
  const status = json?.playabilityStatus?.status ?? '?';
  const motivo = json?.playabilityStatus?.reason ?? '';
  const sd = json?.streamingData;
  const formatos = sd?.adaptiveFormats ?? [];

  if (status !== 'OK') return { status, motivo };

  // SABR: quando o cliente so devolve isso, nao ha URL direta — e o proprio
  // yt-dlp anota "Using a clientVersion>1.65 may return SABR streams only".
  if (!formatos.length && sd?.serverAbrStreamingUrl) {
    return { status, sabr: true, formatos: 0, motivo: 'so SABR (serverAbrStreamingUrl)' };
  }

  const deAudio = formatos
    .filter(f => String(f.mimeType ?? '').startsWith('audio/'))
    .map(f => ({ ...f, bps: Number(f.bitrate) || 0 }))
    .sort((a, b) => b.bps - a.bps);
  if (!deAudio.length) return { status, motivo: motivo || 'sem formato de audio', formatos: formatos.length };

  const melhor = deAudio[0];
  return {
    status,
    itag: melhor.itag,
    mime: String(melhor.mimeType ?? '').split(';')[0],
    declarado: Number(melhor.contentLength) || 0,
    kbps: faixa.segundos && melhor.contentLength
      ? Math.round((Number(melhor.contentLength) / faixa.segundos) * 8 / 1000) : 0,
    url: typeof melhor.url === 'string' ? melhor.url : '',
    cipher: !!(melhor.signatureCipher || melhor.cipher),
    formatos: deAudio.length,
  };
}

/** Baixa e conta os bytes QUE CHEGARAM. */
async function entregar(url, declarado) {
  if (!url) return { erro: 'sem url direta (cipher)' };
  try {
    const r = await fetch(url, {
      headers: { 'user-agent': UA, range: `bytes=0-${declarado > 0 ? declarado - 1 : 9_000_000}` },
      signal: AbortSignal.timeout(60000),
    });
    if (!r.ok) return { erro: `HTTP ${r.status}` };
    const tipo = (r.headers.get('content-type') ?? '').split(';')[0];
    const buf = await r.arrayBuffer();
    return { recebidos: buf.byteLength, tipo, ehAudio: /^audio\//i.test(tipo) };
  } catch (erro) {
    return { erro: erro?.name === 'TimeoutError' ? 'timeout 60 s' : (erro?.message ?? String(erro)) };
  }
}

console.log('='.repeat(90));
console.log('CLIENTES ALTERNATIVOS — declarar vs ENTREGAR');
console.log('='.repeat(90));
console.log();

let visitorData = '';
try { visitorData = await pegarVisitorData() ?? ''; } catch { /* segue */ }
console.log(`  visitorData: ${visitorData ? 'obtido' : 'AUSENTE'}`);
console.log();

const linhas = [];

for (const grupo of [{ titulo: 'CASCATA ATUAL DO APP', lista: ATUAIS }, { titulo: 'NAO USADOS PELO APP', lista: ALTERNATIVOS }]) {
  console.log('-'.repeat(90));
  console.log(grupo.titulo);
  console.log('-'.repeat(90));

  for (const client of grupo.lista) {
    for (const faixa of FAIXAS) {
      const p = await player(faixa, client, visitorData);
      const rotulo = `${client.name} @ ${faixa.nome}`;

      if (p.erro) { console.log(`  ${rotulo.padEnd(46)} /player: ${p.erro}`); continue; }
      if (p.status !== 'OK') { console.log(`  ${rotulo.padEnd(46)} /player: ${p.status}${p.motivo ? ' — ' + p.motivo.slice(0, 30) : ''}`); continue; }
      if (p.sabr) { console.log(`  ${rotulo.padEnd(46)} /player: SABR (sem URL direta)`); continue; }

      const e = await entregar(p.url, p.declarado);
      const marca = e.erro ? '[XX]'
        : (e.recebidos >= p.declarado && e.ehAudio) ? '[ok] COMPLETO'
          : e.ehAudio ? '[~~] parcial'
            : '[XX] nao-audio';

      console.log(`  ${rotulo.padEnd(46)} itag ${String(p.itag).padEnd(4)} ${marca}`);
      if (e.erro) {
        console.log(`  ${''.padEnd(46)} declarado ${p.declarado} B  ->  ${e.erro}`);
      } else {
        console.log(`  ${''.padEnd(46)} declarado ${p.declarado} B  ->  recebido ${e.recebidos} B  ${e.tipo}  ${p.kbps} kbps`);
      }
      linhas.push({ client: client.name, faixa: faixa.nome, ok: !e.erro && e.recebidos >= p.declarado && e.ehAudio, origem: client.origem });
    }
  }
  console.log();
}

console.log('='.repeat(90));
console.log('VEREDITO POR CLIENTE');
console.log('='.repeat(90));
console.log();

const porCliente = new Map();
for (const l of linhas) {
  if (!porCliente.has(l.client)) porCliente.set(l.client, { ok: 0, total: 0, origem: l.origem });
  const c = porCliente.get(l.client);
  c.total += 1;
  if (l.ok) c.ok += 1;
}
for (const [nome, c] of porCliente) {
  const marca = c.ok === c.total ? '[ok]' : c.ok === 0 ? '[XX]' : '[~~]';
  console.log(`  ${marca} ${nome.padEnd(34)} ${c.ok}/${c.total} entregaram COMPLETO   (${c.origem})`);
}
console.log();
console.log('  LEITURA: so o degrau com 100% entrega o arquivo inteiro.');
console.log('  Um cliente que declara e devolve 403 e PIOR que ausente — ele');
console.log('  ocupa uma tentativa e mente sobre o tamanho.');
console.log();
