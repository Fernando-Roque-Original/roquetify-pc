"""
AS 106 CORES FIXAS — agrupadas por PAPEL, para se corrigirem por familia.

A pergunta: quais destas cores sao, na verdade, uma variavel do tema escritas a mao?
"""
import io
import re
from collections import defaultdict

s = io.open("styles.css", encoding="utf-8", errors="replace").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", "", s)

# **O que o tema JA define** - e o valor de cada um no `:root` (o tema Escuro).
raiz = re.search(r":root\s*\{([^}]*)\}", limpo)
vars_do_tema = {}
if raiz:
    for mm in re.finditer(r"--([a-z-]+)\s*:\s*([^;]+)", raiz.group(1)):
        vars_do_tema[mm.group(2).strip().lower().lstrip("#")] = "--" + mm.group(1)

print("=== O que o tema JA define (o `:root`, que e o tema Escuro) ===")
for valor, nome in vars_do_tema.items():
    print(f"    #{valor:8} = {nome}")

# **As superficies do Escuro** - e o que cada uma devia ser.
PAPEIS = {
    "121212": "--base       (o fundo)",
    "181818": "--raised     (as superficies)",
    "242424": "--highlight  (o realce)",
    "2a2a2a": "--soft       (o realce mais claro)",
    "343434": "--line       (as bordas)",
    "ffffff": "--text       (o texto)",
    "b3b3b3": "--subtext    (o texto secundario)",
    "808080": "--muted      (o texto terciario)",
}

print()
print("=== As cores fixas que SAO um papel do tema, escritas a mao ===")
achados = defaultdict(list)
for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", limpo):
    sel = " ".join(m.group(1).split())
    corpo = m.group(2)
    if not sel or sel.startswith("@"):
        continue
    linha = s[: m.start()].count("\n") + 1
    for decl in corpo.split(";"):
        if ":" not in decl:
            continue
        prop, _, valor = decl.partition(":")
        prop = prop.strip().lower()
        valor = valor.strip()
        if prop not in ("color", "background", "background-color", "border",
                        "border-color", "box-shadow", "outline", "fill", "stroke"):
            continue
        for hexcurto, papel in PAPEIS.items():
            # **as formas: `#181818`, `#181`, `rgb(24,24,24)`, `rgb(24 24 24)`
            achou = False
            if f"#{hexcurto}" in valor.lower():
                achou = True
            n = int(hexcurto[:2], 16)
            if f"rgb({n},{n},{n})" in valor.replace(" ", "") or f"rgb({n} {n} {n}" in valor:
                achou = True
            if achou:
                achados[papel].append((linha, sel, prop, valor))

for papel in sorted(achados):
    itens = achados[papel]
    print(f"\n  {papel}  ->  {len(itens)} ocorrencia(s)")
    for linha, sel, prop, valor in itens[:8]:
        print(f"      L{linha:<5} {sel[-40:]:40} {prop}: {valor[:32]}")
    if len(itens) > 8:
        print(f"      ... e mais {len(itens) - 8}")

print()
print("=== PROVA NEGATIVA ===")
print("  - so as cores IGUAIS as do tema Escuro; as outras 106 nao entram aqui")
print("  - nao distingue o que e decorativo (uma sombra preta e legitima)")
print("  - nao ve o `theme.css`, o index.html nem o JavaScript")
