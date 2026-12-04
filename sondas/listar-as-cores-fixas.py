"""
AS CORES FIXAS QUE SOBRAM — a lista completa, agrupada por valor.

A pergunta: quantas SAO um papel do tema, e quantas sao legitimas?
"""
import io
import re
from collections import defaultdict

s = io.open("styles.css", encoding="utf-8", errors="replace").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", "", s)

PROPS = ("color", "background", "background-color", "background-image",
         "border", "border-color", "border-top", "border-bottom",
         "outline", "box-shadow", "fill", "stroke", "accent-color")
COR = re.compile(r"(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\))")

por_valor = defaultdict(list)
for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", limpo):
    sel = " ".join(m.group(1).split())
    if not sel or sel.startswith("@"):
        continue
    linha = s[: m.start()].count("\n") + 1
    for decl in m.group(2).split(";"):
        if ":" not in decl:
            continue
        prop, _, valor = decl.partition(":")
        prop = prop.strip().lower()
        valor = valor.strip()
        if prop not in PROPS or not valor:
            continue
        if "var(" in valor and not re.search(r"var\([^)]*,\s*#", valor):
            continue
        for c in COR.findall(valor):
            if c.lower() in ("transparent", "currentcolor", "inherit", "none"):
                continue
            por_valor[c.lower()].append((linha, sel, prop, valor))

# **As que sao um papel do tema** - e o valor no Escuro.
PAPEIS = {
    "#121212": "--base", "#181818": "--raised", "#242424": "--highlight",
    "#2a2a2a": "--soft", "#343434": "--line", "#ffffff": "--text",
    "#b3b3b3": "--subtext", "#808080": "--muted", "#0a0a0a": "?",
    "#000000": "--black", "#1ed760": "--brand", "#3be477": "--brand-active",
    "rgb(24,24,24)": "--raised", "rgb(18,18,18)": "--base",
    "rgb(255,255,255)": "--text", "rgb(0,0,0)": "--black",
}

print("=" * 78)
print("  AS CORES FIXAS QUE SOBRAM")
print("=" * 78)
total = sum(len(v) for v in por_valor.values())
print(f"  {len(por_valor)} valores distintos, em {total} declaracoes")
print()

do_tema = []
outras = []
for valor, itens in sorted(por_valor.items(), key=lambda kv: -len(kv[1])):
    papel = PAPEIS.get(valor)
    (do_tema if papel else outras).append((valor, papel, itens))

print(f"  --- SAO um papel do tema ({sum(len(i) for _, _, i in do_tema)} declaracoes) ---")
for valor, papel, itens in do_tema:
    print(f"    {valor:24} = {str(papel):14} {len(itens):2}x")
    for linha, sel, prop, _ in itens[:3]:
        print(f"        L{linha:<5} {sel[-42:]:42} {prop}")

print()
print(f"  --- AS OUTRAS ({sum(len(i) for _, _, i in outras)} declaracoes) ---")
for valor, _, itens in outras:
    print(f"    {valor:24} {len(itens):2}x")
    for linha, sel, prop, v in itens[:3]:
        print(f"        L{linha:<5} {sel[-42:]:42} {prop}: {v[:30]}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - ignora o que ja tem `var()`")
print("    - nao ve o `theme.css`, o `index.html` nem o JavaScript")
print("    - nao distingue decorativo de papel: quem decide e a revisao acima")
