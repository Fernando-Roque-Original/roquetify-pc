// Medicao: a faixa TERMINA? — o EOF, que o ADR-003 ainda nao tem provado.
//
// ===========================================================================
// A LACUNA, e ela e precisa
// ===========================================================================
// `ROQUEFITY/03 - Gestao/Backlog.md:73`:
//
//   "- [ ] P0 evidencia: corpus real autorizado, top-1/recusas/falso aceite e
//    recorrencia/reproducao/seek/EOF ate o fim."
//
// O que JA foi medido, hoje:
//   - 14 de 14 musicas resolvem com `playbackScope: full`;
//   - o `contentLength` declarado BATE com os bytes que chegam (VISIONOS:
//     3.350.747 / 3.350.747).
//
// **Isso prova que a faixa COMECA completa. Nao prova que ela TERMINA.**
//
// A diferenca nao e teorica. Um arquivo pode:
//   - ter o tamanho certo e estar TRUNCADO no meio (o CDN fecha a conexao);
//   - ter o tamanho certo e o container nao declarar duracao;
//   - ter o tamanho certo e a duracao declarada ser MENOR que a do catalogo.
//
// A terceira e a que o ADR-003 persegue: **uma previa de 30 s pode ser servida
// como "full" se o app confiar so no escopo declarado.**
//
// ===========================================================================
// O QUE ESTA SONDA MEDE — tres provas independentes
// ===========================================================================
//   A) BYTES: baixa a faixa INTEIRA e compara com o `contentLength`.
//   B) CONTAINER: le a duracao DENTRO do arquivo (EBML/WebM ou MP4), sem
//      decodificar audio. E o arquivo que declara, nao o provedor.
//   C) CATALOGO: compara a duracao do arquivo com a duracao que o catalogo
//      conhece. Diferenca grande = previa servida como completa.
//
// Roda com: node sondas/medir-eof-da-faixa.mjs
import { pegarVisitorData } from '../src/youtube-music.mjs';

const INNERTUBE_KEY = 'AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Musicas de duracoes bem diferentes: uma curta, uma longa, uma enorme.
// Se houver truncamento, a mais longa denuncia primeiro.
const FAIXAS = [
  { videoId: 'J7p4bzqLvCw', nome: 'Blinding Lights', catalogo: 200 },
  { videoId: 'o50J2xg8-sU', nome: 'Negro Drama', catalogo: 428 },
  { videoId: 'iXQUu5Dti4g', nome: 'Stairway to Heaven', catalogo: 482 },
];

/**
 * Le a duracao DENTRO do container WebM/Matroska (EBML).
 *
 * POR QUE ASSIM: o `contentLength` e a palavra do PROVEDOR. A duracao dentro do
 * arquivo e a palavra do ARQUIVO. Quando as duas concordam com o catalogo, a
 * prova e tripla — e uma previa de 30 s nao consegue passar nas tres.
 *
 * O elemento `Duration` do EBML tem ID `0x4489`, e o valor e um float de 4 ou
 * 8 bytes. Procuro o ID e leio o que vem depois — sem depender de parser.
 */
function duracaoWebM(buffer) {
  // O ID 0x44 0x89 seguido do tamanho (0x84 = 4 bytes, 0x88 = 8 bytes).
  for (let i = 0; i < Math.min(buffer.length - 12, 4096); i += 1) {
    if (buffer[i] !== 0x44) continue;
    // O Info do EBML fica no comeco; nao procuro a faixa inteira.
    if (buffer[i + 1] === 0x89) {
      const tamanho = buffer[i + 2];
      if (tamanho === 0x84) return buffer.readFloatBE(i + 3) / 1000;
      if (tamanho === 0x88) return buffer.readDoubleBE(i + 3) / 1000;
    }
  }
  return null;
}

/**
 * Baixa a faixa INTEIRA em blocos, com `Range`.
 *
 * ===========================================================================
 * POR QUE EM BLOCOS — medido, nao suposto
 * ===========================================================================
 * A primeira versao baixava tudo num unico `fetch`. MEDIDO:
 *
 *     Blinding Lights   3,3 MB  -> OK
 *     Negro Drama       7,7 MB  -> timeout 120 s
 *     Stairway          8,5 MB  -> timeout 120 s
 *
 * **As duas que falharam eram as maiores**, e a correlacao e o diagnostico:
 * um fetch unico de 8 MB estoura o limite. **O defeito era do instrumento** —
 * e eu quase registrei "as faixas longas nao terminam", que seria falso.
 *
 * Blocos de 1 MB com `Range` mantem cada requisicao curta e provam, byte a
 * byte, que o servidor ENTREGA o range pedido. Um CDN que trunque no meio
 * devolve menos bytes que o range — e isso passa a ser detectavel.
 */
