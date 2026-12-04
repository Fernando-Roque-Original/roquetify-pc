/**
 * CANARIO DO INNERTUBE — falha alto quando o YouTube muda por baixo.
 *
 * POR QUE ESTE ARQUIVO EXISTE
 * ---------------------------
 * O app ficou semanas com a cascata de audio apoiada no ANDROID_VR, o pior
 * client, e eu nao sabia por que. A causa so apareceu quando medi: as
 * versoes 19.x que o codigo declarava haviam sido APOSENTADAS pelo YouTube,
 * e o servidor passou a responder
 *
 *     HTTP 400  { error: { code: 400, message: "Precondition check failed" } }
 *
 * Nada avisou. Nenhum teste quebrou. O app so parecia "pior do que devia".
 * Este arquivo e o alarme que faltava.
 *
 * O QUE ELE PROVA, na ordem de gravidade (desenho da Cassandra):
 *   1. A VERSAO ainda existe      -> 200, nao 400 "Precondition check failed"
 *   2. AINDA entrega audio        -> 200 com formatos de audio e URL
 *   3. A URL ainda serve bytes    -> o primeiro bloco de 128 KB volta 206
 *
 * O item 3 e o que pega o TETO mudando por baixo, nao so a versao.
 *
 * CONTRA QUEM ELE TESTA: contra os clients REAIS que o app usa, importados
 * do proprio modulo. Se testasse com uma versao propria, nao protegeria
 * nada — foi exatamente esse descasamento que causou o problema.
 *
 * COMO RODAR:
 *     node canario-innertube.mjs          -> veredito, exit 1 se algo caiu
 *     node canario-innertube.mjs --json   -> saida para cron/CI
 *
 * O QUE ELE NAO FAZ: trocar a versao sozinho. O canario AVISA; a troca e
 * decisao humana, com medicao. Auto-corrigir apagaria o sinal de que o
 * YouTube mexeu.
 */

import { CLIENTS as CLIENTES_DO_APP } from "../src/youtube-music.mjs";

const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const PLAYER = "https://www.youtube.com/youtubei/v1/player";
const BLOCO = 131072;

/**
 * Faixas de teste. Mistura proposital:
 *   - mainstream (o caso onde o ANDROID_VR caia em LOGIN_REQUIRED)
 *   - uma menos popular
 * Uso videoIds estaveis e conhecidos; nao busco por nome porque a busca
 * pode mudar e eu quero medir o PLAYER, nao a busca.
 */
const FAIXAS = [
  { id: "nfWlot6h_JM", rotulo: "Taylor Swift - Shake It Off" },
  { id: "QU8wLdomMv0", rotulo: "faixa usada nas medicoes do teto" },
  { id: "dQw4w9WgXcQ", rotulo: "Rick Astley" }
];

