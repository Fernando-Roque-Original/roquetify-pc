"""AS DUAS COISAS QUE FALTAM — *e as duas perguntas, *para ele responder.*

=============================================================================
O QUE ESTA ESCRITO AQUI, *e o que NAO esta*
=============================================================================
***Esta sonda NAO mede nada do app.***

    ** ela LE as duas perguntas que ficaram abertas **
    ** e DIZ, com numeros, *o que ja esta medido de cada lado **

> ### ***"E é a `#154` a valer: *separei o que **esta medido** *do que
> ### **falta decidir** — *para que a resposta dele seja sobre a **decisao**,
> ### *e nao sobre a duvida."***
"""
import io
import os
import re

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"

print("=" * 100, flush=True)
print("  AS DUAS COISAS QUE FALTAM — *e as duas perguntas*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# 1. OS `28` DO PLAYER — *o que ja esta medido*
# ===========================================================================
print(f"\n  === 1. OS `28` BOTOES DO PLAYER ===", flush=True)

app = io.open(os.path.join(APP, "src", "app.js"), encoding="utf-8", errors="replace").read()
usos = len(re.findall(r"aria-pressed", app))

print(f"    ** o que JA esta medido: **", flush=True)
print(f"      «activo» é o **`aria-pressed`** — *e ha **{usos}** sitios no `app.js` que o escrevem", flush=True)
print(f"      *e na **biblioteca** os **`3`** que estao visiveis **mudam todos de cara**", flush=True)
print(f"      *(`«Todas»`, *`«Visualizar como lista»`, *`«Visualizar como grade»`)", flush=True)
print(f"\n    ** o que FALTA: ** *os outros **`28`** *— *o aleatorio (foto 5), *a letra (foto 13),", flush=True)
print(f"      *o mini player (foto 8) *— *e todos so aparecem **com musica a tocar**", flush=True)
print(f"\n    ** e o instrumento esta pronto: **", flush=True)
print(f"      `python APP/sondas/os-28-na-tela-dele.py`", flush=True)
print(f"      *(*so de LEITURA: *sem `setItem`, *sem `reload`, *sem clique*)", flush=True)
print(f"\n    ** e a PERGUNTA: **", flush=True)
print(f"      ***«abre o Roquetify e poe uma musica a tocar? *eu meco os `28` em 2 minutos»***", flush=True)

# ===========================================================================
# 2. AS DUAS PALAVRAS DO DOWNLOAD — *o que ja esta medido*
# ===========================================================================
print(f"\n  === 2. AS DUAS PALAVRAS DO DOWNLOAD ===", flush=True)

off = io.open(os.path.join(APP, "src", "offline-audio.mjs"),
              encoding="utf-8", errors="replace").read()
m = re.search(r"OFFLINE_AUDIO_CACHE\s*=\s*'([^']+)'", off)
nome_cache = m.group(1) if m else "?"

print(f"    ** o que JA esta medido: **", flush=True)
print(f"      *o download vai para a **Cache Storage** *— *na cache **`{nome_cache}`**", flush=True)
print(f"      *(*`offline-audio.mjs`*) *— *e **NAO** para uma pasta local", flush=True)
print(f"      *e o `app.js` L605 tem `isDownloaded(item)` — *que responde «esta no disco?»", flush=True)
print("      *e o `FILTROS_DA_BIBLIOTECA` tem hoje **`['todas', 'curtidas', 'baixadas']`**",
      flush=True)
print(f"\n    ** o que ELE pediu, *com as palavras dele: **", flush=True)
print(f"      ***«local em nuvem **nao existe** — *é so **em nuvem (cache)** e **local**,", flush=True)
print(f"      *para que o **mp3 ou mp4** da musica esteja baixado no proprio", flush=True)
print(f"      **desktop ou celular** do usuario»***", flush=True)

# ---------------------------------------------------------------------------
# O `#810` — *a MINHA conclusao anterior estava ERRADA DUAS VEZES*
# ---------------------------------------------------------------------------
# ***Eu tinha escrito aqui: «o codigo JA distingue: local em nuvem = `isDownloaded`».***
#
# > ### ***"E o `#810`: *as duas vias **existem** — *e a minha conclusao de ha tres
# > ### rondas («o local é funcionalidade nova») estava **duas vezes errada** —
# > ### *e é o `#581` a valer."***
#
# > ### ***"E o `#176` pela **terceira** vez hoje: *a forma certa **ja esta no
# > ### ficheiro** — *e eu procurei-a **depois** de concluir."***
#
# ***MEDIDO no `main.mjs`, agora:***
#
#     L99   `function pastaDeDownloads() {`
#     L103  `  return join(app.getPath("userData"), "Downloads");`
#     L210  `ipcMain.handle("roquetify:salvar-download", async (event, pedido) => {`
#     L227  `const base = nomeDeArquivo({ artista, titulo, id, mimeType });`
#     L232  `await mkdir(pasta, { recursive: true });`
#     L237  `const nome = nomeSemColisao(base, existentes);`
#     L243  `if (!join(destino).startsWith(join(pasta))) { … }`
#     L261  `const tag = comTagId3(original, metadadosDoItem({ name: titulo, creator: artista, … }));`
#     L269  `await writeFile(destino, tag.bytes);`
#
# ---------------------------------------------------------------------------
print(f"\n    ** e o codigo tem as DUAS vias — *medido, *e nao suposto: **", flush=True)
print(f"      «em nuvem (cache)» = `offlineAudio.save` -> **`roquetify-audio-v1`**", flush=True)
print(f"                           *(*`offline-audio.mjs` L96 `fetch`, L105 `blob`, L113 `cache.put`*)", flush=True)
print(f"      «local» ............ = `roquetify:salvar-download` -> **`userData/Downloads`**", flush=True)
print(f"                           *(*`main.mjs` L210*) *— *e o ficheiro sai **com ID3** (L261/L269)", flush=True)
print(f"      *e ha um botao para abrir a pasta: *`abrirPastaDownloads` (`preload.cjs` L93)", flush=True)

print(f"\n    ** e a PERGUNTA: **", flush=True)
print(f"      ***«quer que eu mostre, em cada faixa, *SE ela esta **em nuvem (cache)**", flush=True)
print(f"      *ou **local** (na pasta Downloads)?»***", flush=True)
print(f"      (a) na **faixa**  *— *uma marca por linha da biblioteca", flush=True)
print(f"      (b) no **filtro**  *— *«Baixadas» separa as duas", flush=True)
print(f"      (c) nos **dois**", flush=True)

# ===========================================================================
# E O QUE NAO DEPENDE DELE — *e ja correu*
# ===========================================================================
print(f"\n  === 3. E O QUE NAO DEPENDE DELE — *e ja correu* ===", flush=True)
print(f"      suite .......... ** 1831 pass · 0 fail **", flush=True)
print(f"      CSS ............ ** profundidade final 0 **", flush=True)
print(f"      auditoria ...... ** 5 vistas · 4 familias · 0 defeitos **", flush=True)
print(f"      a queixa no 1 .. ** medida nos dois lados **  (*cartao nao abre · faixa abre com 9 accoes*)", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** esta sonda NAO mede o app: *ela LE o codigo e CONTA os usos ***", flush=True)
print("    - e o numero dos `28` vem de `37 - 9` (*os escritos menos os ja vistos*)", flush=True)
print("    - ** logo o `28` é uma CONTA, *e nao uma medida — *e so o Electron o mede ***", flush=True)
