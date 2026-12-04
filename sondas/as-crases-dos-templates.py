"""AS CRASES DENTRO DOS TEMPLATE LITERALS — a sonda que eu devia ter escrito ha muito.

***MEDIDO em 22/10/2026, e ja me apanhou QUATRO vezes:***

    out.push('  --- O BLOCO DA CAPA (o `now-playing`) ---');
                                        ^^^  SyntaxError

> ***"A regra esta escrita no comentario do topo do ficheiro — *e eu quebrei-a na
> linha seguinte a escreve-la."***

***Esta sonda conta as crases que vivem DENTRO de um template literal, e aponta-as.***
"""
import io
import os
import re
import sys


def crasesDentroDeTemplates(caminho):
    """Devolve as linhas cujas crases estao dentro de um template literal aberto."""
    linhas = io.open(caminho, encoding="utf-8", errors="replace").read().split("\n")
    dentro = False
    problemas = []
    for n, linha in enumerate(linhas, 1):
        # **Conta as crases da linha, e o escapado nao conta.**
        semEscapo = re.sub(r"\\`", "", linha)
        n_crases = semEscapo.count("`")
        if not dentro:
            if n_crases % 2 == 1:
                # **Abriu um template e nao fechou nesta linha: entra em modo.**
                dentro = True
            continue
        # **Estamos DENTRO de um template literal.**
        # *Uma crase aqui so e legitima se FECHAR o template (numero impar).*
        if n_crases == 0:
            continue
        if n_crases % 2 == 0:
            # **Par de crases dentro do template** - *e isto que parte o ficheiro.*
            problemas.append((n, linha.strip()))
        else:
            dentro = False
    return problemas


APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
total = 0
for raiz, _, fs in os.walk(os.path.join(APP, "sondas")):
    for f in fs:
        if not f.endswith(".mjs"):
            continue
        p = os.path.join(raiz, f)
        probs = crasesDentroDeTemplates(p)
        if probs:
            print(f"  ** {os.path.basename(p)}")
            for n, l in probs[:6]:
                print(f"       L{n}: {l[:96]}")
            total += len(probs)

print()
if total:
    print(f"  ** {total} crase(s) dentro de template literal — *o ficheiro NAO compila*")
    sys.exit(1)
print("  ** 0 crases dentro de template literals nos `.mjs` das sondas **  OK")
