"""
A COBERTURA DO TEMA — quantos elementos pintam com variavel, e quantos com cor fixa.

O operador disse: "os temas tem que conseguir ser aplicados a TODOS os botoes e tudo mais".
Esta sonda responde a essa pergunta com numeros, e diz ONDE estao os que nao pintam.
"""
import io
import re

s = io.open("styles.css", encoding="utf-8", errors="replace").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", "", s)

# **As propriedades que o tema governa** - *cor, fundo, borda, sombra, contorno.*
PROPS = ("color", "background", "background-color", "background-image",
         "border", "border-color", "border-top", "border-bottom", "border-left",
         "border-right", "outline", "box-shadow", "fill", "stroke", "accent-color",
         "caret-color", "text-decoration-color", "column-rule-color")

# **As cores fixas que interessam** - *hex, rgb() e os nomes.*
COR_FIXA = re.compile(
    r"(#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\))"
)
VAR = re.compile(r"var\(\s*--[a-z-]+")

com_variavel = []
com_fixa = []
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
        if prop not in PROPS:
            continue
        valor = valor.strip()
        if not valor:
            continue
        tem_var = bool(VAR.search(valor))
        cores = COR_FIXA.findall(valor)
        if tem_var:
            com_variavel.append((linha, sel, prop, valor))
        elif cores:
            # **E ignora o que e obviamente decorativo** - *`transparent`,
            # *`currentColor`, e os `#00000000`.*
            if all(c.lower() in ("transparent", "currentcolor", "inherit", "none") for c in cores):
                continue
            com_fixa.append((linha, sel, prop, valor))

print("=" * 74)
print("  A COBERTURA DO TEMA")
print("=" * 74)
print(f"  declaracoes de cor com VARIAVEL ... **{len(com_variavel)}**")
print(f"  declaracoes de cor com valor FIXO . **{len(com_fixa)}**")
total = len(com_variavel) + len(com_fixa)
if total:
    print(f"  a cobertura ....................... **{100 * len(com_variavel) / total:.1f}%**")
print()

# **Agrupa os fixos por cor, para ver os padroes**
from collections import Counter
contagem = Counter()
for linha, sel, prop, valor in com_fixa:
    for c in COR_FIXA.findall(valor):
        contagem[c.lower()] += 1

print("  --- As cores FIXAS mais usadas ---")
for cor, n in contagem.most_common(22):
    print(f"    {cor:26} {n:3}x")

print()
print("  --- E as regras fixas, por selector (as 24 primeiras) ---")
vistos = set()
mostrados = 0
for linha, sel, prop, valor in com_fixa:
    chave = (sel, prop)
    if chave in vistos:
        continue
    vistos.add(chave)
    if mostrados >= 24:
        break
    print(f"    L{linha:<5} {sel[-44:]:44} {prop}: {valor[:34]}")
    mostrados += 1

print()
print("  --- PROVA NEGATIVA: o que esta sonda NAO cobre ---")
print("    - so o `styles.css`; o `theme.css` e os `.js` nao entram")
print("    - nao ve cores vindas de JavaScript (o `style.setProperty`)")
print("    - nao ve o SVG inline do `index.html`")
print("    - nao mede o CONTRASTE de cada uma - so a presenca da variavel")
print(f"    - e ignora `transparent`, `currentColor` e `inherit` ({sum(1 for c in contagem if c in ('transparent','currentcolor','inherit'))} cores)")
