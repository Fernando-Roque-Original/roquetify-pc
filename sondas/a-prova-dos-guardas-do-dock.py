"""A PROVA DOS GUARDAS DO DOCK E DO MINI PLAYER — *o `(1)` e o `(5)`.*

***Um teste que passa nao prova nada.*** *Estes cinco guardam os defeitos que
**nao tinham teste** — *e cada um tem de REPROVAR quando o defeito volta.*

    `(1)` o tempo no dock ..... `.timeline` com `grid-column: 2`
    `(5)` a capa do mini player  `grid-template-columns: auto`

> ***"E aqui ha uma coisa a mais: *os dois primeiros testes que eu escrevi
> **reprovaram sozinhos**, *e estavam certos — *porque eu tinha **suposto** o
> `.transport` como grid (o `#100`) e **visto uma** regra de colunas (o `#101`)."***
"""
import io
import os
import shutil
import subprocess

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE = os.path.join(APP, "styles.css")
GUARDA = os.path.join(APP, "..", "styles-guarda-mini.css")
TESTE = "test/o-dock-e-o-mini-player.test.js"

ORIGINAL = io.open(FONTE, encoding="utf-8").read()
shutil.copyfile(FONTE, GUARDA)


def corre():
    r = subprocess.run(["node", "--test", TESTE], cwd=APP, capture_output=True, text=True,
                       encoding="utf-8", errors="replace")
    passou = falhou = 0
    for linha in (r.stdout or "").splitlines():
        t = linha.strip()
        if t.startswith("\u2139 pass"):
            passou = int(t.split()[-1])
        if t.startswith("\u2139 fail"):
            falhou = int(t.split()[-1])
    return passou, falhou


def injeta(nome, de, para, quantos=1):
    if de not in ORIGINAL:
        print(f"    ** {nome}: nao achei o texto exato -> ** A PROVA NAO FOI FEITA **")
        return None
    io.open(FONTE, "w", encoding="utf-8").write(ORIGINAL.replace(de, para, quantos))
    p, f = corre()
    shutil.copyfile(GUARDA, FONTE)
    return p, f


print("=" * 96, flush=True)
print("  A PROVA DOS GUARDAS DO DOCK E DO MINI PLAYER", flush=True)
print("=" * 96, flush=True)

p0, f0 = corre()
print(f"\n  com o codigo CERTO ...................... ** pass {p0} · fail {f0} **", flush=True)

# **1. O `(1)`: o `.timeline` volta a pedir a coluna 2** - *nas DUAS regras.*
r = injeta("1. o tempo na coluna 2",
           "body:not(.is-mini-player) .timeline { display: grid; grid-column: 1;",
           "body:not(.is-mini-player) .timeline { display: grid; grid-column: 2;")
if r:
    print(f"  1. o `.timeline` na coluna 2 (1 regra) .. ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **2. E nas DUAS** - *porque a correccao original precisou de dois `edit`.*
duas = ORIGINAL.replace(
    "body:not(.is-mini-player) .timeline { display: grid; grid-column: 1;",
    "body:not(.is-mini-player) .timeline { display: grid; grid-column: 2;")
io.open(FONTE, "w", encoding="utf-8").write(duas)
p2, f2 = corre()
shutil.copyfile(GUARDA, FONTE)
print(f"  2. o `.timeline` na coluna 2 (as duas) .. ** pass {p2} · fail {f2} **"
      + ("   <<< REPROVA" if f2 else "   <<< ** NAO REPROVA **"), flush=True)

# **3. O `(5)`: a coluna volta ao `auto`** - *mas na regra que **VENCE**.*
#
# ===========================================================================
# O `#103` — *a primeira injecção NAO reprovou, e a razao e a melhor licao do dia*
# ===========================================================================
# ***Eu troquei a `L4766` por `auto minmax(0, 1fr) 32px` — *e o teste continuou
# verde.***
#
# ***MEDIDO, com o `matchAll` do proprio teste:***
#
#     regras que casam a regex: ** 4 **
#        1. (sem columns)
#        2. `auto minmax(0, 1fr)`                 <<< o `auto` que eu conhecia
#        3. ** `68px minmax(0, 1fr) 32px` **      <<< a minha correccao
#        4. ** `68px minmax(0, 1fr)` **           <<< ** ESTA VENCE ** — e eu nao a vi
#
#     a que VENCE: `68px minmax(0, 1fr)` · casa `/68px/`: ** true **
#
# > ### ***"Logo o teste estava certo — *e a injecção atingiu uma regra que
# > ### **nao desenha**."***
#
# > ### ***"E a licao: *uma prova por injecção so vale se atingir **a regra que
# > ### vence**. *Injetar numa regra morta *e o mesmo que nao injetar."***
#
# ***E é a **quinta** vez hoje que «duas ocorrências, e eu vi uma» — *agora
# são **quatro**, e eu vi **duas**.*
#
# > ### ***"E a regra que ja estava escrita no cofre: *contar as classes antes
# > ### de escrever — *e **contar as regras** antes de injetar."***
# ===========================================================================
r = injeta("3. a coluna volta ao auto (a que VENCE)",
           "  grid-template-columns: 68px minmax(0, 1fr);\n  /* ===========",
           "  grid-template-columns: auto minmax(0, 1fr);\n  /* ===========")
if r:
    print(f"  3. a capa com coluna `auto` (a 4a) .... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **3-bis. E o mesmo defeito na regra ANTERIOR** - *para provar que a que vence e que conta.*
r = injeta("3-bis. o auto na regra que NAO vence",
           "body.is-mini-player .now-playing { grid-template-columns: 68px minmax(0, 1fr) 32px;",
           "body.is-mini-player .now-playing { grid-template-columns: auto minmax(0, 1fr) 32px;")
if r:
    print(f"  3-bis. o `auto` na 3a (nao vence) ..... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA — e e o CERTO **"), flush=True)

# **4. Tira a celula explicita da capa** - *e o `auto-placement` volta a decidir.*
r = injeta("4. sem celula explicita",
           "body.is-mini-player .now-playing #player-art {\n  grid-column: 1;\n  grid-row: 1;\n}",
           "body.is-mini-player .now-playing #player-art {\n  grid-column: auto;\n  grid-row: auto;\n}")
if r:
    print(f"  4. a capa sem celula explicita ........... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **5. Os dois botoes voltam a grelha** - *e passam a ocupar celulas.*
r = injeta("5. os botoes voltam",
           "body.is-mini-player .now-playing #player-add-playlist,\nbody.is-mini-player .now-playing #player-favorite {\n  display: none;\n}",
           "body.is-mini-player .now-playing #player-add-playlist,\nbody.is-mini-player .now-playing #player-favorite {\n  display: block;\n}")
if r:
    print(f"  5. os dois botoes de volta a grelha ..... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

p1, f1 = corre()
print(f"\n  e no fim, reposto ....................... ** pass {p1} · fail {f1} **", flush=True)

if io.open(FONTE, encoding="utf-8").read() != ORIGINAL:
    print("\n  ** O FICHEIRO NAO FICOU IGUAL AO ORIGINAL — verificar! **", flush=True)
    raise SystemExit(1)
os.remove(GUARDA)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto le TEXTO do CSS: nao prova que o tempo esta centrado no ecra", flush=True)
print("    - e os `(1)` e `(5)` ja foram MEDIDOS no vivo antes: 139px->0 e 17x17->68x109", flush=True)
