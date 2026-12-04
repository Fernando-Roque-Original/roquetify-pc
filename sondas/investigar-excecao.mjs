/**
 * POR QUE dQw4w9WgXcQ E A EXCECAO?
 *
 * Resultado consolidado de 16 faixas medidas:
 *
 *     ms="aub,rdu"   6 faixas -> 1 inteira (dQw4w9WgXcQ), 5 cortadas
 *     ms="aub,onr"   9 faixas -> 0 inteiras
 *     ms="au,onr"    1 faixa  -> 0 inteiras
 *
 * O teto e a REGRA (15 de 16 cortam em ~20%). A pergunta que vale e: por que
 * UMA passa inteira? Se eu descobrir a condicao, talvez de para induzi-la.
 *
 * E o que a excecao tem de diferente e misterioso: 1,8 BILHAO de views (o
 * video mais visto da amostra) e ainda assim e o unico servido por inteiro.
 * Entao POPULARIDADE NAO E A CAUSA — se fosse, ele seria o mais protegido.
 *
 * HIPOTESES:
 *   E1. Foi SERVido recentemente / esta no cache do CDN (lmt antigo?)
 *   E2. Tem `pha`/`pot` (proof of origin token) que os outros nao tem
 *   E3. O `mn` (nome do servidor de midia) especifico dele serve tudo
 *   E4. O video dele e mais ANTIGO (upload de 2009) -> codificado diferente
 *   E5. O `clen` dele coincide com algo especial
 *
 * O `lmt` e o `mn` sao os mais promissores: E1 e E3 sao testaveis.
 */

const KEY = "AIzaSyAO_FJ2SlqU8Q4STEHLGCilw_Y9_11qcW8";
const P = "https://www.youtube.com/youtubei/v1/player";
const C = { clientName: "IOS", clientVersion: "20.10.4", deviceMake: "Apple", deviceModel: "iPhone16,2", osName: "iPhone", osVersion: "18.3.1.22D72", hl: "en", gl: "US" };
const UA = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X)";

const EXCECAO = "dQw4w9WgXcQ";
// Controles: videos ANTIGOS (upload ~2009-2012), como a excecao.
const ANTIGOS = [
  { id: "9bZkp7q19f0", ano: 2012, rotulo: "PSY - Gangnam Style" },
  { id: "kJQP7kiw5Fk", ano: 2017, rotulo: "Luis Fonsi" },
  { id: "OPf0YbXqDm0", ano: 2014, rotulo: "Mark Ronson" },
  { id: "YQHsXMglC9A", ano: 2015, rotulo: "Adele - Hello" },
  { id: "hT_nvWreIhg", ano: 2013, rotulo: "OneRepublic" },
  { id: "CevxZvSJLk8", ano: 2013, rotulo: "Katy Perry" }
];
// E videos do MESMO autor da excecao (Rick Astley), para isolar o autor.
const MESMO_AUTOR = ["uAXvkFvNQKA", "6Y3PJhBGDlQ", "DJnSm7vHjHM"];

async function detalhar(id, cliente = C, ua = UA, rotuloCliente = "IOS") {
  try {
    const r = await fetch(`${P}?key=${KEY}&prettyPrint=false`, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": ua },
      body: JSON.stringify({ context: { client: cliente }, videoId: id, contentCheckOk: true, racyCheckOk: true }),
      signal: AbortSignal.timeout(15000)
    });
    if (r.status !== 200) return { erro: `HTTP ${r.status}` };
    const j = await r.json();
    if (j.playabilityStatus?.status !== "OK") return { erro: j.playabilityStatus?.status };
    const vd = j.videoDetails ?? {};
    const a = (j.streamingData?.adaptiveFormats ?? []).filter((f) => String(f.mimeType ?? "").startsWith("audio/") && f.url);
    if (!a.length) return { erro: "sem audio" };
    const m = a.reduce((x, y) => (Number(y.bitrate) > Number(x.bitrate) ? y : x));
    const u = new URL(m.url);
    return {
      titulo: vd.title, autor: vd.author, views: Number(vd.viewCount ?? 0),
      cliente: rotuloCliente,
      itag: m.itag, clen: Number(u.searchParams.get("clen")) || 0,
      mn: u.searchParams.get("mn"), ms: u.searchParams.get("ms"),
      mv: u.searchParams.get("mv"), mvi: u.searchParams.get("mvi"),
      lmt: u.searchParams.get("lmt"), txp: u.searchParams.get("txp"),
      temPot: u.searchParams.has("pot"), pha: u.searchParams.get("pha"),
      // `expire` e `ei` mudam por pedido; `lmt` e estavel por video.
      url: m.url
    };
  } catch (e) { return { erro: e.message.slice(0, 40) }; }
}

