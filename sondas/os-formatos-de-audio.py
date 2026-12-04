"""O `(7)` — *o YouTube serve MESMO um formato que vira `.m4a`?*

***O defeito medido:*** *a rota `/api/ytmusic-stream` responde **`audio/webm`**,
*e o arquivo sai **`.webm`** — *e o operador quer **`.mp3`**.*

***A causa, em `src/youtube-music.mjs` L363-369:***

    const audio = formats
      .filter((f) => f.mimeType.startsWith("audio/"))
      .sort((a, b) => Number(b.bitrate ?? 0) - Number(a.bitrate ?? 0));   // MAIOR bitrate
    const best = audio[0];

> ***"O opus (webm) tem bitrate MAIOR que o AAC (mp4), *logo ele ganha SEMPRE."***

***E a decisao A depende de uma coisa:*** *o `itag 140` (`audio/mp4`, AAC) **existe**
*neste video? *Se existir, *preferi-lo na hora de **baixar** da um `.m4a` **sem
transcodificar**.*

> ***"E o `#90` foi meu: inventei `resolveYouTubeStream`, e o nome e
> ***`resolveYouTubeAudio(videoId, signal)`*** — *lido na L245.*"***
"""
import os
import re
import subprocess

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SONDA = os.path.join(APP, "sondas", "_os-formatos.mjs")

# **Os videos: o do operador, e mais dois** - *para a resposta nao ser de um so.*
VIDEOS = ["o6bSuclgy5w", "kJQP7kiw5Fk", "60ItHLz5WEA"]

CODIGO = """
import { resolveYouTubeAudio } from "../src/youtube-music.mjs";

const VIDEOS = process.argv.slice(2);
console.log("");
for (const videoId of VIDEOS) {
  try {
    const r = await resolveYouTubeAudio(videoId);
    if (!r) { console.log(`  ${videoId}  ->  ** nao resolveu **`); continue; }
    console.log(`  ${videoId}  ->  ESCOLHEU itag ${r.itag}  ${r.mimeType}  ${Math.round((r.bitrate ?? 0) / 1000)} kbps`);
    // **E todo o resto do retorno, para eu ver se a lista vem.**
    const chaves = Object.keys(r).filter((k) => k !== "url" && k !== "userAgent");
    console.log(`       campos do retorno: ${chaves.join(", ")}`);
  } catch (e) {
    console.log(`  ${videoId}  ->  ** erro: ${String(e.message).slice(0, 90)} **`);
  }
}
"""

open(SONDA, "w", encoding="utf-8").write(CODIGO)

print("=" * 96)
print("  O `(7)` — QUAL FORMATO DE AUDIO A APP ESCOLHE, POR VIDEO")
print("=" * 96)

r = subprocess.run(["node", os.path.relpath(SONDA, APP), *VIDEOS],
                   cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
print(r.stdout or "", end="")
if r.returncode != 0:
    print("  ** o node falhou: " + (r.stderr or "")[:400] + " **")

os.remove(SONDA)

print()
print("  --- e a PROVA DIRETA, pela rota que esta de pe ---")
import urllib.request
for video in VIDEOS:
    try:
        req = urllib.request.Request(f"http://127.0.0.1:4173/api/ytmusic-stream?videoId={video}", method="HEAD")
        with urllib.request.urlopen(req, timeout=25) as resp:
            print(f"    {video}  ->  HTTP {resp.status}  content-type: ** {resp.headers.get('content-type')} **")
    except Exception as e:
        print(f"    {video}  ->  ** {str(e)[:70]} **")

print()
print("  --- PROVA NEGATIVA ---")
print("    - o retorno NAO expoe a lista de formatos: so o ESCOLHIDO")
print("    - logo isto prova QUAL ganha, e nao QUANTOS existem")
print("    - e se o `itag 140` estiver na lista e nunca ganhar, a decisao A e viavel")