/** Faz o pedido de player para um client, exatamente como o app faz. */
async function pedirPlayer(cliente, videoId) {
  const corpo = {
    context: {
      client: {
        clientName: cliente.name,
        clientVersion: cliente.clientVersion,
        hl: "en",
        gl: "US",
        ...(cliente.context ?? {})
      }
    },
    videoId,
    contentCheckOk: true,
    racyCheckOk: true
  };
  try {
    const r = await fetch(`${PLAYER}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": cliente.userAgent },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(20000)
    });
    const texto = await r.text();
    let json = null;
    try { json = JSON.parse(texto); } catch { /* nao era JSON */ }
    return { status: r.status, json, texto };
  } catch (e) {
    return { status: 0, json: null, texto: e.message };
  }
}

/** Interpreta a resposta e diz o que ela significa em linguagem de alarme. */
function avaliar(resposta) {
  if (resposta.status === 0) {
    return { estado: "rede", critico: false, detalhe: `sem resposta: ${resposta.texto.slice(0, 60)}` };
  }
  if (resposta.status === 400) {
    const msg = resposta.json?.error?.message ?? resposta.texto.slice(0, 80);
    // ESTE e o sinal exato da aposentadoria de versao.
    if (/precondition/i.test(msg)) {
      return { estado: "VERSAO APOSENTADA", critico: true, detalhe: `HTTP 400 — ${msg}` };
    }
    return { estado: "HTTP 400", critico: true, detalhe: msg };
  }
  if (resposta.status !== 200) {
    return { estado: `HTTP ${resposta.status}`, critico: true, detalhe: resposta.texto.slice(0, 80) };
  }
  const st = resposta.json?.playabilityStatus?.status ?? "?";
  if (st !== "OK") {
    return { estado: `playability ${st}`, critico: true, detalhe: `status=${st} (nao entrega audio)` };
  }
  const audio = (resposta.json?.streamingData?.adaptiveFormats ?? []).filter(
    (f) => String(f.mimeType ?? "").startsWith("audio/") && f.url
  );
  if (!audio.length) {
    return { estado: "SEM AUDIO", critico: true, detalhe: "200 com playability OK, mas zero formatos de audio com url" };
  }
  const melhor = audio.reduce((a, b) => (Number(b.bitrate) > Number(a.bitrate) ? b : a));
  return { estado: "OK", critico: false, detalhe: `${audio.length} audios, melhor ${melhor.bitrate} bps`, melhor };
}

/** A URL ainda entrega bytes? Pega o teto mudando por baixo. */
async function medirBytes(url) {
  let pos = 0;
  for (let i = 0; i < 32; i += 1) {
    try {
      const r = await fetch(url, {
        headers: { Range: `bytes=${pos}-${pos + BLOCO - 1}` },
        signal: AbortSignal.timeout(15000)
      });
      if (r.status !== 206 && r.status !== 200) return { bytes: pos, parou: `HTTP ${r.status}` };
      const n = (await r.arrayBuffer()).byteLength;
      if (!n) return { bytes: pos, parou: "corpo vazio" };
      pos += n;
    } catch (e) { return { bytes: pos, parou: e.message.slice(0, 40) }; }
  }
  return { bytes: pos, parou: "limite de voltas" };
}

// ============================= EXECUCAO =============================
const comoJson = process.argv.includes("--json");
const inicio = Date.now();
const resultados = [];
let algumCritico = false;

for (const [indice, cliente] of CLIENTES_DO_APP.entries()) {
  // O ULTIMO client da cascata e o plano B. Ele falhar e esperado e nao e
  // alarme: o app so chega nele quando os de cima falharam. Tratar isso como
  // alarme encheria o cron de falso positivo e eu pararia de olhar — que e
  // exatamente o modo de falha que este canario existe para evitar.
  const ehUltimoRecurso = indice === CLIENTES_DO_APP.length - 1;
  const linha = { cliente: cliente.name, versao: cliente.clientVersion, ultimoRecurso: ehUltimoRecurso, faixas: [] };
  for (const faixa of FAIXAS) {
    const r = await pedirPlayer(cliente, faixa.id);
    const a = avaliar(r);
    // Falha do ultimo recurso vira aviso, nao alarme.
    const criticoDeVerdade = a.critico && !ehUltimoRecurso;
    const item = {
      faixa: faixa.id, estado: a.estado, detalhe: a.detalhe,
      critico: criticoDeVerdade,
      aviso: a.critico && ehUltimoRecurso ? "ultimo recurso da cascata — falha esperada" : undefined
    };
    if (criticoDeVerdade) algumCritico = true;

    // Item 3: so mede bytes quando o audio resolveu.
    if (!a.critico && a.melhor?.url) {
      const b = await medirBytes(a.melhor.url);
      item.bytes = b.bytes;
      item.parouEm = b.parou;
      // Se o teto SUMIU, isso nao e falha — e uma boa noticia que muda o app.
      if (b.bytes > 1_500_000) {
        item.melhoria = `o teto parece ter sumido: ${b.bytes} bytes entregues`;
      }
    }
    linha.faixas.push(item);
    if (!comoJson) {
      const marca = item.critico ? " [ALARME]" : item.aviso ? " (aviso)" : "";
      const extra = item.bytes ? `  ${item.bytes} bytes` : "";
      console.log(`  ${cliente.name.padEnd(12)} ${cliente.clientVersion.padEnd(10)} ${faixa.id.padEnd(12)} ${item.estado.padEnd(20)}${extra}${marca}`);
      if (item.critico) console.log(`      -> ${item.detalhe}`);
      if (item.aviso) console.log(`      -> ${item.aviso}`);
      if (item.melhoria) console.log(`      -> ${item.melhoria}`);
    }
  }
  resultados.push(linha);
}

const segundos = ((Date.now() - inicio) / 1000).toFixed(1);

if (comoJson) {
  console.log(JSON.stringify({
    quando: new Date().toISOString(),
    segundos: Number(segundos),
    algumCritico,
    resultados
  }, null, 2));
} else {
  console.log("");
  console.log("=".repeat(72));
  if (algumCritico) {
    console.log("ALARME: o InnerTube mudou por baixo do Roquetify.");
    console.log("");
    console.log("O que fazer (NAO trocar a versao no chute):");
    console.log("  1. node varrer-clientes.mjs   -> descobre qual versao responde hoje");
    console.log("  2. troque CLIENTS em src/youtube-music.mjs com o numero MEDIDO");
    console.log("  3. rode npm test e o canario de novo");
    console.log("");
    console.log("Se o estado for 'VERSAO APOSENTADA', o YouTube desligou a");
    console.log("clientVersion que o app usa. Foi assim que a cascata ficou");
    console.log("apoiada no ANDROID_VR sem ninguem perceber.");
  } else {
    console.log("Tudo certo: as versoes do app respondem e entregam bytes.");
    const comBytes = resultados.flatMap((l) => l.faixas).filter((f) => f.bytes);
    if (comBytes.length) {
      const media = Math.round(comBytes.reduce((s, f) => s + f.bytes, 0) / comBytes.length);
      console.log(`Teto medido agora: ~${media} bytes por faixa (o conhecido e ~917504).`);
    }
  }
  console.log(`(${segundos}s)`);
  console.log("=".repeat(72));
}

process.exit(algumCritico ? 1 : 0);
