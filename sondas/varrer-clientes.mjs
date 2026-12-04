/**
 * VARREDOR DE VERSOES — a resposta pronta para o dia em que o canario gritar.
 *
 * O canario (`canario-innertube.mjs`) AVISA que a versao morreu. Este script
 * responde "e agora, qual eu uso?". Sao coisas diferentes e as duas precisam
 * existir: o canario e o alarme de incendio, este e a planta do predio.
 *
 * A Cassandra resumiu bem: "quando o canario gritar, voce ja tem a resposta
 * pronta em vez de repetir a varredura de hoje sob pressao".
 *
 * COMO RODAR:
 *     node varrer-clientes.mjs             -> varre a lista padrao
 *     node varrer-clientes.mjs --json      -> saida para cron
 *
 * O QUE ELE NAO FAZ: editar src/youtube-music.mjs. Ele SUGERE a troca e
 * mostra o bloco pronto para colar. Auto-corrigir apagaria o sinal de que o
 * YouTube mexeu — e a decisao precisa passar por medicao, como passou hoje.
 */

const VIDEO = "nfWlot6h_JM";
const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const PLAYER = "https://www.youtube.com/youtubei/v1/player";

/**
 * Fabricas de client. Cada uma sabe montar o context e o User-Agent que
 * aquele client exige — foi testando que descobri que IOS precisa de
 * deviceMake/deviceModel/osName/osVersion e ANDROID de androidSdkVersion.
 */
const FABRICAS = [
  {
    nome: "IOS", num: 5, prefixo: "20.", de: 6, ate: 16,
    versao: (n) => `20.${n}.0`,
    extra: { deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.1.22D72" },
    ua: (v) => `com.google.ios.youtube/${v} (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)`
  },
  {
    nome: "ANDROID", num: 3, prefixo: "20.", de: 30, ate: 45,
    versao: (n) => `20.${n}.38`,
    extra: { androidSdkVersion: 34, osName: "Android", osVersion: "14" },
    ua: (v) => `com.google.android.youtube/${v} (Linux; U; Android 14) gzip`
  },
  {
    nome: "IOS_MUSIC", num: 26, prefixo: "7.", de: 25, ate: 36,
    versao: (n) => `7.${n}.0`,
    extra: { deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.1.22D72" },
    ua: (v) => `com.google.ios.youtubemusic/${v} (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)`
  },
  {
    nome: "ANDROID_MUSIC", num: 21, prefixo: "7.", de: 25, ate: 36,
    versao: (n) => `7.${n}.52`,
    extra: { androidSdkVersion: 34, osName: "Android", osVersion: "14" },
    ua: (v) => `com.google.android.apps.youtube.music/${v} (Linux; U; Android 14) gzip`
  }
];

async function testar(fabrica, versao) {
  const client = { clientName: fabrica.nome, clientVersion: versao, hl: "en", gl: "US", ...fabrica.extra };
  try {
    const r = await fetch(`${PLAYER}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": fabrica.ua(versao),
        "X-YouTube-Client-Name": String(fabrica.num),
        "X-YouTube-Client-Version": versao
      },
      body: JSON.stringify({ context: { client }, videoId: VIDEO, contentCheckOk: true, racyCheckOk: true }),
      signal: AbortSignal.timeout(15000)
    });
    const texto = await r.text();
    if (r.status !== 200) {
      let msg = "";
      try { msg = JSON.parse(texto).error?.message ?? ""; } catch {}
      return { ok: false, detalhe: `HTTP ${r.status}${msg ? " " + msg.slice(0, 26) : ""}` };
    }
    const j = JSON.parse(texto);
    const st = j.playabilityStatus?.status;
    const audio = (j.streamingData?.adaptiveFormats ?? []).filter(
      (f) => String(f.mimeType ?? "").startsWith("audio/") && f.url
    );
    return { ok: st === "OK" && audio.length > 0, detalhe: `${st} · ${audio.length} audios`, audios: audio.length };
  } catch (e) { return { ok: false, detalhe: `rede: ${e.message.slice(0, 34)}` }; }
}

const comoJson = process.argv.includes("--json");
if (!comoJson) {
  console.log("=".repeat(74));
  console.log(`VARREDURA DE VERSOES  (video ${VIDEO})`);
  console.log("Procurando a versao MAIS NOVA que ainda responde com audio.");
  console.log("=".repeat(74));
}

const bons = [];
for (const f of FABRICAS) {
  if (!comoJson) console.log(`\n--- ${f.nome} ---`);
  for (let n = f.ate; n >= f.de; n -= 1) {
    const v = f.versao(n);
    const r = await testar(f, v);
    if (r.ok) {
      bons.push({ nome: f.nome, num: f.num, versao: v, audios: r.audios, extra: f.extra, ua: f.ua(v) });
      if (!comoJson) console.log(`  ${v.padEnd(24)} ${r.detalhe}  <<< SERVE`);
      // Achou a mais nova deste client: nao precisa testar as antigas.
      break;
    }
    if (!comoJson) console.log(`  ${v.padEnd(24)} ${r.detalhe}`);
  }
}

if (comoJson) {
  console.log(JSON.stringify({ quando: new Date().toISOString(), servem: bons }, null, 2));
} else {
  console.log("\n" + "=".repeat(74));
  console.log("RESULTADO");
  console.log("=".repeat(74));
  if (!bons.length) {
    console.log("  NENHUMA versao testada serve. O InnerTube pode ter fechado de vez.");
    console.log("  Isso e grave: significa que o YouTube Music nao entrega mais audio");
    console.log("  por este caminho. O SoundCloud e o Audius continuam funcionando.");
  } else {
    // Ordena por quantidade de audios: mais formatos = mais faixas resolvem.
    bons.sort((a, b) => b.audios - a.audios);
    for (const b of bons) console.log(`  ${b.nome.padEnd(14)} ${b.versao.padEnd(22)} ${b.audios} audios`);

    console.log("\n  Bloco pronto para src/youtube-music.mjs (troque a lista CLIENTS):");
    console.log("");
    console.log("  export const CLIENTS = [");
    for (const b of bons.slice(0, 3)) {
      console.log("    {");
      console.log(`      name: ${JSON.stringify(b.nome)},`);
      console.log(`      clientVersion: ${JSON.stringify(b.versao)},`);
      console.log(`      userAgent: ${JSON.stringify(b.ua)},`);
      console.log(`      context: ${JSON.stringify(b.extra)}`);
      console.log("    },");
    }
    console.log("  ];");
    console.log("");
    console.log("  Depois de trocar: npm test && node canario-innertube.mjs");
  }
  console.log("=".repeat(74));
}
