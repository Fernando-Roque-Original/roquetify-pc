"""A `L3038` PARA FORA DO `@media` — a ultima regra presa.

***MEDIDO em 22/10/2026:***

    L2954  @media (max-width: 760px) {    <<< abre
    L3038  `  body:not(.is-mini-player) .timeline { … 50px … }`   profundidade ** 1 **
           ^^ ** 2 espacos de indentacao - o aviso **

> ***"E o `edit` que eu fiz ha tres rondas pos a regra no sitio da ancora — *e a
> ancora vivia dentro do `@media`."***

***Este script tira-a de la, e poe-a no fim do ficheiro, ao lado do bloco do `(2)`.***
"""
import io

P = r"C:\Users\ferna\Desktop\03 - Projetos e Código\Roquetify\APP\styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()
linhas = s.split("\n")


def profundidade(ate_linha):
    prof = 0
    dentro = False
    for linha in linhas[:ate_linha - 1]:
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


# **A regra, pelo texto unico: os `50px minmax`.**
alvo = next((n for n, l in enumerate(linhas, 1) if "50px minmax" in l), None)
print(f"  a regra dos 50px esta na ** L{alvo} **, profundidade ** {profundidade(alvo)} **")

if not alvo:
    print("  ** nao achei; NAO MEXO")
    raise SystemExit(1)

# **O comentario dela comeca algumas linhas acima — recuo ate ao `/*`.**
ini = alvo
while ini > 1 and "/*" not in linhas[ini - 1]:
    ini -= 1
print(f"  e o comentario dela comeca na ** L{ini} **, profundidade {profundidade(ini)}")

if profundidade(alvo) == 0:
    print("\n  ** ja esta em profundidade 0; nada a fazer")
    raise SystemExit(0)

if profundidade(alvo) > 1:
    print(f"\n  ** profundidade {profundidade(alvo)} — mais fundo do que eu esperava. NAO MEXO.")
    raise SystemExit(1)

# **Tiro o bloco (comentario + regra).**
bloco = linhas[ini - 1:alvo]
print(f"\n  o bloco a mover: ** {len(bloco)} linhas **")
semBloco = linhas[:ini - 1] + linhas[alvo:]
print(f"  e o ficheiro passa de {len(linhas)} para {len(semBloco)} linhas")

nota = [
    "",
    "/* ===========================================================================",
    " * O `(2)` — AS COLUNAS DO TEMPO, tambem FORA do `@media`",
    " * ===========================================================================",
    " * ***Esta regra foi escrita com o `edit`, e a ancora vivia DENTRO do",
    " * `@media (max-width: 760px)` que abre na L2954 — *logo ela nunca corria numa",
    " * janela de 1920.***",
    " *",
    " *     a indentacao de ** 2 espacos ** era o aviso, e eu copiei-a",
    " *",
    " * > ### ***\"Antes de usar um sitio como ancora, MEDE A PROFUNDIDADE DELE.***",
    " * >",
    " * > ***\"Foi o defeito `#2` do dia — *o `botao` do `criarVitrine`, o `async` orfao,",
    " * > o bloco da barra, e agora este: *sempre a mesma forma.\"***",
    " * ======================================================================== */",
]
novo = "\n".join(semBloco + nota) + "\n" + "\n".join(bloco).lstrip() + "\n"
io.open(P, "w", encoding="utf-8", errors="replace").write(novo)
print("  ok: a regra saiu do `@media` e foi para o fim")

# =========================================================================
# A VERIFICACAO
# =========================================================================
t = io.open(P, encoding="utf-8", errors="replace").read().split("\n")
for etiqueta, agulha in (("os 50px", "50px minmax"),
                         ("a faixa (track)", "slider-runnable-track"),
                         ("o polegar (thumb)", "slider-thumb"),
                         ("o appearance", "appearance: none"),
                         ("o foco", "focus-visible::-webkit-slider-runnable-track")):
    n = next((k for k, l in enumerate(t, 1) if agulha in l), None)
    print(f"    {etiqueta:20} L{n}  profundidade {profundidade(n) if n else '?'}")

# **E as regras que devem FICAR dentro do @media.**
for etiqueta, agulha in (("o height 28px (telefone)", "height: 28px; margin: 0; touch-action: pan-y;")):
    n = next((k for k, l in enumerate(t, 1) if agulha in l), None)
    print(f"    {etiqueta:20} L{n}  profundidade {profundidade(n) if n else '?'}  <- DEVE ser 1")

prof = 0
dentro = False
for linha in t:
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
print(f"\n  e a profundidade FINAL do ficheiro: ** {prof} **")