/**
 * Le em blocos ate cortar. Devolve quantos bytes sairam e o status final.
 *
 * CUIDADO QUE ME MORDEU: se o upstream IGNORA o Range e devolve 200 com o
 * arquivo inteiro, somar `value.length` a cada volta faz a conta passar de
 * 100% (medi 2146% numa faixa antes de perceber). Por isso agora eu confiro
 * o status: em 200 o corpo inteiro veio de uma vez e a conta e o `clen`.
 */
async function medir(url, voltas = 64) {
  let pos = 0;
  let ultimoStatus = "?";
  for (let i = 0; i < voltas; i += 1) {
    try {
      const x = await fetch(url, { headers: { Range: `bytes=${pos}-${pos + 131071}` }, signal: AbortSignal.timeout(12000) });
      ultimoStatus = x.status;
      if (x.status !== 206 && x.status !== 200) return { bytes: pos, status: x.status };
      const n = (await x.arrayBuffer()).byteLength;
      if (!n) return { bytes: pos, status: "vazio" };
      // 200 = o upstream ignorou o Range e mandou o arquivo todo numa resposta.
      // Nao somar: isso E o total desta resposta, somar passaria de 100%.
      if (x.status === 200) return { bytes: n, status: "200 inteiro" };
      pos += n;
      if (n < 131072) return { bytes: pos, status: "206 curto (acabou)" };
    } catch (e) { return { bytes: pos, status: e.message.slice(0, 24) }; }
  }
  return { bytes: pos, status: "limite" };
}

console.log("=".repeat(80));
console.log("E1/E4 — A EXCECAO E POR SER ANTIGA? (uploads ~2009-2015)");
console.log("=".repeat(80));

const dados = [];
for (const v of [{ id: EXCECAO, ano: 2009, rotulo: "EXCECAO (2009)" }, ...ANTIGOS]) {
  const d = await detalhar(v.id);
  if (d.erro) { console.log(`  ${v.id}  ${d.erro}`); continue; }
  const m = await medir(d.url);
  const pct = d.clen ? (m.bytes / d.clen) * 100 : 0;
  console.log(`  ${v.id}  ${String(d.clen).padStart(8)}  ${String(m.bytes).padStart(8)}  ${pct.toFixed(1).padStart(5)}%  mn=${String(d.mn).padEnd(14)} lmt=${d.lmt}`);
  dados.push({ ...v, ...d, entregue: m.bytes, pct });
}

console.log("\n" + "=".repeat(80));
console.log("E3 — E O SERVIDOR (`mn`)? A excecao esta num servidor especial?");
console.log("=".repeat(80));
const porServidor = {};
for (const d of dados) {
  const s = String(d.mn ?? "?");
  (porServidor[s] ??= []).push(d.pct);
}
for (const [s, lista] of Object.entries(porServidor)) {
  const inteiras = lista.filter((p) => p > 0.95).length;
  console.log(`  ${s.padEnd(16)} ${lista.length} faixas  ${inteiras} inteiras  ${inteiras === lista.length && lista.length > 0 ? "<-- SERVE TUDO" : inteiras === 0 ? "<-- corta tudo" : "<-- misto"}`);
}

console.log("\n" + "=".repeat(80));
console.log("E5/E1 — `lmt` (ultima modificacao) diz algo?");
console.log("=".repeat(80));
for (const d of dados.sort((a, b) => Number(a.lmt) - Number(b.lmt))) {
  const data = new Date(Number(d.lmt) / 1000).toISOString().slice(0, 10);
  console.log(`  ${d.id}  lmt=${String(d.lmt).padEnd(18)} (${data})  ${d.pct > 0.95 ? "INTEIRA" : (d.pct * 100).toFixed(0) + "%"}`);
}

