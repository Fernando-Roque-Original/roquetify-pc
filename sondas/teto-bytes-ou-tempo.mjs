/**
 * O TETO E EM BYTES OU EM TEMPO?
 *
 * A Cassandra fez a pergunta que eu nao fiz, e ela tem valor de produto:
 *
 *   "Voce mediu o corte em BYTES e parou. A pergunta nao e por que varia —
 *    e 'varia em bytes ou em tempo?'. Se for uma janela de tempo, entao
 *    393216 bytes a 48 kbps e 1048576 bytes a 128 kbps podem ser o MESMO
 *    numero de segundos."
 *
 * Se convergir, o teto nao e um cap de bytes: e um cap de TEMPO. Isso muda
 * o que o app diz ao usuario ("toca ~50s" em vez de "toca ate 917 KB"), e
 * muda a expectativa para TODAS as faixas de uma vez.
 *
 * A conta e simples: segundos = (bytes * 8) / bitrate_da_itag.
 * Se o resultado for aproximadamente constante entre itags e entre faixas,
 * o teto e temporal.
 */

const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const P = "https://www.youtube.com/youtubei/v1/player";
const C = { clientName: "IOS", clientVersion: "20.10.4", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.1.22D72", hl: "en", gl: "US" };
const UA = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)";

const FAIXAS = ["nfWlot6h_JM", "QU8wLdomMv0", "kJQP7kiw5Fk", "JGwWNGJdvx8", "9bZkp7q19f0", "RgKAFK5djSk", "OPf0YbXqDm0"];

/** Le em blocos ate cortar. Confere o status para nao contar duas vezes. */
async function medir(url, voltas = 64) {
  let pos = 0;
  for (let i = 0; i < voltas; i += 1) {
    try {
      const x = await fetch(url, { headers: { Range: `bytes=${pos}-${pos + 131071}` }, signal: AbortSignal.timeout(12000) });
      if (x.status !== 206 && x.status !== 200) return { bytes: pos, status: x.status };
      const n = (await x.arrayBuffer()).byteLength;
      if (!n) return { bytes: pos, status: "vazio" };
      if (x.status === 200) return { bytes: n, status: "200 inteiro" };
      pos += n;
      if (n < 131072) return { bytes: pos, status: "206 curto" };
    } catch (e) { return { bytes: pos, status: e.message.slice(0, 22) }; }
  }
  return { bytes: pos, status: "limite" };
}

async function formatos(videoId) {
  const r = await fetch(`${P}?key=${KEY}&prettyPrint=false`, {
    method: "POST",
    headers: { "content-type": "application/json", "user-agent": UA },
    body: JSON.stringify({ context: { client: C }, videoId, contentCheckOk: true, racyCheckOk: true }),
    signal: AbortSignal.timeout(15000)
  });
  if (r.status !== 200) return null;
  const j = await r.json();
  if (j.playabilityStatus?.status !== "OK") return null;
  const audio = (j.streamingData?.adaptiveFormats ?? []).filter((f) => String(f.mimeType ?? "").startsWith("audio/") && f.url);
  return { audio, duracao: Number(j.videoDetails?.lengthSeconds) || 0 };
}

console.log("=".repeat(88));
console.log("A CONTA DA CASSANDRA: segundos = (bytes de corte * 8) / bitrate da itag");
console.log("=".repeat(88));
console.log("  Se os segundos CONVERGIREM entre itags diferentes da mesma faixa,");
console.log("  o teto nao e um cap de bytes — e um cap de TEMPO.");
console.log("");
console.log("  video         itag  bitrate   cortou      segundos  % da faixa");
console.log("  " + "-".repeat(76));

const todos = [];
for (const v of FAIXAS) {
  const dados = await formatos(v);
  if (!dados) { console.log(`  ${v}  nao resolveu`); continue; }
  for (const fmt of dados.audio) {
    const m = await medir(fmt.url, 40);
    if (m.bytes === 0) continue;
    const bps = Number(fmt.bitrate) || 1;
    // O bitrate da API e o do stream; uso ele para estimar a duracao do audio
    // que saiu. Nao e a duracao do arquivo: e a duracao do PEDACO entregue.
    const segundosDoPedaco = (m.bytes * 8) / bps;
    const totalSegundos = (Number(new URL(fmt.url).searchParams.get("clen")) * 8) / bps;
    const pct = dados.duracao ? (segundosDoPedaco / dados.duracao) * 100 : 0;
    console.log(`  ${v}  ${String(fmt.itag).padEnd(5)} ${String(bps).padStart(7)}   ${String(m.bytes).padStart(8)}  ${segundosDoPedaco.toFixed(1).padStart(8)}s  ${pct.toFixed(0).padStart(6)}%`);
    todos.push({ v, itag: fmt.itag, bps, bytes: m.bytes, segundos: segundosDoPedaco, duracao: dados.duracao });
  }
  console.log("");
}

// ================== CONVERGE? ==================
console.log("=".repeat(88));
console.log("VEREDITO — os segundos convergem?");
console.log("=".repeat(88));

const segs = todos.map((t) => t.segundos);
const min = Math.min(...segs), max = Math.max(...segs);
const media = segs.reduce((a, b) => a + b, 0) / segs.length;
const desvio = Math.sqrt(segs.reduce((s, x) => s + (x - media) ** 2, 0) / segs.length);
const cv = desvio / media;

console.log(`  ${todos.length} medicoes`);
console.log(`  segundos: min=${min.toFixed(1)} max=${max.toFixed(1)} media=${media.toFixed(1)}`);
console.log(`  desvio padrao=${desvio.toFixed(1)}s  coeficiente de variacao=${(cv * 100).toFixed(1)}%`);
console.log("");

// Comparacao: quanto os BYTES variam contra quanto os SEGUNDOS variam.
const bys = todos.map((t) => t.bytes);
const bMin = Math.min(...bys), bMax = Math.max(...bys);
const bMedia = bys.reduce((a, b) => a + b, 0) / bys.length;
const bCv = Math.sqrt(bys.reduce((s, x) => s + (x - bMedia) ** 2, 0) / bys.length) / bMedia;

console.log(`  BYTES   : min=${bMin} max=${bMax} cv=${(bCv * 100).toFixed(1)}%`);
console.log(`  SEGUNDOS: min=${min.toFixed(0)} max=${max.toFixed(0)} cv=${(cv * 100).toFixed(1)}%`);
console.log("");
if (cv < bCv * 0.5) {
  console.log("  >>> A HIPOTESE DA CASSANDRA SOBREVIVE.");
  console.log("      Os SEGUNDOS variam MUITO menos que os BYTES.");
  console.log("      O teto e, na pratica, um limite de TEMPO disfarcado de bytes.");
  console.log(`      Valor central medido: ~${media.toFixed(0)} segundos.`);
  console.log("");
  console.log("      Isso significa que o texto certo na interface nao e");
  console.log("      'toca ate 917 KB', e sim 'toca ~" + media.toFixed(0) + "s' —");
  console.log("      independente da itag escolhida.");
} else if (cv < bCv) {
  console.log("  >>> Sinal FRACO: os segundos variam um pouco menos que os bytes,");
  console.log("      mas nao o suficiente para afirmar que o teto e temporal.");
  console.log("      Sem conclusao firme — nao vou afirmar o que nao medi.");
} else {
  console.log("  >>> REFUTADA: os segundos variam TANTO QUANTO os bytes.");
  console.log("      O teto nao e uma janela de tempo.");
}
