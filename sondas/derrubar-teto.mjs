/**
 * Derruba ou confirma "nao ha contorno" para o teto do googlevideo.
 *
 * A Cassandra desenhou tres hipoteses. H1 e H3 sao baratas; H2 e a aposta
 * dela. Este script testa as tres e diz, com numero, qual sobrevive.
 *
 *   H1 — a assinatura esta amarrada ao range pedido, nao ao arquivo.
 *        Se eu pedir uma URL NOVA para cada offset, o 403 some?
 *
 *   H2 — o teto e da URL single-shot, nao do googlevideo. O YouTube real
 *        entrega por DASH, com cada segmento comecando em offset 0. Existe
 *        um MPD ou segment_urls para o client que eu uso?
 *
 *   H3 — nao e um muro, e slow-start. Se eu manter a conexao aberta depois
 *        dos 917 KB, chegam mais bytes?
 */
import { resolveYouTubeAudio } from "../src/youtube-music.mjs";

const VIDEO = "nfWlot6h_JM";
const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";

const API = "https://www.youtube.com/youtubei/v1/player";

/** Clientes InnerTube, do mais permissivo ao menos. */
const CLIENTES = [
  { nome: "IOS", ctx: { client: { clientName: "IOS", clientVersion: "19.45.4", deviceModel: "iPhone16,2", hl: "en", gl: "US" } } },
  { nome: "ANDROID", ctx: { client: { clientName: "ANDROID", clientVersion: "19.44.38", androidSdkVersion: 34, hl: "en", gl: "US" } } },
  { nome: "ANDROID_VR", ctx: { client: { clientName: "ANDROID_VR", clientVersion: "1.60.19", androidSdkVersion: 32, hl: "en", gl: "US" } } },
  { nome: "WEB", ctx: { client: { clientName: "WEB", clientVersion: "2.20241126.01.00", hl: "en", gl: "US" } } },
  { nome: "TVHTML5", ctx: { client: { clientName: "TVHTML5_SIMPLY_EMBEDDED_PLAYER", clientVersion: "2.0", hl: "en", gl: "US" } } }
];

