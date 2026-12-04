"""TIRAR O MEU BLOCO DO `@media (max-width: 760px)` E PO-LO NO FIM.

***A CAUSA, medida em 22/10/2026:***

    L2954  @media (max-width: 760px) {     <<< abre, e engole tudo o que vem depois
    L3038  a minha regra dos 50px ......... profundidade ** 1 **
    L3149  o meu `appearance: none` ...... profundidade ** 2 **

    e a janela tem ** 1920 ** — *o `760px` nao a apanha, e o meu bloco nunca corre.*

> ***"Eu usei como ancora a linha `body:not(.is-mini-player) #player-progress`, que
> vivia DENTRO do `@media`. *E o `edit` escreveu as minhas 20 regras la dentro."***
>
> ***"E a indentacao de 2 espacos era o aviso, e eu copiei-a."***

***Este script:***
    1. acha o meu bloco (as regras que eu escrevi, pelo texto unico)
    2. verifica a profundidade delas
    3. tira-as de la
    4. e escreve-as no FIM do ficheiro, com profundidade 0
"""
import io
import re

P = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()
linhas = s.split("\n")


def profundidade(ate_linha):
    """A profundidade de chaves ANTES desta linha, sem contar comentarios."""
    prof = 0
    dentro = False
    for n, linha in enumerate(linhas[:ate_linha - 1], start=1):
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
        for ch in limpo:
            if ch == "{":
                prof += 1
            elif ch == "}":
                prof -= 1
    return prof


# =========================================================================
# 1. Onde comeca e acaba o MEU bloco?
# =========================================================================
# **O comentario que eu escrevi, e unico: «O `(2)` DO OPERADOR».**
# ***E o meu primeiro teste — `startswith("/*")` — FALHOU:*** *a linha comeca com
# `*`, e nao com `/*`; *o `/*` esta uma linha antes.*
# *Erro de instrumento `#7` desta ronda: procurei o padrao errado, e o `None` foi o resultado.*
ini = next((n for n, l in enumerate(linhas, 1) if "O `(2)` DO OPERADOR" in l), None)
if ini:
    # **E o `/*` esta logo acima.** *Recuo ate o apanhar.*
    while ini > 1 and "/*" not in linhas[ini - 1]:
        ini -= 1
print(f"  o meu comentario comeca na ** L{ini} **")

# **E o fim: a ultima regra minha.**
fim = next((n for n, l in enumerate(linhas, 1)
            if "player-progress:focus-visible::-webkit-slider-runnable-track" in l), None)
print(f"  e a ultima regra minha, o `focus-visible`, na ** L{fim} **")
if fim:
    # **O `}` dela esta na linha a seguir, ou na mesma.**
    for n in range(fim, fim + 4):
        if n <= len(linhas) and "}" in linhas[n - 1]:
            fim = n
            break
print(f"  logo o bloco vai da ** L{ini} ate a L{fim} **")

print("\n  e a profundidade de cada ponta:")
print(f"    L{ini} ........ {profundidade(ini)}")
print(f"    L{fim} ........ {profundidade(fim)}")

# =========================================================================
# 2. E o `#player-progress` do TELEMOVEL, que fica
# =========================================================================
# **A regra que ja existia (`height: 28px`) tem de FICAR dentro do @media.**
alvoTel = next((n for n, l in enumerate(linhas, 1)
                if "height: 28px; margin: 0; touch-action: pan-y;" in l), None)
print(f"\n  e a regra do TELEMOVEL (`height: 28px`) esta na ** L{alvoTel} **, "
      f"com profundidade {profundidade(alvoTel)}  <- ** esta FICA**")

# =========================================================================
# 3. A CORRECCAO — e a GUARDA que impede escrever a meio
# =========================================================================
# **Se eu nao achar as DUAS pontas, nao escrevo NADA.** *Foi o que aconteceu na
# primeira tentativa, e foi o melhor que podia ter acontecido: o ficheiro ficou intacto.*
if not (ini and fim):
    print("\n  ** nao achei as duas pontas do bloco; NAO MEXO no ficheiro.")
    raise SystemExit(1)