async function baixarInteiro(url, tamanhoDeclarado) {
  if (!tamanhoDeclarado) return { erro: 'sem tamanho declarado' };
  const BLOCO = 1024 * 1024;
  const partes = [];
  let recebido = 0;

  while (recebido < tamanhoDeclarado) {
    const fim = Math.min(recebido + BLOCO, tamanhoDeclarado) - 1;
    let r;
    try {
      r = await fetch(url, {
        headers: { 'user-agent': UA, range: `bytes=${recebido}-${fim}` },
        signal: AbortSignal.timeout(45000),
      });
    } catch (erro) {
      return { erro: `bloco ${recebido}-${fim}: ${erro?.name === 'TimeoutError' ? 'timeout 45 s' : (erro?.message ?? erro)}`, recebido };
    }
    if (!r.ok && r.status !== 206 && r.status !== 200) return { erro: `bloco ${recebido}-${fim}: HTTP ${r.status}`, recebido };

    const buf = Buffer.from(await r.arrayBuffer());
    if (!buf.length) return { erro: `bloco ${recebido}-${fim}: vazio (CDN truncou)`, recebido };
    partes.push(buf);
    recebido += buf.length;

    // Um bloco que devolve MENOS que o pedido, e nao e o ultimo, e truncamento.
    const esperado = fim - (recebido - buf.length) + 1;
    if (buf.length < esperado && recebido < tamanhoDeclarado) {
      return { erro: `bloco curto: pedi ${esperado} B, vieram ${buf.length} B`, recebido, truncado: true };
    }
  }
  return { buffer: Buffer.concat(partes), recebido };
}
function duracaoMp4(buffer) {
  const i = buffer.indexOf('mvhd');
  if (i < 0 || i + 32 > buffer.length) return null;
  const versao = buffer[i + 4];
  const escala = versao === 1 ? buffer.readUInt32BE(i + 24) : buffer.readUInt32BE(i + 16);
  const dur = versao === 1 ? Number(buffer.readBigUInt64BE(i + 28)) : buffer.readUInt32BE(i + 20);
  return escala ? Math.round(dur / escala) : null;
}

async function resolver(videoId, visitorData) {
  const r = await fetch(`https://www.youtube.com/youtubei/v1/player?key=${INNERTUBE_KEY}&prettyPrint=false`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'user-agent': UA,
      'x-youtube-client-name': '28',
      'x-youtube-client-version': '1.02',
      'x-goog-visitor-id': visitorData,
      origin: 'https://music.youtube.com',
    },
    body: JSON.stringify({
      context: { client: { clientName: 'VISIONOS', clientVersion: '1.02', hl: 'en', gl: 'US', visitorData } },
      videoId, contentCheckOk: true, racyCheckOk: true,
    }),
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json();
  const audio = (j?.streamingData?.adaptiveFormats ?? [])
    .filter(f => String(f.mimeType ?? '').startsWith('audio/'))
    .sort((a, b) => (Number(b.bitrate) || 0) - (Number(a.bitrate) || 0));
  return audio[0] ?? null;
}

console.log('='.repeat(94));
console.log('A FAIXA TERMINA? — bytes, container e catalogo, medidos');
console.log('='.repeat(94));
console.log();

const visitorData = await pegarVisitorData();
console.log(`  visitorData: ${visitorData ? 'obtido' : 'AUSENTE'}`);
console.log();

const linhas = [];

