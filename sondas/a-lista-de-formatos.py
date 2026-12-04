"""O `(7)` — *a LISTA de formatos de audio, com o MESMO cliente do app.*

=============================================================================
O `#92` — *e a correccao e nao reescrever o que existe*
=============================================================================
***A primeira versao desta sonda deu `LOGIN_REQUIRED` e **zero formatos**, *e
imprimiu «tem audio/mp4? **NAO**» — *a partir de **zero dados**.*

***E ela foi escrita com valores INVENTADOS:***

    clientVersion: "1.02.20241113"    <<< o certo e ** "1.02" **
    deviceModel: "RealityDevice"      <<< o certo e ** "RealityDevice17,1" **
    osVersion: "1.3.0.0"              <<< o certo e ** "26.5.23O471" **
    ** e sem os cabecalhos `x-youtube-client-name: 101` nem `origin` **

> ### ***"E o `youtube-music.mjs` diz, na L209: *«sem isto o VISIONOS devolve
> ### LOGIN_REQUIRED»."***

=============================================================================
A CORRECCAO — *importar a lista, em vez de a copiar*
=============================================================================
***O modulo **exporta** o `CLIENTS` (L194).*** *Logo a sonda usa-o, *e deixa de
poder divergir dele.*

> ### ***"E e a regra dos quatro erros de nome/valor deste dia, na forma positiva:
> ### *nao copio o que LEMBRO — *importo o que EXISTE."***
"""
import os
import subprocess

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SONDA = os.path.join(APP, "sondas", "_a-lista-de-formatos.mjs")

CODIGO = """
import { CLIENTS, pegarVisitorData } from "../src/youtube-music.mjs";

const videoId = process.argv[2];

// **O `visitorData` de verdade** - *o VISIONOS exige-o, e sem ele da LOGIN_REQUIRED.*
let visitorData = null;
try { visitorData = await pegarVisitorData(); } catch { /* segue sem ele */ }

for (const client of CLIENTS) {
  // ***A guarda do proprio modulo:*** *quem exige `visitorData` nao roda sem ele.*
  if (client.exigirVisitorData && !visitorData) {
    console.log(`  ${client.name.padEnd(12)} ** sem visitorData — nao tento **`);
    continue;
  }

  const contexto = { ...(client.contextoEstatico ?? {}), ...(client.context ?? {}) };
  if (visitorData) contexto.visitorData = visitorData;

  const cabecalhos = { "content-type": "application/json", "accept-language": "en-US,en;q=0.9" };
  if (client.userAgent) cabecalhos["user-agent"] = client.userAgent;
  // **O numero do cliente TEM de bater com o nome** - *senao o servidor recusa.*
  if (client.clientNameNum) {
    cabecalhos["x-youtube-client-name"] = String(client.clientNameNum);
    cabecalhos["x-youtube-client-version"] = client.clientVersion;
    cabecalhos.origin = "https://music.youtube.com";
  }
  if (visitorData) cabecalhos["x-goog-visitor-id"] = visitorData;

  const corpo = {
    context: { client: { clientName: client.name, clientVersion: client.clientVersion,
                         hl: "en", gl: "US", ...contexto } },
    videoId, contentCheckOk: true, racyCheckOk: true,
  };

  try {
    const r = await fetch("https://www.youtube.com/youtubei/v1/player?prettyPrint=false", {
      method: "POST", headers: cabecalhos, body: JSON.stringify(corpo),
    });
    const d = await r.json();
    const status = d?.playabilityStatus?.status;
    const audio = (d?.streamingData?.adaptiveFormats ?? [])
      .filter((f) => String(f.mimeType ?? "").startsWith("audio/"));

    if (status !== "OK" || !audio.length) {
      console.log(`  ${client.name.padEnd(12)} status ** ${status} ** · ${audio.length} formato(s) de audio`);
      continue;
    }
    // **O maior bitrate primeiro** - *a mesma ordem que a app usa.*
    audio.sort((a, b) => Number(b.bitrate ?? 0) - Number(a.bitrate ?? 0));
    const itags = audio.map((f) => `${f.itag}/${String(f.mimeType).split(";")[0].replace("audio/", "")}`).join("  ");
    const temMp4 = audio.some((f) => String(f.mimeType).startsWith("audio/mp4"));
    console.log(`  ${client.name.padEnd(12)} status ** OK ** · ${audio.length} formatos · ** audio/mp4: ${temMp4 ? "SIM" : "NAO"} **`);
    console.log(`  ${"".padEnd(12)} ${itags}`);
  } catch (e) {
    console.log(`  ${client.name.padEnd(12)} ** erro: ${String(e.message).slice(0, 60)} **`);
  }
}
"""

open(SONDA, "w", encoding="utf-8").write(CODIGO)

print("=" * 100)
print("  O `(7)` — QUE FORMATOS CADA CLIENTE ENTREGA")
print("=" * 100)
print()

for video in ("o6bSuclgy5w", "kJQP7kiw5Fk"):
    print(f"  === {video} ===")
    r = subprocess.run(["node", os.path.relpath(SONDA, APP), video],
                       cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(r.stdout or "  (sem saida)", end="")
    if r.returncode != 0:
        print("  ** erro: " + (r.stderr or "")[:300] + " **")
    print()

os.remove(SONDA)

print("  --- PROVA NEGATIVA ---")
print("    - so os clientes com `status OK` contam: os outros dao zero formatos")
print("    - e isto usa os MESMOS clientes do app, importados do modulo")
