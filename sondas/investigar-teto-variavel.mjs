/**
 * O TETO NAO E FIXO. Por que dQw4w9WgXcQ entrega tudo e os outros nao?
 *
 * Descoberto pelo canario (`canario-innertube.mjs`), que mediu tres faixas:
 *
 *     nfWlot6h_JM  ->   917504 bytes  (24% do total)
 *     QU8wLdomMv0  ->   917504 bytes  (37% do total)
 *     dQw4w9WgXcQ  ->  3433755 bytes  (100% — o arquivo INTEIRO)
 *
 * Eu vinha tratando "~917 KB" como se fosse uma constante do servidor. Se
 * um video entrega tudo, entao NAO e um limite global — e alguma condicao
 * POR VIDEO. Vale descobrir qual, porque isso muda tudo.
 *
 * HIPOTESES a testar:
 *   P1. Tamanho do arquivo  — videos menores que N passam inteiros?
 *   P2. Licenca / tipo      — musica oficial (Content ID) e cortada, o resto nao?
 *   P3. Popularidade        — quanto mais views, mais protegido?
 *   P4. itag                — o teto vale so para alguns itags de audio?
 *   P5. Aleatorio/throttle  — varia por pedido, nao por video?
 *
 * O teste de P5 e o mais importante: se for aleatorio, a media importa mais
 * que a regra, e tentar de novo pode valer a pena.
 */

const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const PLAYER = "https://www.youtube.com/youtubei/v1/player";

const CLIENTE = {
  clientName: "IOS", clientVersion: "20.10.4",
  deviceMake: "Apple", deviceModel: "iPhone16,2",
  osName: "iPhone", osVersion: "18.3.1.22D72", hl: "en", gl: "US"
};
const UA = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)";

/**
 * Amostra variada de proposito:
 *   - musica mainstream (deve ter Content ID)
 *   - video comico/amador
 *   - video longo
 *   - audio pouco visto
 */
const FAIXAS = [
  { id: "dQw4w9WgXcQ", rotulo: "Rick Astley (ENTREGA TUDO)" },
  { id: "nfWlot6h_JM", rotulo: "Taylor Swift" },
  { id: "QU8wLdomMv0", rotulo: "referencia do teto" },
  { id: "kJQP7kiw5Fk", rotulo: "Luis Fonsi" },
  { id: "JGwWNGJdvx8", rotulo: "Ed Sheeran" },
  { id: "RgKAFK5djSk", rotulo: "Wiz Khalifa" },
  { id: "Fg4MfA3BCyI", rotulo: "faixa de teste" },
  { id: "9bZkp7q19f0", rotulo: "PSY" },
  { id: "OPf0YbXqDm0", rotulo: "Mark Ronson" },
  { id: "hT_nvWreIhg", rotulo: "OneRepublic" }
];