if not (0 < ini < fim <= len(linhas)):
    print(f"\n  ** as pontas estao trocadas (ini={ini}, fim={fim}); NAO MEXO.")
    raise SystemExit(1)
if fim - ini < 5:
    print(f"\n  ** o bloco tem so {fim - ini} linhas; parece pequeno demais. NAO MEXO.")
    raise SystemExit(1)

bloco = "\n".join(linhas[ini - 1:fim])
print(f"\n  o bloco tem ** {len(bloco.splitlines())} linhas ** e {len(bloco)} bytes")

# **Tiro-o de la.**
semBloco = linhas[:ini - 1] + linhas[fim:]
print(f"  e depois de o tirar, o ficheiro tem {len(semBloco)} linhas (era {len(linhas)})")

# **E ponho-o no FIM, com uma nota.**
nota = [
    "",
    "/* ===========================================================================",
    " * O `(2)` DO OPERADOR — a barra de duracao, FORA do `@media`",
    " * ===========================================================================",
    " * ***A primeira tentativa pos estas regras DENTRO do `@media (max-width: 760px)`***",
    " * - *porque a ancora que eu usei vivia la dentro.*",
    " *",
    " * **MEDIDO em 22/10/2026, no browser, com o `styles.css?v=180` a correr:**",
    " *",
    " *     o `appearance` ......... ** \"auto\" **   <<< a minha regra nao corria",
    " *     as colunas do tempo .... ** \"34px 336px 34px\" **",
    " *     a faixa ................ 16px / rgb(59,59,59)",
    " *",
    " * ***E a prova final:*** *o `cssRules` do `styles.css` tinha **703** regras, e o",
    " * browser lia o `@media` da L2954 como a ULTIMA — *tudo o que vinha depois caiu la dentro.*",
    " *",
    " * > ### ***\"A janela tem 1920px, e o `@media` e `max-width: 760px`: *as minhas 20",
    " * > ### regras nunca correram.***",
    " *",
    " * ---------------------------------------------------------------------------",
    " * E A LICAO, que vale para o projecto inteiro",
    " * ---------------------------------------------------------------------------",
    " * > ### ***\"Antes de usar um sitio como ancora, MEDE A PROFUNDIDADE DELE.***",
    " * >",
    " * > ***\"A indentacao de dois espacos era o aviso — *e eu copiei-a.\"***",
    " * ========================================================================= */",
    "",
]
novo = "\n".join(semBloco + nota) + bloco.replace("\n  ", "\n") + "\n"
io.open(P, "w", encoding="utf-8", errors="replace").write(novo)
print("  ok: o bloco saiu do `@media` e foi para o fim do ficheiro")

# =========================================================================
# 4. A VERIFICACAO
# =========================================================================
t = io.open(P, encoding="utf-8", errors="replace").read()
t2 = t.split("\n")
for etiqueta, agulha in (("os 50px", "50px minmax"),
                         ("o appearance", "appearance: none"),
                         ("o track", "slider-runnable-track"),
                         ("o thumb", "slider-thumb"),
                         ("o focus-visible", "focus-visible::-webkit-slider-runnable-track")):
    n = next((k for k, l in enumerate(t2, 1) if agulha in l), None)
    if n:
        print(f"    {etiqueta:16} L{n:<5} profundidade ** {profundidade(n)} **")
    else:
        print(f"    {etiqueta:16} ** desapareceu")

# **E a profundidade final.**
prof = 0
dentro = False
for linha in t2:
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
    for ch in limpo:
        if ch == "{":
            prof += 1
        elif ch == "}":
            prof -= 1
print(f"\n  e a profundidade FINAL do ficheiro: ** {prof} **  (tem de ser 0)")
