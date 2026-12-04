/**
 * Descobre POR QUE IOS e ANDROID deram HTTP 400 no pedido ao InnerTube.
 *
 * A Cassandra levantou tres suspeitas, em ordem:
 *   1. User-Agent incompativel com o client (o mais provavel)
 *   2. Headers X-YouTube-Client-Name / -Version ausentes
 *   3. Campos obrigatorios no context.client que so esses clients exigem
 *
 * E deixou um criterio de desempate muito bom, que eu vou usar:
 *   - 400 ANTES de vir JSON (corpo vazio / erro de protocolo) -> header/UA
 *   - JSON com error.code explicito                        -> contexto
 *
 * A hipotese dela sobre o H2: se for UA/header, o H2 nao esta refutado —
 * esta NAO TESTADO para IOS e ANDROID. Isso muda a conclusao, entao vale
 * medir direito.
 */

const VIDEO = "nfWlot6h_JM";
const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const API = "https://www.youtube.com/youtubei/v1/player";

/**
 * Definicoes COMPLETAS por client: context com os campos que cada um exige,
 * mais os headers que precisam bater. A versao anterior usava um context
 * unico trocando so o nome — a Cassandra apontou que isso falha por
 * construcao para IOS e ANDROID.
 */
const CLIENTES = [
  {
    nome: "IOS",
    // IOS exige deviceMake, deviceModel, osName, osVersion.
    client: {
      clientName: "IOS", clientVersion: "19.45.4",
      deviceMake: "Apple", deviceModel: "iPhone16,2",
      osName: "iPhone", osVersion: "18.1.0.22B83",
      hl: "en", gl: "US", utcOffsetMinutes: 0
    },
    numero: 5,
    ua: "com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)"
  },
  {
    nome: "ANDROID",
    // ANDROID exige androidSdkVersion.
    client: {
      clientName: "ANDROID", clientVersion: "19.44.38",
      androidSdkVersion: 34, osName: "Android", osVersion: "14",
      hl: "en", gl: "US", utcOffsetMinutes: 0
    },
    numero: 3,
    ua: "com.google.android.youtube/19.44.38 (Linux; U; Android 14) gzip"
  },
  {
    nome: "ANDROID_VR",
    client: {
      clientName: "ANDROID_VR", clientVersion: "1.60.19",
      androidSdkVersion: 32, osName: "Android", osVersion: "12",
      hl: "en", gl: "US", utcOffsetMinutes: 0
    },
    numero: 28,
    ua: "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; GB) gzip"
  }
];

