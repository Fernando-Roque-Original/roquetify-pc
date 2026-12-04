"""A CHAVE QUE TROCOU DE SITIO — profundidade linha a linha.

***MEDIDO em 22/10/2026, no browser:***

    o `styles.css?v=180` tem ** 703 ** regras
    e o browser le o `@media (max-width: 760px)` (indice 436) como a ULTIMA
    -> ** tudo o que vem depois caiu DENTRO dele **

> ***"A minha regra esta na L906 do ficheiro, e o `@media` que a engoliu esta na
> L436 — *logo uma chave fechou a MAIS, algures entre as duas."***

***E o `achar-a-chave-quebrada.py` deu `0` — porque ele mede o TOTAL.***
***O total pode estar certo com uma chave trocada de sitio.***

***Esta sonda mede a PROFUNDIDADE em cada linha, e mostra onde ela sai do previsto.***
"""
import io
import re

P = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()
linhas = s.split("\n")

prof = 0
eventos = []
dentroDeComentario = False

for n, linha in enumerate(linhas, start=1):
    # **Tiro os comentarios `/* ... */`, que podem ter chaves dentro.**
    limpo = ""
    i = 0
    while i < len(linha):
        if dentroDeComentario:
            j = linha.find("*/", i)
            if j < 0:
                i = len(linha)
                continue
            dentroDeComentario = False
            i = j + 2
            continue
        j = linha.find("/*", i)
        if j < 0:
            limpo += linha[i:]
            break
        limpo += linha[i:j]
        dentroDeComentario = True
        i = j + 2

    antes = prof
    for ch in limpo:
        if ch == "{":
            prof += 1
        elif ch == "}":
            prof -= 1
    if prof != antes:
        eventos.append((n, antes, prof, linha.strip()[:78]))

print("=" * 90)
print("  A PROFUNDIDADE DAS CHAVES, LINHA A LINHA")
print("=" * 90)
print(f"\n  a profundidade FINAL: ** {prof} **   (tem de ser 0)")

# =========================================================================
# **A pergunta certa: onde e que ela volta a 0 antes do fim?**
# =========================================================================
print("\n  as ultimas 14 mudancas de profundidade:")
for n, a, d, t in eventos[-14:]:
    seta = "ABRE" if d > a else "fecha"
    print(f"    L{n:<5} {a} -> {d}   {seta}   {t}")

# =========================================================================
# **E o que eu quero saber: onde esta a minha regra dos 50px?**
# =========================================================================
alvo = next((n for n, l in enumerate(linhas, 1) if "50px minmax" in l), None)
print(f"\n  e a minha regra dos 50px esta na ** L{alvo} **")

# **A profundidade NAQUELA linha.**
prof = 0
dentro = False
for n, linha in enumerate(linhas, start=1):
    limpo = ""
    i = 0
    while i < len(linha):
        if dentro:
            j = linha.find("*/", i)
            if j < 0:
                i = len(linha)
                continue
            dentro = False
            i = j + 2
            continue
        j = linha.find("/*", i)
        if j < 0:
            limpo += linha[i:]
            break
        limpo += linha[i:j]
        dentro = True
        i = j + 2
    if n == alvo:
        print(f"  ** e ela esta a profundidade ** {prof} ** "
              f"({'DENTRO de um bloco' if prof > 0 else 'fora de tudo'})")
        break
    for ch in limpo:
        if ch == "{":
            prof += 1
        elif ch == "}":
            prof -= 1

# =========================================================================
# **E o `#player-progress` novo.**
# =========================================================================
alvo2 = next((n for n, l in enumerate(linhas, 1) if "appearance: none" in l), None)
prof = 0
dentro = False
for n, linha in enumerate(linhas, start=1):
    limpo = ""
    i = 0
    while i < len(linha):
        if dentro:
            j = linha.find("*/", i)
            if j < 0:
                i = len(linha)
                continue
            dentro = False
            i = j + 2
            continue
        j = linha.find("/*", i)
        if j < 0:
            limpo += linha[i:]
            break
        limpo += linha[i:j]
        dentro = True
        i = j + 2
    if n == alvo2:
        print(f"  e o `appearance: none` (L{alvo2}) esta a profundidade ** {prof} **")
        break
    for ch in limpo:
        if ch == "{":
            prof += 1
        elif ch == "}":
            prof -= 1
