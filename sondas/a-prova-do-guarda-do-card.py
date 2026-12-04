"""A PROVA DO GUARDA DO CARD — *injeta o defeito, corre o teste, repoe.*

***E ele existe porque a primeira tentativa **nao correu**: o `python -c` rebentou
com `SyntaxError` (aspas e acentos), *e eu quase concluí que o teste 1 nao
reprovava — quando ele **nao tinha sido posto a prova**.*

> ***"E e o `#70` outra vez: *medir mal e concluir depressa."***
"""
import io
import os
import shutil
import subprocess
import sys

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(APP, "styles.css")
GUARDA = os.path.join(APP, "..", "styles-guarda-do-card.css")
TESTE = "test/os-botoes-do-card.test.js"

ORIGINAL = io.open(CSS, encoding="utf-8").read()
shutil.copyfile(CSS, GUARDA)


def corre_o_teste():
    r = subprocess.run(["node", "--test", TESTE], cwd=APP, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    passou = falhou = 0
    for linha in (r.stdout or "").splitlines():
        if linha.strip().startswith("\u2139 pass"):
            passou = int(linha.split()[-1])
        if linha.strip().startswith("\u2139 fail"):
            falhou = int(linha.split()[-1])
    return passou, falhou


def injeta(nome, de, para):
    if de not in ORIGINAL:
        print(f"    ** {nome}: nao achei o texto exato -> ** A PROVA NAO FOI FEITA **")
        return None
    io.open(CSS, "w", encoding="utf-8").write(ORIGINAL.replace(de, para))
    p, f = corre_o_teste()
    shutil.copyfile(GUARDA, CSS)
    return p, f


print("=" * 96, flush=True)
print("  A PROVA DO GUARDA DO CARD — tres defeitos, e o teste de cada um", flush=True)
print("=" * 96, flush=True)

p0, f0 = corre_o_teste()
print(f"\n  o teste, com o codigo CERTO ............ ** pass {p0} · fail {f0} **", flush=True)

# **1. O `flex: 1` sem `nowrap`** - *o defeito da quebra.*
r = injeta(
    "1. o `flex: 1` sem `nowrap`",
    ".library-list.is-grid .library-row-actions button { flex: 0 1 auto; padding-inline: 8px; min-height: 42px; white-space: nowrap; }",
    ".library-list.is-grid .library-row-actions button { flex: 1; padding-inline: 8px; min-height: 42px; }",
)
if r:
    print(f"\n  1. com o `flex: 1` e sem `nowrap` ...... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< ** REPROVA **" if r[1] else "   <<< ** NAO REPROVA, e o teste e fraco **"), flush=True)

# **2. A classe inventada.**
r = injeta(
    "2. a classe inventada",
    ".library-list.is-grid .library-row-actions .track-more",
    ".library-list.is-grid .library-row-actions .icon-button",
)
if r:
    print(f"  2. com a classe `icon-button` .......... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< ** REPROVA **" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **3. O `min-height` sozinho, sem `height`** - *o defeito do `⋯` mais baixo.*
r = injeta(
    "3. o `min-height` sem `height`",
    ".library-list.is-grid .library-row-actions .track-more { flex: none; width: 42px; height: 42px; min-height: 42px; padding: 0; }",
    ".library-list.is-grid .library-row-actions .track-more { flex: none; width: 42px; min-height: 42px; padding: 0; }",
)
if r:
    print(f"  3. com `min-height` e sem `height` ..... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< ** REPROVA **" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

p1, f1 = corre_o_teste()
print(f"\n  e no fim, reposto ...................... ** pass {p1} · fail {f1} **", flush=True)

if io.open(CSS, encoding="utf-8").read() != ORIGINAL:
    print("\n  ** O FICHEIRO NAO FICOU IGUAL AO ORIGINAL — verificar! **", flush=True)
    sys.exit(1)
os.remove(GUARDA)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - o `node --test` nao corre um browser: ele le o CSS, e nao conta caixas de linha", flush=True)
print("    - logo estes guardas fixam a REGRA, e nao o resultado medido na tela", flush=True)
