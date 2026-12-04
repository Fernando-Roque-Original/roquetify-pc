"""A PROVA DOS GUARDAS DO CARTAO INCLINADO — *injeta o defeito, corre o teste, repoe.*

***Um teste que passa nao prova nada.*** *Estes tres guardam a **imagem 2** do
operador — *o cartao com a capa inclinada — *e cada um tem de REPROVAR quando o
defeito volta.*

> ***"E a prova e por ficheiro, e nao com `python -c`: *o `-c` ja rebentou duas
> vezes hoje com aspas e acentos."***
"""
import io
import os
import shutil
import subprocess

APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTE = os.path.join(APP, "styles.css")
GUARDA = os.path.join(APP, "..", "styles-guarda.css")
TESTE = "test/as-variaveis-do-tema.test.js"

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


def injeta(nome, de, para):
    if de not in ORIGINAL:
        print(f"    ** {nome}: nao achei o texto exato -> ** A PROVA NAO FOI FEITA **")
        return None
    io.open(FONTE, "w", encoding="utf-8").write(ORIGINAL.replace(de, para, 1))
    p, f = corre()
    shutil.copyfile(GUARDA, FONTE)
    return p, f


print("=" * 96, flush=True)
print("  A PROVA DOS GUARDAS DO CARTAO INCLINADO", flush=True)
print("=" * 96, flush=True)

p0, f0 = corre()
print(f"\n  com o codigo CERTO ...................... ** pass {p0} · fail {f0} **", flush=True)

# **1. Tira o giro** - *o defeito «a capa fica alinhada, e deixa de ser a imagem 2».*
r = injeta("1. sem giro",
           "--giro-da-capa: -6deg;",
           "--giro-da-capa: 0deg;")
if r:
    print(f"  1. com `--giro-da-capa: 0deg` ........... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **2. Tira os dois cantos de BAIXO** - *o defeito «metade da moldura desaparece».*
r = injeta("2. sem os cantos de baixo",
           "    inset 18px -18px 0 -17px var(--brand),\n    inset -18px -18px 0 -17px var(--brand);",
           "    transparent,\n    transparent;")
if r:
    print(f"  2. sem os dois cantos de BAIXO .......... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **3. Tira a capa que assenta** - *o defeito «o cartao deixa de acordar».*
r = injeta("3. a capa nao assenta",
           """  transform: rotate(0deg) scale(1.02);
}""",
           """  transform: rotate(var(--giro-da-capa));
}""")
if r:
    print(f"  3. a capa deixa de assentar ao rato ..... ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

# **4. Tira a guarda de movimento** - *o defeito «gira mesmo para quem pediu menos».*
r = injeta("4. sem guarda de movimento",
           "  .album-card .cover, .result-card .cover { transform: none; }",
           "  .album-card .cover, .result-card .cover { transform: rotate(-6deg); }")
if r:
    print(f"  4. sem a guarda de movimento ............ ** pass {r[0]} · fail {r[1]} **"
          + ("   <<< REPROVA" if r[1] else "   <<< ** NAO REPROVA **"), flush=True)

p1, f1 = corre()
print(f"\n  e no fim, reposto ....................... ** pass {p1} · fail {f1} **", flush=True)

if io.open(FONTE, encoding="utf-8").read() != ORIGINAL:
    print("\n  ** O FICHEIRO NAO FICOU IGUAL AO ORIGINAL — verificar! **", flush=True)
    raise SystemExit(1)
os.remove(GUARDA)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - isto le TEXTO do CSS: *nao prova que o cartao esta bonito*", flush=True)
print("    - e o print e que responde a isso — *e ele precisa do app aberto*", flush=True)
