"""CORRIGIR AS DUAS AFIRMACOES ERRADAS no cofre - em dois documentos meus.

O QUE O AGENTE INDEPENDENTE ENCONTROU
=============================================================================
**1. `As pecas que quebram ...:118`**

    | **o que entrega** | *um access token **sem Client ID**: a lista inteira
                          (**145 de 145**), letras, radio* |
                                                         ^^^^^^ ERRADO

**As letras do Roquetify vem do LRCLIB; o radio, do Radio Browser e do Deezer.**
*"Letras e radio" sao capacidades do token comprovadas no codigo do **SpotuFi**
(terceiro) — e nao uso do Roquetify.*

**2. `O mapa da documentacao ...:412`**

    "**o `totp`/`sp_dc` do Spotify** (*segredo **rotacionado**, de um **Gist da
     comunidade** — e este e o caso BOM: o codigo trata `HTTP 400` e
     `412 PersistedQueryNotFound` com a escada `hash atual → previous_hash →
     refresh`*)"
       ^^^^^^^ ERRADO   ^^^^^^^^^^ ERRADO  ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ ERRADO

**TRES coisas falsas numa frase:**
    o `sp_dc` ....... **nunca foi usado** (7 ocorrencias no projeto, ZERO no codigo)
    o Gist .......... **nao ha Gist** — o segredo esta **hardcoded**
    a escada ........ **e codigo Kotlin do SpotiFlac**, e nao existe no Roquetify

> ***E esta linha do mapa e uma copia da entrada `As pecas que quebram` — *que eu
> escrevi hoje, meia hora antes do agente apontar.***

**A PROVA NEGATIVA:** *depois de escrever, ele rele e confirma que as frases
erradas sairam — nos DOIS arquivos.*
"""

import io
import os
import sys

PECAS = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\ROQUEFITY\02 - Engenharia\As pecas que quebram - o que cada uma custa e como o app percebe - 2026-10-21.md"
MAPA = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\ROQUEFITY\00 - Inicio\Mapa da documentacao.md"

# ---------------------------------------------------------------------------
# 1. `As pecas que quebram` — a linha 118
# ---------------------------------------------------------------------------
P_ERRADO = "| **o que entrega** | *um access token **sem Client ID**: a lista inteira (**145 de 145**), letras, rádio* |"
P_CERTO = ('| **o que entrega** | *um access token **sem Client ID**: **a lista inteira** (**145 de 145**). '
           '**E só isso.*** ***CORRIGIDO 21/10:** eu escrevi "letras, rádio" — *e **as letras vêm do '
           'LRCLIB** e **o rádio do Radio Browser e do Deezer**, não do Spotify.* *"Letras e rádio" são '
           'capacidades do token comprovadas no código do **SpotuFi** (terceiro), e pertencem à seção '
           'do que ele PODERIA fazer — não ao que ele faz.* |')

# ---------------------------------------------------------------------------
# 2. `As pecas que quebram` — a secao do `totp` (a mesma frase, no corpo do doc)
# ---------------------------------------------------------------------------
P2_ERRADO = """| **o `totp`/`sp_dc` do Spotify** | *`sp_dc` **rotacionado**, vindo de um **Gist da comunidade*** | *o código trata `HTTP 400` e `412 PersistedQueryNotFound` com a escada `hash atual → previous_hash → refresh`* |"""

P2_CERTO = """| **o `totp` do Spotify** | ***o segredo está HARDCODED** — `,7/*F("rLJ2oxaKL^f+E1xvP@N`, versão **61**, tirado do JS público* | ***NÃO há escada.** `previous_hash`, `hashCandidates`, `isPersistedQueryNotFound` → **zero ocorrências no projeto** (medido). Um `412` cai direto para o embed — e o usuário perde 45 faixas* |"""


def trocar(caminho, pares, rotulo):
    if not os.path.exists(caminho):
        print(f"  ** {rotulo}: nao existe")
        return 0
    s = io.open(caminho, encoding="utf-8", errors="surrogateescape").read()
    n = 0
    for errado, certo in pares:
        if errado in s:
            s = s.replace(errado, certo, 1)
            n += 1
        else:
            print(f"    ({rotulo}) trecho nao encontrado")
    io.open(caminho, "w", encoding="utf-8", errors="surrogateescape").write(s)
    return n


def main():
    print("=" * 78)
    print("  CORRIGINDO AS DUAS AFIRMACOES ERRADAS NO COFRE")
    print("=" * 78)
    print()

    n1 = trocar(PECAS, [(P_ERRADO, P_CERTO), (P2_ERRADO, P2_CERTO)], "pecas")
    print(f"  As pecas que quebram: {n1} trecho(s)")
    print()

    # --- o mapa: a frase com o `sp_dc`, o Gist e a escada ---
    m = io.open(MAPA, encoding="utf-8", errors="surrogateescape").read()
    alvo = "**o `totp`/`sp_dc` do Spotify** (*segredo **rotacionado**, de um **Gist da comunidade** — e este é o caso BOM: o código trata `HTTP 400` e `412 PersistedQueryNotFound` com a escada `hash atual → previous_hash → refresh`*)"
    certo = ('**o `totp` do Spotify** (*o segredo está **HARDCODED** — `,7/*F("rLJ2oxaKL^f+E1xvP@N`, '
             'versão **61**, tirado do **JS público**; ***e NÃO há escada:*** *`previous_hash`, '
             '`hashCandidates`, `isPersistedQueryNotFound` → **zero ocorrências no projeto** (medido '
             'por busca). **Um `412` cai direto para o embed — e o usuário perde 45 faixas.*** '
             '***CORRIGIDO 21/10:** eu escrevi aqui `sp_dc`, Gist da comunidade e a escada do '
             '`previous_hash` — *e **as três estavam erradas**: o `sp_dc` nunca foi usado (7 '
             'ocorrências no projeto, ZERO no código), não há Gist, e a escada é **código Kotlin do '
             'SpotiFlac**.*)')
    if alvo in m:
        m = m.replace(alvo, certo, 1)
        io.open(MAPA, "w", encoding="utf-8", errors="surrogateescape").write(m)
        print("  mapa: 1 trecho trocado")
    else:
        print("  ** mapa: o trecho nao foi encontrado (talvez ja corrigido)")

    # --- a prova negativa ---
    print()
    print("  --- a prova negativa: as frases erradas sairam? ---")
    p = io.open(PECAS, encoding="utf-8", errors="surrogateescape").read()
    m2 = io.open(MAPA, encoding="utf-8", errors="surrogateescape").read()
    checagens = [
        ("pecas: 'letras, rádio' saiu", "letras, rádio* |" not in p),
        ("pecas: diz que as letras vem do LRCLIB", "LRCLIB" in p),
        ("mapa: o `sp_dc` como uso saiu", "`sp_dc` do Spotify** (*segredo" not in m2),
        ("mapa: diz que o segredo e hardcoded", "HARDCODED" in m2),
        ("mapa: diz que a escada nao existe", "zero ocorrências no projeto" in m2),
    ]
    for rotulo, ok in checagens:
        print(f"    {rotulo:42} {'OK' if ok else '** VERIFICAR'}")

    r = os.popen(f'python "C:\\Users\\ferna\\AppData\\Local\\Temp\\verlinks2.py"').read().strip()
    print()
    print("  " + r[:140])
    print("=" * 78)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