async function pedirPlayer(client, videoId) {
  try {
    const r = await fetch(`${API}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)" },
      body: JSON.stringify({ context: client.ctx, videoId, contentCheckOk: true, racyCheckOk: true }),
      signal: AbortSignal.timeout(20000)
    });
    if (!r.ok) return { erro: `HTTP ${r.status}` };
    const j = await r.json();
    return { json: j, status: j.playabilityStatus?.status };
  } catch (e) { return { erro: e.message }; }
}

/** Quanto sai de uma URL antes do corte, com blocos de 128 KB. */
async function quantoSai(url, bloco = 131072, limiteVoltas = 64) {
  let pos = 0;
  for (let i = 0; i < limiteVoltas; i += 1) {
    try {
      const r = await fetch(url, { headers: { Range: `bytes=${pos}-${pos + bloco - 1}` }, signal: AbortSignal.timeout(15000) });
      if (r.status !== 206 && r.status !== 200) return { bytes: pos, parou: `HTTP ${r.status}` };
      const n = (await r.arrayBuffer()).byteLength;
      if (!n) return { bytes: pos, parou: "corpo vazio" };
      pos += n;
    } catch (e) { return { bytes: pos, parou: e.message }; }
  }
  return { bytes: pos, parou: "atingiu o limite de voltas" };
}

// ============================ H1 ============================
async function h1() {
  console.log("\n" + "=".repeat(70));
  console.log("H1 — a assinatura esta amarrada ao range? URL NOVA por offset");
  console.log("=".repeat(70));

  // Em vez de reaproveitar a URL e pedir offset != 0, pegamos uma URL NOVA
  // e pedimos ZERO bytes dela para "marcar" o inicio, depois offset != 0.
  const tentativas = [];
  for (let volta = 1; volta <= 3; volta += 1) {
    const r = await resolveYouTubeAudio(VIDEO, AbortSignal.timeout(15000));
    if (!r) { console.log(`  volta ${volta}: nao resolveu`); continue; }
    // Pede 1 byte no inicio (valido) e depois tenta o offset do teto.
    const a = await fetch(r.url, { headers: { Range: "bytes=0-0" }, signal: AbortSignal.timeout(15000) });
    const b = await fetch(r.url, { headers: { Range: "bytes=917504-1048575" }, signal: AbortSignal.timeout(15000) });
    console.log(`  URL nova ${volta}: inicio HTTP ${a.status} | offset 917504 HTTP ${b.status}`);
    tentativas.push({ inicio: a.status, offset: b.status });
    try { await b.arrayBuffer(); } catch {}
  }
  const sobreviveu = tentativas.some((t) => t.offset === 206 || t.offset === 200);
  console.log(`  >>> H1 ${sobreviveu ? "SOBREVIVEU — o teto TEM contorno" : "REFUTADA — URL nova tambem da 403 em offset"}`);
  return sobreviveu;
}

// ============================ H2 ============================
async function h2() {
  console.log("\n" + "=".repeat(70));
  console.log("H2 — o teto e da URL single-shot? Existe entrega DASH/segmentada?");
  console.log("=".repeat(70));

  let achouSegmentado = false;
  for (const cliente of CLIENTES) {
    const { json, status, erro } = await pedirPlayer(cliente, VIDEO);
    if (erro) { console.log(`  ${cliente.nome.padEnd(12)} erro: ${erro}`); continue; }
    if (status !== "OK") { console.log(`  ${cliente.nome.padEnd(12)} playabilityStatus=${status}`); continue; }

    const formatos = json?.streamingData?.adaptiveFormats ?? [];
    const soAudio = formatos.filter((f) => String(f.mimeType ?? "").startsWith("audio/"));
    const comUrl = soAudio.filter((f) => f.url);
    const comSegmentos = soAudio.filter((f) => f.segment_urls || f.adaptive_fmts);

    // Existe um MPD DASH? É o que provaria a hipótese.
    const temDash = Boolean(json?.streamingData?.dashManifestUrl);
    if (temDash) achouSegmentado = true;

    // Os itens de `segment_urls` começam em offset 0 por definição.
    let segmentoTeste = null;
    if (comSegmentos.length) {
      achouSegmentado = true;
      const lista = comSegmentos[0].segment_urls ?? [];
      if (lista.length) segmentoTeste = lista[0]?.url;
    }

    console.log(`  ${cliente.nome.padEnd(12)} audio=${String(soAudio.length).padStart(3)} comUrl=${String(comUrl.length).padStart(3)} segmentados=${comSegmentos.length} dashManifest=${temDash}`);
  }

  if (!achouSegmentado) {
    console.log("  >>> H2 REFUTADA — nenhum client expoe MPD nem segment_urls");
    console.log("      (o YouTube entrega DASH ao player web, mas nao pela API InnerTube)");
  } else {
    console.log("  >>> H2 SOBREVIVEU — existe caminho segmentado; vale explorar");
  }
  return achouSegmentado;
}

// ============================ H3 ============================
async function h3() {
  console.log("\n" + "=".repeat(70));
  console.log("H3 — nao e um muro, e slow-start? Esperar traz mais bytes?");
  console.log("=".repeat(70));

  const r = await resolveYouTubeAudio(VIDEO, AbortSignal.timeout(15000));
  if (!r) { console.log("  nao resolveu"); return false; }

  // Pede o bloco exatamente onde o teto corta e fica lendo por 90 segundos.
  // Se for slow-start, os bytes continuam chegando.
  const controlador = new AbortController();
  const limite = setTimeout(() => controlador.abort(), 90000);
  let recebidos = 0;
  const marcos = [];
  const t0 = Date.now();
  try {
    const resp = await fetch(r.url, {
      headers: { Range: "bytes=917504-1835007" },
      signal: controlador.signal
    });
    console.log(`  status no offset do teto: HTTP ${resp.status}`);
    if (resp.status !== 206 && resp.status !== 200) {
      console.log("  >>> H3 REFUTADA — o upstream recusa o offset; nao ha o que esperar");
      clearTimeout(limite);
      return false;
    }
    const leitor = resp.body.getReader();
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      recebidos += value.length;
      const s = ((Date.now() - t0) / 1000).toFixed(1);
      if (marcos.length === 0 || Number(s) - marcos[marcos.length - 1].s >= 10) {
        marcos.push({ s: Number(s), bytes: recebidos });
        console.log(`  ${s.padStart(5)}s -> ${recebidos} bytes`);
      }
      if (recebidos > 4_000_000) break;
    }
  } catch (e) { console.log(`  corpo encerrou: ${e.name}`); }
  finally { clearTimeout(limite); }

  const segundos = (Date.now() - t0) / 1000;
  console.log(`  total: ${recebidos} bytes em ${segundos.toFixed(1)}s`);
  const sobreviveu = recebidos > 0;
  console.log(`  >>> H3 ${sobreviveu ? "SOBREVIVEU — chegaram bytes depois do teto!" : "REFUTADA — o teto e um muro, nao uma rampa"}`);
  return sobreviveu;
}

// ============================ MAIN ============================
console.log("DERRUBANDO OU CONFIRMANDO: 'nao ha contorno para o teto'");
console.log(`Video: ${VIDEO}`);

const r1 = await h1();
const r2 = await h2();
const r3 = await h3();

console.log("\n" + "=".repeat(70));
console.log("VEREDITO");
console.log("=".repeat(70));
console.log(`  H1 (assinatura por range)  ${r1 ? "SOBREVIVEU" : "refutada"}`);
console.log(`  H2 (entrega segmentada)    ${r2 ? "SOBREVIVEU" : "refutada"}`);
console.log(`  H3 (slow-start)            ${r3 ? "SOBREVIVEU" : "refutada"}`);
console.log("");
if (r1 || r2 || r3) {
  console.log("  >>> A afirmacao 'nao ha contorno' CAIU. Explorar o que sobreviveu.");
} else {
  console.log("  >>> As tres refutadas. 'Nao ha contorno' se sustenta COM medicao.");
}
