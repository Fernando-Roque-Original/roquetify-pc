"""O `(7)` — *o CODIGO escolhe o `audio/mp4` quando lhe pedem para gravar?*

=============================================================================
O `#104` — *o servidor que esta de pe e ANTERIOR as minhas mudancas*
=============================================================================
***MEDIDO:***

    sem parametro (o que TOCA) ....... `content-type: ** audio/webm **`
    com `?formato=m4a` (o que GRAVA) . `content-type: ** audio/webm **`   <<< ainda o webm

> ### ***"E o Node nao recarrega sozinho: *o `4173` arrancou **antes** das
> ### mudancas — *logo eu estava a medir um processo **velho**."***
>
> ### ***"E reiniciar o `4173` e arrancar um processo que **nao e meu** — *e eu
> ### nao o faco sem ele pedir."***

=============================================================================
A MEDICAO LIMPA — *chamar a funcao, e nao o servidor*
=============================================================================
***`resolveYouTubeAudio(videoId, signal, preferirParaGravar)`** — *o terceiro
argumento e o interruptor.* *E esta sonda chama-o **duas vezes**, com `false` e
com `true`, *no MESMO video.*

> ***"Se o `itag` mudar de `251` para `140`, *o **codigo** esta certo — *e o que
> falta e so o processo reiniciar."***
"""
import os
import subprocess

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SONDA = os.path.join(APP, "sondas", "_o-formato-para-gravar.mjs")

CODIGO = """
import { resolveYouTubeAudio } from "../src/youtube-music.mjs";

const videoId = process.argv[2];

console.log("");
for (const [rotulo, gravar] of [["TOCAR  (preferirParaGravar: false)", false],
                                ["GRAVAR (preferirParaGravar: true) ", true]]) {
  try {
    const r = await resolveYouTubeAudio(videoId, undefined, gravar);
    if (!r) { console.log(`  ${rotulo} -> ** nao resolveu **`); continue; }
    const mime = String(r.mimeType).split(";")[0];
    const kb = Math.round((r.bitrate ?? 0) / 1000);
    const arquivo = mime === "audio/mp4" ? "** -> vira .m4a **"
                  : mime === "audio/webm" ? "-> vira .webm" : "";
    console.log(`  ${rotulo} -> itag ${String(r.itag).padEnd(4)} ${mime.padEnd(12)} ${String(kb).padStart(4)} kbps  ${arquivo}`);
  } catch (e) {
    console.log(`  ${rotulo} -> ** erro: ${String(e.message).slice(0, 70)} **`);
  }
}
"""

open(SONDA, "w", encoding="utf-8").write(CODIGO)

print("=" * 96, flush=True)
print("  O `(7)` — O QUE O CODIGO ESCOLHE, PARA TOCAR E PARA GRAVAR", flush=True)
print("=" * 96, flush=True)

for video in ("o6bSuclgy5w", "kJQP7kiw5Fk"):
    print(f"\n  === {video} ===", flush=True)
    r = subprocess.run(["node", os.path.relpath(SONDA, APP), video],
                       cwd=APP, capture_output=True, text=True, encoding="utf-8", errors="replace")
    print(r.stdout or "  (sem saida)", end="")
    if r.returncode != 0:
        print("  ** erro: " + (r.stderr or "")[:300] + " **")

os.remove(SONDA)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto chama a FUNCAO, e nao o servidor: prova o codigo, nao a rota a correr", flush=True)
print("    - e a rota a correr esta VELHA (o `4173` arrancou antes das mudancas)", flush=True)
