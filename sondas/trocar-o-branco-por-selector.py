"""
O `color: white` -> `var(--text)`, POR SELECTOR.

***E nao por numero de linha.*** *A versao anterior usou numeros, e as minhas
proprias trocas moveram as linhas — *so `1` de `35` acertou.*

> ***"Um numero de linha nao e um nome. E uma posicao, e as posicoes mudam."***
"""
import io
import re

P = "styles.css"

# =========================================================================
# A DECISAO, POR SELECTOR — e a identidade e o proprio selector
# =========================================================================
# **TROCAR**: pinta sobre `--base`, `--raised` ou `--highlight`: o tema manda.
TROCAR = [
    ".sidebar",
    ".secondary-button",
    ".text-button:hover",
    ".recent-chip",
    ".category-chip",
    ".load-more",
    '.library-view-switch button[aria-pressed="true"]',
    ".library-row-actions button:last-child:hover",
    ".player-dock",
    ".tools-panel",
    ".tools-linha select",
    '.icon-button:hover',
    '.icon-button[aria-pressed="true"]',
    ".player-source:hover",
    ".player-tools #player-source:hover",
    ".queue-item button:hover",
    ".eq-panel header button:hover",
    ".eq-panel .text-button:hover",
    ".lyrics-line.is-active",
    ".toast",
    ".track-more:hover",
    ".track-context-menu button",
    ".youtube-stage header button",
    ".spotify-stage header button",
    ".dialog-heading button",
    ".source-dialog input",
    "#appearance-custom-accent",
    '#cor-amostra[aria-pressed="true"]',
    ".cor-amostra",
]

# **FICA**: tem fundo proprio (imagem, gradiente, cor de marca) — o tema nao manda.
FICA = [
    ".home-hero",
    ".cover",
    ".collection-art",
    ".collection-hero-copy h1",
    ".collection-hero-copy p",
    ".track-context-menu",
    ".history-controls button",
]

print("=" * 78)
print("  O `color: white`, POR SELECTOR")
print("=" * 78)

trocadas = 0
for sel in TROCAR:
    # **Rele o ficheiro a cada passo** - *assim a posicao nunca se desloca.*
    s = io.open(P, encoding="utf-8", errors="replace").read()
    # **Acha a regra cujo selector CONTEM este** - *e nao so o que comeca por ele.*
    achou = False
    for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", s):
        bloco = " ".join(m.group(1).split())
        if sel not in bloco:
            continue
        corpo = m.group(2)
        if not re.search(r"color\s*:\s*(?:white|#fff\b|#ffffff)\s*;", corpo, re.I):
            continue
        novo = re.sub(r"color\s*:\s*(white|#fff\b|#ffffff)\s*;",
                      "color: var(--text);", corpo, flags=re.I)
        s = s[: m.start(2)] + novo + s[m.end(2):]
        io.open(P, "w", encoding="utf-8", errors="replace").write(s)
        linha = s[: m.start(1)].count("\n") + 1
        print(f"  ok  L{linha:<5} {bloco[:52]:54} -> var(--text)")
        trocadas += 1
        achou = True
        break
    if not achou:
        print(f"  --  nao achei `color: white` para: {sel}")

print()
print("  --- e o que FICA, e por que ---")
s = io.open(P, encoding="utf-8", errors="replace").read()
for sel in FICA:
    tem = any(sel in " ".join(m.group(1).split())
              and re.search(r"color\s*:\s*(?:white|#fff\b|#ffffff)\s*;", m.group(2), re.I)
              for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", s))
    print(f"    {sel[:44]:46} {'tem fundo proprio — fica' if tem else '(nao tem branco)'}")

print()
print(f"  ** {trocadas} trocadas **")
sobrou = len(re.findall(r"color\s*:\s*(?:white|#fff\b|#ffffff)\s*[;}]", s, re.I))
print(f"  e ficam ** {sobrou} ** `color: white`, para as superficies com fundo proprio.")
