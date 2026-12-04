"""
AS REGRAS AGRUPADAS COM `color: white` — a lista completa, com o selector inteiro.

***A licao:*** *um selector partilhado nao e uma regra ausente.*
*A sonda anterior procurava `.sidebar` sozinho, e ele esta em `A, B, C { color: white }`.*
"""
import io
import re

s = io.open("styles.css", encoding="utf-8", errors="replace").read()
limpo = re.sub(r"/\*[\s\S]*?\*/", "", s)

print("=" * 78)
print("  TODAS AS REGRAS COM `color: white` — o selector inteiro")
print("=" * 78)

achadas = []
for m in re.finditer(r"([^{}]+)\{([^{}]*)\}", limpo):
    sel = " ".join(m.group(1).split())
    if not sel or sel.startswith("@"):
        continue
    if not re.search(r"color\s*:\s*(?:white|#fff\b|#ffffff)\s*[;}]", m.group(2), re.I):
        continue
    linha = s[: m.start()].count("\n") + 1
    achadas.append((linha, sel))

for linha, sel in achadas:
    print(f"  L{linha:<5} {sel}")

print()
print(f"  ** {len(achadas)} regras **")

# **E agora, quais destas estao sobre o `--base`?** - *essas sao as que se trocam.*
print()
print("  --- as que pintam sobre uma superficie do TEMA (a trocar) ---")
SOBRE_O_TEMA = (".sidebar", ".brand", ".primary-nav", ".secondary-button", ".text-button",
                ".load-more", ".library", ".compact-select", ".track-index", ".recent-chip",
                ".category-chip", ".liked-", ".art-fallback", ".history-controls",
                ".extension-actions", ".source-badge", ".catalog-links", ".toast",
                ".queue", ".player", ".search", ".result", ".album", ".topbar")
for linha, sel in achadas:
    if any(k in sel for k in SOBRE_O_TEMA):
        print(f"  L{linha:<5} {sel[:96]}")

print()
print("  --- e as que estao sobre um fundo PROPRIO (nao trocar) ---")
for linha, sel in achadas:
    if not any(k in sel for k in SOBRE_O_TEMA):
        print(f"  L{linha:<5} {sel[:96]}")
