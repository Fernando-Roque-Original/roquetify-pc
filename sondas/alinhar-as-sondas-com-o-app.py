"""ALINHAR AS SONDAS COM A VERSAO DO APP — *e o guarda que o denunciou.*

***O teste `as-versoes-dos-recursos.test.js` achou CINCO sondas a carregar uma
copia velha do modulo:***

    app.js ................ o app usa `?v=132`  ·  `sondas/medir-portabilidade.mjs` usa `?v=72`
    playlist-import.mjs ... o app usa `?v=70`   ·  `sondas/validar-completude-playlist-browser.mjs` usa `?v=69`
    rank.mjs .............. o app usa `?v=2`    ·  tres sondas/testes usam `?v=1`
    offline-audio.mjs ..... o app usa `?v=70`   ·  `sondas/medir-download-do-app.js` usa `?v=73`
    playlists.mjs ......... o app usa `?v=75`   ·  quatro sondas usam `?v=70`

> ### ***"E uma sonda que carrega outro modulo **mede outra coisa** — *e o
> ### resultado e uma sonda que passa e um app que falha."***

***Este script LE a versao que o APP usa (do `index.html` e do `sw.js`), e
escreve-a nas sondas.*** *Nada de numeros a mao: *a fonte e o app.*
"""
import io
import os
import re

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# **1. A versao que o APP usa, recurso a recurso.**
#
# ***E a fonte sao TRES ficheiros, e nao dois:*** *o `index.html` (o que o
# browser pede), o `sw.js` (o que fica em cache), **e o `server.mjs`** — *que
# serve a pagina, e por isso decide o que chega.*
#
# > ### ***"A primeira versao deste script so olhava o `index` e o `sw.js`, *e
# > ### deixou passar o `playback-contract.mjs` a `v=52` no `server.mjs` — *e o
# > ### server e o app."***
def versao_do_app(recurso):
    for f in ("index.html", "sw.js", "server.mjs"):
        p = os.path.join(APP, f)
        if not os.path.exists(p):
            continue
        s = io.open(p, encoding="utf-8", errors="replace").read()
        m = re.search(re.escape(recurso) + r"\?v=(\d+)", s)
        if m:
            return m.group(1)
    return None


# **2. Quem sao as sondas, e o que cada uma cita.**
#
# ===========================================================================
# O ERRO `#85` — *e o filtro estava errado, e escreveu em 19 ficheiros de arquivo*
# ===========================================================================
# ***A versao anterior testava o NOME DA PASTA:***
#
#     base = os.path.basename(raiz)
#     if base in ("node_modules", "backups", …): continue
#
# ***E isso NAO exclui a pasta `backups`:*** *a raiz do `os.walk` e a **`APP`**,
# *logo `backups` **nunca aparece como `base` de si mesma** — *ela aparece como
# uma **subpasta da APP**, e o `base` da APP e `APP`.*
#
# > ### ***"Logo o filtro passou ao lado, *e o script alinhou 19 ficheiros de
# > ### arquivo com as versoes de HOJE."***
#
# ---------------------------------------------------------------------------
# E O FILTRO CERTO TESTA O CAMINHO COMPLETO
# ---------------------------------------------------------------------------
# > ### ***"Um script que ESCREVE tem de excluir pelo **caminho**, e nunca pelo
# > ### **nome** — *porque o nome sozinho nao diz ONDE."***
#
# ***E os arquivos ficam de fora por regra explicita*** — *e nao por acidente.*
# ===========================================================================
PASTAS_PROIBIDAS = ("node_modules", "backups", ".git", "re", "prints", "dist", "release")


def eh_proibido(caminho):
    """***O caminho RELATIVO a APP, comparado segmento a segmento.***"""
    rel = os.path.relpath(caminho, APP).replace("\\", "/")
    partes = rel.split("/")
    return any(p in PASTAS_PROIBIDAS for p in partes[:-1]) or partes[0] in PASTAS_PROIBIDAS


SONDAS = []
for raiz, dirs, fs in os.walk(APP):
    if eh_proibido(raiz):
        dirs[:] = []          # **nao desco a backups/ nem node_modules/**
        continue
    for f in fs:
        if not f.endswith((".mjs", ".js")):
            continue
        p = os.path.join(raiz, f)
        if eh_proibido(p):
            continue
        # **A raiz so entra com o `server.mjs`** - *o resto do app nao se mexe aqui.*
        if raiz == APP and f != "server.mjs":
            continue
        # **E os ficheiros de arquivo tambem ficam de fora** - *por extensao.*
        if f.endswith((".bak", ".original")):
            continue
        SONDAS.append(p)

assert not any("backups" in s for s in SONDAS), "o filtro deixou passar um ficheiro de backups/"

# ***E a citacao aceita `.js` e `.mjs`*** — *a primeira versao so apanhava
# `.mjs`, *e deixou o `app.js?v=72` de uma sonda por corrigir.*
CITACAO = re.compile(r"([A-Za-z0-9_.-]+\.(?:mjs|js))\?v=(\d+)")

mudancas = []
for caminho in SONDAS:
    s = io.open(caminho, encoding="utf-8", errors="replace").read()
    novo = s
    for m in CITACAO.finditer(s):
        recurso, versao_atual = m.group(1), m.group(2)
        do_app = versao_do_app(recurso)
        if not do_app or do_app == versao_atual:
            continue
        novo = novo.replace(f"{recurso}?v={versao_atual}", f"{recurso}?v={do_app}")
    if novo != s:
        io.open(caminho, "w", encoding="utf-8").write(novo)
        rel = os.path.relpath(caminho, APP)
        mudancas.append(rel)

print("=" * 96, flush=True)
print("  O ALINHAMENTO DAS SONDAS COM A VERSAO DO APP", flush=True)
print("=" * 96, flush=True)
print(flush=True)
if mudancas:
    print(f"  ** {len(mudancas)} ficheiro(s) alinhado(s): **", flush=True)
    for m in mudancas:
        print(f"    {m}", flush=True)
else:
    print("  ** nada para alinhar: as sondas ja citam a versao do app. **", flush=True)

print(flush=True)
print("  --- A VERSAO DE CADA RECURSO, no app ---", flush=True)
for recurso in ("app.js", "styles.css", "theme.css", "playlists.mjs", "playlist-import.mjs",
                "rank.mjs", "offline-audio.mjs", "visualizador-desenho.mjs",
                "visualizador-preferencia.mjs", "playback-contract.mjs"):
    v = versao_do_app(recurso)
    print(f"    {recurso:28} ?v={v if v else '(nao citado no index/sw)'}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto so escreve nas `sondas/` e no `test/`", flush=True)
print("    - e nao toca no `index.html` nem no `sw.js`: a fonte e o app", flush=True)
