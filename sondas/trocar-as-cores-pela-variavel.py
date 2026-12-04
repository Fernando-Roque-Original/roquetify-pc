"""
TROCA AS CORES FIXAS PELAS VARIAVEIS DO TEMA — familia por familia.

Cada troca e uma afirmacao: "esta cor era, na verdade, este papel do tema".
E cada uma esta justificada por escrita.
"""
import io
import re
import sys

P = "styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()
original = s

# =========================================================================
# FAMILIA 1 — AS SUPERFICIES DO ESCURO, ESCRITAS A MAO
# =========================================================================
# **Estas sao as piores:** *um dialogo que fica `#181818` num tema claro e um
# *rectangulo preto sobre a pagina.*
FAMILIA_1 = [
    # **o `spotify-player` e o iframe** - *a superficie do player do Spotify.*
    ("#spotify-player, #spotify-player iframe { background: #121212; }",
     "#spotify-player, #spotify-player iframe { background: var(--base); }"),
    # **o `.source-divider`** - *uma linha: e o `--line`.*
    (".source-divider", None),   # tratado abaixo, por ser multi-linha
    # **os dialogos** - *sao superficies elevadas: o `--raised`.*
    (".source-dialog {\n", None),
]

TROCAS_SIMPLES = [
    # ---------------------------------------------------------------- FAMILIA 1
    ("background: #121212;", "background: var(--base);", "a superficie do player"),
    ("background: #181818;", "background: var(--raised);", "os dialogos e o palco"),
    ("background: #2a2a2a;", "background: var(--soft);", "os botoes de cabecalho"),
    ("background: #343434;", "background: var(--line);", "o divisor"),
    # ---------------------------------------------------------------- FAMILIA 2
    # **O BRANCO TRANSLUCIDO** - *e este e o que o operador VE: branco sobre branco.*
    ("color: rgb(255 255 255 / .7);", "color: var(--icone-fraco);", "os icones das ferramentas"),
    ("color: rgb(255 255 255 / .72);", "color: var(--texto-suave);", "o artista no mini-player"),
    ("background: rgb(255 255 255 / 0.08);", "background: var(--veu);", "o realce de um icone"),
    ("background: rgb(255 255 255 / .08);", "background: var(--veu);", "o realce de um icone"),
    ("background: rgb(255 255 255 / 0.04);", "background: var(--veu-suave);", "o fundo do tutorial"),
    ("border: 1px solid rgb(255 255 255 / 0.08);", "border: 1px solid var(--veu);", "a borda da previa"),
]

print("=" * 74)
print("  AS TROCAS, UMA POR UMA")
print("=" * 74)

feitas = 0
for antes, depois, motivo in TROCAS_SIMPLES:
    n = s.count(antes)
    if n == 0:
        print(f"  --  nao achei: {antes[:52]}")
        continue
    s = s.replace(antes, depois)
    feitas += n
    print(f"  ok  {n}x  {antes[:44]:46} -> {depois[:34]}")
    print(f"          ({motivo})")

# =========================================================================
# AS TROCAS MULTI-LINHA — as que o `replace` simples nao apanha
# =========================================================================
print()
print("  --- as multi-linha ---")
MULTI = [
    # **o `.source-divider`** - *o `background: #343434` numa regra propria*
    (r"(\.source-divider\s*\{[^}]*?background:\s*)#343434", r"\1var(--line)",
     "o divisor da fonte"),
    # **o `.source-dialog`** - *a superficie do dialogo*
    (r"(\.source-dialog\s*\{[^}]*?background:\s*)#181818", r"\1var(--raised)",
     "o dialogo das preferencias"),
]

for padrao, troca, motivo in MULTI:
    s2, n = re.subn(padrao, troca, s, flags=re.S)
    if n:
        s = s2
        feitas += n
        print(f"  ok  {n}x  {motivo}")
    else:
        print(f"  --  nao achei: {motivo}")

io.open(P, "w", encoding="utf-8", errors="replace").write(s)
print()
print(f"  ** {feitas} trocas feitas **")
print(f"  o ficheiro: {len(original)} -> {len(s)} bytes")
