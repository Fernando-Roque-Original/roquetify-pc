/**
 * "Precondition check failed" nao e UA nem header (a Cassandra suspeitou dos
 * dois; o criterio que ela mesma deu provou o contrario: vem JSON com
 * error.code, e o erro nao muda ao tirar UA nem headers).
 *
 * Entao o problema esta no CORPO. Este script faz busca binaria nos campos
 * para achar qual faz o 400 aparecer — e qual faz sumir.
 *
 * Palpite informado pelo que ja sei: o InnerTube reconstruiu a validacao e
 * passou a exigir uma atestacao (PoToken / visitorData) ou o parametro
 * `params` que so o player oficial sabe montar. Se for isso, o 400 e
 * LEGITIMO e nao erro meu — o que muda a conclusao do H2.
 */

const VIDEO = "nfWlot6h_JM";
const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const API = "https://www.youtube.com/youtubei/v1/player";

async function tentar(rotulo, corpo, headers = {}) {
  try {
    const r = await fetch(`${API}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(20000)
    });
    const texto = await r.text();
    let resumo;
    if (r.status === 200) {
      let j = null; try { j = JSON.parse(texto); } catch {}
      const st = j?.playabilityStatus?.status ?? "?";
      const n = (j?.streamingData?.adaptiveFormats ?? []).length;
      resumo = `200 OK  playability=${st}  formatos=${n}`;
    } else {
      let msg = texto.replace(/\s+/g, " ").slice(0, 80);
      try { const j = JSON.parse(texto); msg = j.error?.message ?? msg; } catch {}
      resumo = `HTTP ${r.status}  ${msg}`;
    }
    console.log(`  ${rotulo.padEnd(46)} ${resumo}`);
    return r.status;
  } catch (e) {
    console.log(`  ${rotulo.padEnd(46)} erro de rede: ${e.message.slice(0, 50)}`);
    return 0;
  }
}

const IOS_BASE = {
  clientName: "IOS", clientVersion: "19.45.4",
  deviceMake: "Apple", deviceModel: "iPhone16,2",
  osName: "iPhone", osVersion: "18.1.0.22B83",
  hl: "en", gl: "US"
};
const UA_IOS = { "user-agent": "com.google.ios.youtube/19.45.4 (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)" };

console.log("=".repeat(72));
console.log("Busca binaria no CORPO — o que faz o 400 aparecer?");
console.log("=".repeat(72));

// Referencia: o conteudo minimo que o codigo do app usa hoje.
await tentar("minimo (so context + videoId)", { context: { client: IOS_BASE }, videoId: VIDEO }, UA_IOS);
await tentar("+ contentCheckOk", { context: { client: IOS_BASE }, videoId: VIDEO, contentCheckOk: true }, UA_IOS);
await tentar("+ racyCheckOk", { context: { client: IOS_BASE }, videoId: VIDEO, racyCheckOk: true }, UA_IOS);
await tentar("+ os dois checks (o que eu mandava)",
  { context: { client: IOS_BASE }, videoId: VIDEO, contentCheckOk: true, racyCheckOk: true }, UA_IOS);

console.log("\n--- e se faltar um campo do context? ---");
const semCampo = (campo) => {
  const c = { ...IOS_BASE };
  delete c[campo];
  return { context: { client: c }, videoId: VIDEO };
};
for (const campo of ["deviceMake", "deviceModel", "osName", "osVersion", "clientVersion", "gl", "hl"]) {
  await tentar(`sem ${campo}`, semCampo(campo), UA_IOS);
}

console.log("\n--- o que o cliente ANDROID_VR manda e o IOS nao? ---");
// ANDROID_VR responde 200. Qual a diferenca minima?
const VR = { clientName: "ANDROID_VR", clientVersion: "1.60.19", androidSdkVersion: 32, osName: "Android", osVersion: "12", hl: "en", gl: "US" };
await tentar("VR com o mesmo corpo do IOS",
  { context: { client: VR }, videoId: VIDEO, contentCheckOk: true, racyCheckOk: true },
  { "user-agent": "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12; GB) gzip" });

// E se for a versao do client IOS? Testa uma mais antiga e uma mais nova.
console.log("\n--- a versao do client IOS importa? ---");
for (const versao of ["19.45.4", "19.29.1", "18.49.3", "17.33.42", "20.10.4"]) {
  await tentar(`IOS clientVersion=${versao}`,
    { context: { client: { ...IOS_BASE, clientVersion: versao } }, videoId: VIDEO, contentCheckOk: true, racyCheckOk: true },
    { "user-agent": `com.google.ios.youtube/${versao} (iPhone16,2; U; CPU iOS 18_1_0 like Mac OS X)` });
}

console.log("\n--- e um video DIFERENTE? (talvez o problema seja este video) ---");
for (const vid of ["dQw4w9WgXcQ", "QU8wLdomMv0", "jfKfPfyJRdk"]) {
  await tentar(`IOS com video ${vid}`,
    { context: { client: IOS_BASE }, videoId: vid, contentCheckOk: true, racyCheckOk: true }, UA_IOS);
}

console.log("\n--- o client ANDROID com sdkVersion variando ---");
for (const sdk of [30, 31, 32, 33, 34, 35]) {
  await tentar(`ANDROID androidSdkVersion=${sdk}`,
    { context: { client: { clientName: "ANDROID", clientVersion: "19.44.38", androidSdkVersion: sdk, osName: "Android", osVersion: "14", hl: "en", gl: "US" } }, videoId: VIDEO, contentCheckOk: true, racyCheckOk: true },
    { "user-agent": "com.google.android.youtube/19.44.38 (Linux; U; Android 14) gzip" });
}

console.log("\n--- e o client WEB com os headers do site? ---");
await tentar("WEB com UA de navegador",
  { context: { client: { clientName: "WEB", clientVersion: "2.20241126.01.00", hl: "en", gl: "US" } }, videoId: VIDEO },
  { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36" });
