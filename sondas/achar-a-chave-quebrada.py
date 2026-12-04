"""ONDE A CHAVE SOBROU - o estrago no styles.css, medido linha por linha.

O QUE ACONTECEU
=============================================================================
O meu consolidador de CSS removia blocos `body.is-mini-player` por regex
`^([^{}\\n]*?)\\{([^}]*)\\}`. **Essa regex casa regras DENTRO de `@media` sem saber
que elas estao la** - *e ao remover o corpo, deixou a chave do `@media` aberta.*

    chaves: abre=633  fecha=632  balanceado=False
    tamanho: 122.149 bytes (era 120.713 - eu ADICIONEI 1.436)

**Uma chave orfa, e nenhum backup recente:** *os `.bak` sao de 15 e 16/10 (36 KB),
e o arquivo tem 122 KB.*

O QUE ESTA SONDA FAZ
=============================================================================
1. **percorre o CSS contando o aninhamento**, caractere por caractere, respeitando
   strings e comentarios;
2. **diz a linha exata** onde a contagem fica negativa, ou onde termina positiva;
3. **mostra o contexto** - as 6 linhas em volta - *para eu ver o bloco que ficou
   aberto.*

**Ela nao conserta: ela LOCALIZA.** *Consertar sem localizar e o que eu fiz, e deu
nisto.*
"""

import io
import os
import re
import sys

APP = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP"
CSS = os.path.join(APP, "styles.css")


def main():
    s = io.open(CSS, encoding="utf-8", errors="replace").read()

    print("=" * 78)
    print("  ONDE A CHAVE SOBROU - o estrago no styles.css")
    print("=" * 78)
    print()
    print(f"  o arquivo: {len(s)} bytes, {s.count(chr(10))} linhas")
    print()

    # -----------------------------------------------------------------------
    # 1. O PERCURSO, respeitando comentario e string
    # -----------------------------------------------------------------------
    prof = 0
    linha = 1
    aberturas = []      # (profundidade, linha, o texto do seletor)
    problemas = []
    i = 0
    n = len(s)
    inicio_seletor = 0

    while i < n:
        c = s[i]

        # comentario
        if c == "/" and i + 1 < n and s[i + 1] == "*":
            fim = s.find("*/", i + 2)
            if fim < 0:
                problemas.append(("comentario sem fim", linha))
                break
            linha += s[i:fim].count("\n")
            i = fim + 2
            continue

        # string
        if c in "\"'":
            aspas = c
            j = i + 1
            while j < n and s[j] != aspas:
                if s[j] == "\\":
                    j += 1
                j += 1
            linha += s[i:j].count("\n")
            i = j + 1
            continue

        if c == "\n":
            linha += 1
        elif c == "{":
            texto = s[inicio_seletor:i].strip().replace("\n", " ")
            aberturas.append((prof, linha, texto[-70:]))
            prof += 1
        elif c == "}":
            prof -= 1
            if prof < 0:
                problemas.append((f"chave de FECHAR a mais (profundidade {prof})", linha))
                prof = 0
            if aberturas:
                aberturas.pop()
            inicio_seletor = i + 1
        i += 1

    print("  --- 1. o BALANCO ---")
    print(f"    profundidade final ......... {prof}   {'OK' if prof == 0 else '<<< SOBROU ABERTO'}")
    print(f"    blocos ainda abertos ....... {len(aberturas)}")
    for p, ln, txt in aberturas[:8]:
        prefixo = "@media" if txt.strip().startswith("@media") else ""
        print(f"      prof {p}  linha {ln}  {prefixo} {txt.strip()[:60]!r}")
    print()

    if problemas:
        print("  --- 2. os PROBLEMAS ---")
        for msg, ln in problemas[:6]:
            print(f"    linha {ln}: {msg}")
        print()

    # -----------------------------------------------------------------------
    # 2. O CONTEXTO, em volta do bloco que ficou aberto
    # -----------------------------------------------------------------------
    linhas = s.split("\n")
    if aberturas:
        alvo = aberturas[-1][1]
        print(f"  --- 3. o CONTEXTO, em volta da linha {alvo} ---")
        for k in range(max(0, alvo - 5), min(len(linhas), alvo + 14)):
            marca = ">>>" if k + 1 == alvo else "   "
            print(f"    {marca} {k+1:>5}  {linhas[k][:96]}")
        print()

    # -----------------------------------------------------------------------
    # 3. E o que ficou no FIM do arquivo
    # -----------------------------------------------------------------------
    print("  --- 4. as ULTIMAS 12 linhas ---")
    for k in range(max(0, len(linhas) - 12), len(linhas)):
        print(f"        {k+1:>5}  {linhas[k][:96]}")
    print()

    print("=" * 78)
    if prof != 0 or problemas:
        print(">>> O ARQUIVO ESTA QUEBRADO, e o reparo e onde a contagem sobra.")
        print("    **E o reparo tem de ser CONFERIDO no navegador** - *o melhor")
        print("    validador de CSS que existe: ele descarta em silencio o que nao")
        print("    entende, e a tela mostra.*")
        return 1
    print(">>> O CSS esta balanceado.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