/** Faz o pedido e devolve tudo o que precisamos para diagnosticar. */
async function pedir(cliente, { comHeaders = true, comUa = true } = {}) {
  const headers = { "content-type": "application/json" };
  if (comUa) headers["user-agent"] = cliente.ua;
  if (comHeaders) {
    headers["X-YouTube-Client-Name"] = String(cliente.numero);
    headers["X-YouTube-Client-Version"] = cliente.client.clientVersion;
    headers["X-Goog-Api-Format-Version"] = "2";
  }
  try {
    const r = await fetch(`${API}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers,
      body: JSON.stringify({
        context: { client: cliente.client },
        videoId: VIDEO,
        contentCheckOk: true,
        racyCheckOk: true
      }),
      signal: AbortSignal.timeout(20000)
    });
    const texto = await r.text();
    return { status: r.status, texto, ct: r.headers.get("content-type") ?? "" };
  } catch (e) { return { status: 0, texto: e.message, ct: "" }; }
}

/** Resume a resposta e diz, pelo criterio da Cassandra, onde esta o problema. */
function diagnosticar(rotulo, r) {
  let tipo;
  if (r.status === 0) tipo = "erro de rede";
  else if (r.status === 200) tipo = "OK";
  else {
    let json = null;
    try { json = JSON.parse(r.texto); } catch { /* nao e JSON */ }
    if (!json) tipo = "400 SEM JSON -> header/UA (nao e contexto)";
    else if (json.error) tipo = `JSON com error.code: ${json.error.code} ${json.error.message ?? ""}`;
    else tipo = `JSON sem error: ${r.texto.slice(0, 100)}`;
  }
  const trecho = r.texto.replace(/\s+/g, " ").slice(0, 90);
  console.log(`  ${rotulo.padEnd(38)} HTTP ${String(r.status).padEnd(4)} ${tipo}`);
  if (r.status !== 200 && trecho) console.log(`      corpo: ${trecho}`);
  return tipo;
}

// ============================ 1) o diagnostico ============================
console.log("=".repeat(72));
console.log("1) O 400 e header/UA ou contexto?  (criterio da Cassandra)");
console.log("=".repeat(72));
const base = {};
for (const c of CLIENTES) {
  const r = await pedir(c);
  base[c.nome] = r;
  diagnosticar(`${c.nome} (tudo correto)`, r);
}

// ============================ 2) isolar a causa ============================
console.log("\n" + "=".repeat(72));
console.log("2) Isolando: o que faz o 400 aparecer?");
console.log("=".repeat(72));
for (const c of CLIENTES) {
  console.log(`\n  --- ${c.nome} ---`);
  const semHeaders = await pedir(c, { comHeaders: false });
  diagnosticar("sem X-YouTube-Client-*", semHeaders);
  const semUa = await pedir(c, { comUa: false });
  diagnosticar("sem User-Agent", semUa);
}

// ============================ 3) o H2 volta a mesa? ============================
console.log("\n" + "=".repeat(72));
console.log("3) Com o pedido correto, algum client expoe MPD/segment_urls?");
console.log("=".repeat(72));
let algumSegmentado = false;
for (const c of CLIENTES) {
  const r = base[c.nome];
  if (r.status !== 200) {
    console.log(`  ${c.nome.padEnd(12)} nao respondeu 200 — H2 NAO TESTADO para este client`);
    continue;
  }
  let j;
  try { j = JSON.parse(r.texto); } catch { console.log(`  ${c.nome}: JSON invalido`); continue; }
  const st = j.playabilityStatus?.status;
  const sd = j.streamingData ?? {};
  const adaptive = sd.adaptiveFormats ?? [];
  const audio = adaptive.filter((f) => String(f.mimeType ?? "").startsWith("audio/"));
  const dash = sd.dashManifestUrl ? "SIM" : "nao";
  const segs = audio.filter((f) => f.segment_urls).length;
  if (sd.dashManifestUrl || segs) algumSegmentado = true;
  console.log(`  ${c.nome.padEnd(12)} status=${String(st).padEnd(8)} audio=${String(audio.length).padStart(3)} dashManifest=${dash.padEnd(4)} segment_urls=${segs}`);
}
console.log("");
if (algumSegmentado) {
  console.log("  >>> H2 SOBREVIVEU: existe entrega segmentada. Vale explorar.");
} else {
  console.log("  >>> H2 refutado para os clients que responderam 200.");
}

// ============================ 4) o teto persiste? ============================
console.log("\n" + "=".repeat(72));
console.log("4) Com a URL do client que funcionou, o teto ainda existe?");
console.log("=".repeat(72));
for (const c of CLIENTES) {
  const r = base[c.nome];
  if (r.status !== 200) continue;
  let j; try { j = JSON.parse(r.texto); } catch { continue; }
  const audio = (j.streamingData?.adaptiveFormats ?? []).filter((f) => String(f.mimeType ?? "").startsWith("audio/") && f.url);
  if (!audio.length) { console.log(`  ${c.nome}: nenhum formato de audio com url`); continue; }
  const melhor = audio.reduce((a, b) => (Number(b.bitrate) > Number(a.bitrate) ? b : a));
  // Le em blocos de 128 KB ate cortar.
  let pos = 0;
  for (let i = 0; i < 64; i += 1) {
    try {
      const x = await fetch(melhor.url, { headers: { Range: `bytes=${pos}-${pos + 131071}` }, signal: AbortSignal.timeout(15000) });
      if (x.status !== 206 && x.status !== 200) { break; }
      const n = (await x.arrayBuffer()).byteLength;
      if (!n) break;
      pos += n;
    } catch { break; }
  }
  const itag = melhor.itag;
  console.log(`  ${c.nome.padEnd(12)} itag ${String(itag).padEnd(4)} ${String(pos).padStart(8)} bytes (${(pos/1048576).toFixed(2)} MB)`);
}