async function resolver(videoId) {
  try {
    const r = await fetch(`${PLAYER}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": UA },
      body: JSON.stringify({ context: { client: CLIENTE }, videoId, contentCheckOk: true, racyCheckOk: true }),
      signal: AbortSignal.timeout(20000)
    });
    if (r.status !== 200) return null;
    const j = await r.json();
    if (j.playabilityStatus?.status !== "OK") return null;
    const audio = (j.streamingData?.adaptiveFormats ?? []).filter(
      (f) => String(f.mimeType ?? "").startsWith("audio/") && f.url
    );
    if (!audio.length) return null;
    const melhor = audio.reduce((a, b) => (Number(b.bitrate) > Number(a.bitrate) ? b : a));
    // `clen` no parametro da URL e o tamanho REAL declarado pelo YouTube.
    const clen = Number(new URL(melhor.url).searchParams.get("clen")) || 0;
    return { url: melhor.url, itag: melhor.itag, bitrate: melhor.bitrate, clen, mime: melhor.mimeType, todos: audio };
  } catch { return null; }
}

/** Le em blocos ate cortar. Devolve quantos bytes sairam. */
async function medir(url, limiteVoltas = 128) {
  let pos = 0;
  for (let i = 0; i < limiteVoltas; i += 1) {
    try {
      const r = await fetch(url, {
        headers: { Range: `bytes=${pos}-${pos + 131071}` },
        signal: AbortSignal.timeout(15000)
      });
      if (r.status !== 206 && r.status !== 200) return { bytes: pos, parou: `HTTP ${r.status}` };
      const n = (await r.arrayBuffer()).byteLength;
      if (!n) return { bytes: pos, parou: "vazio" };
      pos += n;
    } catch (e) { return { bytes: pos, parou: e.message.slice(0, 30) }; }
  }
  return { bytes: pos, parou: "limite" };
}

console.log("=".repeat(78));
console.log("P1/P2/P3 — O TETO DEPENDE DO VIDEO?");
console.log("=".repeat(78));
console.log("  video         itag   total(clen)   entregue    %     parou em");
console.log("  " + "-".repeat(74));

const medidas = [];
for (const f of FAIXAS) {
  const info = await resolver(f.id);
  if (!info) { console.log(`  ${f.id}  nao resolveu (${f.rotulo})`); continue; }
  const m = await medir(info.url);
  const pct = info.clen ? ((m.bytes / info.clen) * 100).toFixed(1) : "?";
  console.log(`  ${f.id}  ${String(info.itag).padEnd(5)}  ${String(info.clen).padStart(9)}   ${String(m.bytes).padStart(9)}  ${String(pct).padStart(5)}%   ${m.parou}`);
  medidas.push({ ...f, ...info, entregue: m.bytes, pct: info.clen ? m.bytes / info.clen : 0, parou: m.parou });
}

// ================== P4: o teto vale para TODOS os itags? ==================
console.log("\n" + "=".repeat(78));
console.log("P4 — o teto vale para todos os itags, ou so para alguns?");
console.log("=".repeat(78));
const primeira = await resolver("nfWlot6h_JM");
if (primeira) {
  console.log(`  faixa nfWlot6h_JM tem ${primeira.todos.length} formatos de audio:\n`);
  console.log("  itag   bitrate    entregue   parou em");
  console.log("  " + "-".repeat(46));
  for (const fmt of primeira.todos.slice(0, 8)) {
    const m = await medir(fmt.url, 32);
    console.log(`  ${String(fmt.itag).padEnd(6)} ${String(fmt.bitrate).padStart(7)}   ${String(m.bytes).padStart(9)}   ${m.parou}`);
  }
}

// ================== P5: e aleatorio? Mesma faixa, 5 vezes ==================
console.log("\n" + "=".repeat(78));
console.log("P5 — o teto e ALEATORIO? Mesma faixa, 5 pedidos independentes");
console.log("=".repeat(78));
console.log("  Se variar muito entre pedidos, tentar de novo vale a pena.");
console.log("");
for (const alvo of ["nfWlot6h_JM", "dQw4w9WgXcQ"]) {
  const valores = [];
  for (let i = 1; i <= 5; i += 1) {
    const info = await resolver(alvo);
    if (!info) { valores.push(0); continue; }
    const m = await medir(info.url, 64);
    valores.push(m.bytes);
    process.stdout.write(`  ${alvo} tentativa ${i}: ${m.bytes} bytes\n`);
  }
  const min = Math.min(...valores), max = Math.max(...valores);
  const media = Math.round(valores.reduce((a, b) => a + b, 0) / valores.length);
  console.log(`  -> min=${min} max=${max} media=${media}  ${min === max ? "CONSTANTE (nao e aleatorio)" : "VARIA (pode valer tentar de novo)"}\n`);
}

// ================== VEREDITO ==================
console.log("=".repeat(78));
console.log("VEREDITO");
console.log("=".repeat(78));
const inteiras = medidas.filter((m) => m.pct > 0.95);
const cortadas = medidas.filter((m) => m.pct <= 0.95);
console.log(`  ${medidas.length} faixas medidas: ${inteiras.length} inteiras, ${cortadas.length} cortadas`);
if (inteiras.length) {
  console.log("\n  Faixas que passaram INTEIRAS:");
  for (const m of inteiras) console.log(`    ${m.id}  ${(m.clen/1048576).toFixed(2)} MB  (${m.rotulo})`);
  console.log("\n  Clen das inteiras: " + inteiras.map((m) => m.clen).join(", "));
  console.log("  Clen das cortadas: " + cortadas.map((m) => m.clen).join(", "));
  const maxCortada = Math.max(...cortadas.map((m) => m.clen), 0);
  const minInteira = Math.min(...inteiras.map((m) => m.clen), Infinity);
  console.log("");
  console.log(`  maior cortada: ${maxCortada} bytes | menor inteira: ${minInteira} bytes`);
  if (minInteira > maxCortada) {
    console.log("  >>> P1 SOBREVIVE: parece haver um LIMITE DE TAMANHO!");
    console.log(`      abaixo de ~${minInteira} bytes passa inteiro; acima, corta.`);
  } else {
    console.log("  >>> P1 refutada: o tamanho sozinho nao explica (as faixas se sobrepoem).");
  }
} else {
  console.log("  Nenhuma passou inteira. O teto se aplica a todas.");
}