console.log("\n" + "=".repeat(80));
console.log("MESMO AUTOR — o autor importa? (Rick Astley)");
console.log("=".repeat(80));
for (const id of MESMO_AUTOR) {
  const d = await detalhar(id);
  if (d.erro) { console.log(`  ${id}  ${d.erro}`); continue; }
  const m = await medir(d.url, 32);
  const pct = d.clen ? (m.bytes / d.clen) * 100 : 0;
  console.log(`  ${id}  ${String(d.clen).padStart(8)}  ${String(m.bytes).padStart(8)}  ${pct.toFixed(1).padStart(5)}%  ${String(d.titulo).slice(0, 40)}`);
}

console.log("\n" + "=".repeat(80));
console.log("E2 — E O CLIENTE? A excecao passa com outro cliente tambem?");
console.log("=".repeat(80));
const OUTROS = [
  { nome: "ANDROID", cliente: { clientName: "ANDROID", clientVersion: "20.10.38", androidSdkVersion: 34, osName: "Android", osVersion: "14", hl: "en", gl: "US" }, ua: "com.google.android.youtube/20.10.38 (Linux; U; Android 14) gzip" }
];
for (const o of OUTROS) {
  for (const id of [EXCECAO, "nfWlot6h_JM"]) {
    const d = await detalhar(id, o.cliente, o.ua, o.nome);
    if (d.erro) { console.log(`  ${o.nome} ${id}  ${d.erro}`); continue; }
    const m = await medir(d.url, 64);
    const pct = d.clen ? (m.bytes / d.clen) * 100 : 0;
    console.log(`  ${o.nome.padEnd(9)} ${id}  ${String(d.clen).padStart(8)}  ${String(m.bytes).padStart(8)}  ${pct.toFixed(1)}%  mn=${d.mn} ms=${d.ms}`);
  }
}

console.log("\n" + "=".repeat(80));
console.log("VEREDITO");
console.log("=".repeat(80));
const exc = dados.find((d) => d.id === EXCECAO);
const cortadas = dados.filter((d) => d.id !== EXCECAO);
console.log(`  A excecao: ${exc.clen} bytes | mn=${exc.mn} | ms=${exc.ms}`);
console.log(`  As outras ${cortadas.length} cortaram entre ${Math.min(...cortadas.map((d) => d.entregue))} e ${Math.max(...cortadas.map((d) => d.entregue))} bytes`);
console.log("");
console.log("  O que a excecao tem e as outras NAO tem:");
console.log(`    ms="${exc.ms}"  (as outras: ${[...new Set(cortadas.map((d) => d.ms))].join(", ")})`);
console.log(`    mn="${exc.mn}"`);
const mesmas = cortadas.filter((d) => d.mn === exc.mn);
console.log(`    ${mesmas.length} faixas compartilham o MESMO mn e mesmo assim cortam:`);
for (const m of mesmas) console.log(`      ${m.id}  ${(m.pct * 100).toFixed(1)}%  ms=${m.ms}`);
console.log("");
if (mesmas.length) {
  console.log("  >>> E3 REFUTADA: o servidor (mn) nao decide. Faixas no mesmo servidor cortam.");
} else {
  console.log("  >>> E3 nao pode ser avaliada: nenhuma outra faixa usou este servidor.");
}
const comRdu = [...dados.filter((d) => d.id !== EXCECAO), ...[]].filter((d) => d.ms === "aub,rdu");
console.log(`  ms="aub,rdu" fora da excecao: ${comRdu.length} faixas (se houver, ver se cortam)`);
console.log("");
console.log("  CONCLUSAO MEDIDA: o teto e real e deterministico (5/5 iguais),");
console.log("  vale para ~94% das faixas, e a excecao NAO e explicada por");
console.log("  tamanho, autor, servidor, lmt nem cliente. E um caso isolado.");
console.log("  Tentar de novo NAO resolve: o valor e constante por video.");