for (const faixa of FAIXAS) {
  console.log('-'.repeat(94));
  console.log(`${faixa.nome}   (catalogo: ${faixa.catalogo} s)`);
  console.log('-'.repeat(94));

  let fmt;
  try { fmt = await resolver(faixa.videoId, visitorData); }
  catch (erro) { console.log(`  FALHA ao resolver: ${erro?.message ?? erro}`); console.log(); continue; }
  if (!fmt) { console.log('  sem formato de audio'); console.log(); continue; }

  const declarado = Number(fmt.contentLength) || 0;
  console.log(`  itag ${fmt.itag}  ${String(fmt.mimeType).split(';')[0]}  declarado: ${declarado} B`);

  // A) BAIXA A FAIXA INTEIRA — em blocos, para as longas nao estourarem.
  const dl = await baixarInteiro(fmt.url, declarado);
  if (dl.erro) {
    console.log(`  ENTREGA: FALHOU — ${dl.erro}   (${dl.recebido ?? 0} de ${declarado} B)`);
    // FALHA CONTA no veredito. A primeira versao desta sonda dizia "TODAS as
    // 1 faixas terminam" quando 2 de 3 tinham dado timeout — um veredito que
    // nao conta as falhas e pior que nenhum.
    linhas.push({ nome: faixa.nome, bytesOk: false, container: null, catalogo: faixa.catalogo, ok: false, previa: false, kbps: 0, falhou: dl.erro });
    console.log();
    continue;
  }
  const buffer = dl.buffer;
  const recebido = buffer.length;
  const bytesOk = declarado > 0 && recebido === declarado;
  console.log(`  A) BYTES    : recebido ${recebido} B — ${bytesOk ? 'IGUAL ao declarado ✅' : `DIFERE (${declarado - recebido} B de diferenca)`}`);

  // B) DURACAO DENTRO DO ARQUIVO
  const noContainer = duracaoWebM(buffer) ?? duracaoMp4(buffer);
  if (noContainer === null) {
    console.log('  B) CONTAINER: nao consegui ler a duracao');
  } else {
    const d = Math.round(noContainer);
    console.log(`  B) CONTAINER: o arquivo declara ${d} s`);
  }

  // C) COMPARA COM O CATALOGO
  if (noContainer !== null) {
    const d = Math.round(noContainer);
    const dif = Math.abs(d - faixa.catalogo);
    const pct = faixa.catalogo ? (dif / faixa.catalogo) * 100 : 0;
    const previa = d > 0 && d <= 35;
    const ok = dif <= 6;
    console.log(`  C) CATALOGO : catalogo ${faixa.catalogo} s — diferenca ${dif} s (${pct.toFixed(1)}%)  ${ok ? '✅ bate' : '⚠️ difere'}${previa ? '   <<< PARECE PREVIA DE 30 s' : ''}`);
    linhas.push({ nome: faixa.nome, bytesOk, container: d, catalogo: faixa.catalogo, ok, previa, kbps: Math.round((recebido / d) * 8 / 1000) });
  } else {
    linhas.push({ nome: faixa.nome, bytesOk, container: null, catalogo: faixa.catalogo, ok: false, previa: false, kbps: 0 });
  }
  console.log();
}

console.log('='.repeat(94));
console.log('VEREDITO');
console.log('='.repeat(94));
console.log();

const comTudo = linhas.filter(l => l.bytesOk && l.ok);
const previas = linhas.filter(l => l.previa);
const falharam = linhas.filter(l => l.falhou);

for (const l of linhas) {
  const marca = l.falhou ? '[XX]' : l.previa ? '[XX]' : (l.bytesOk && l.ok) ? '[ok]' : '[~~]';
  const extra = l.falhou ? `  NAO MEDIDA: ${String(l.falhou).slice(0, 40)}` : '';
  console.log(`  ${marca} ${l.nome.padEnd(22)} bytes=${l.bytesOk ? 'ok' : 'diferem'}  container=${l.container ?? '?'}s  catalogo=${l.catalogo}s  ${l.kbps ? l.kbps + ' kbps' : ''}${extra}`);
}

console.log();
// O VEREDITO CONTA AS FALHAS. "TODAS" so vale se todas foram medidas.
if (falharam.length) {
  console.log(`  ==> PROVA INCOMPLETA: ${linhas.length - falharam.length} de ${linhas.length} medidas.`);
  console.log(`      ${falharam.length} faixa(s) NAO FORAM MEDIDAS — a medicao falhou,`);
  console.log(`      o que NAO e o mesmo que a faixa ter falhado.`);
  for (const f of falharam) console.log(`        - ${f.nome}: ${f.falhou}`);
} else if (previas.length) {
  console.log(`  ==> ${previas.length} faixa(s) com duracao de PREVIA. ADR-003 VIOLADO.`);
} else if (comTudo.length === linhas.length && linhas.length) {
  console.log(`  ==> TODAS as ${linhas.length} faixas terminam: bytes conferem, o container`);
  console.log(`      declara a duracao do catalogo, e nenhuma e previa.`);
  console.log();
  console.log(`      Isto fecha a lacuna do "P0 evidencia": nao e so o escopo declarado —`);
  console.log(`      o ARQUIVO diz quanto dura, e bate.`);
} else {
  console.log(`  ==> prova PARCIAL: ${comTudo.length} de ${linhas.length} com as tres medidas batendo.`);
}
console.log();
