"""
REPARA as tags `<svg>` que a sonda anterior partiu.

***O que correu mal:*** *o codigo fazia*

    cabeca[:-1].rstrip() + ' fill="currentColor">'

*e a `cabeca` e o `<svg ...` sem o `>`. Tirar o ultimo caracter e juntar
*produz `focusable="false" fill="currentColor">` — **sem o `>` a fechar a
*ultima propriedade**.*

> ***"A tag ficou com duas propriedades coladas e sem separador."***

***Esta versao verifica, e conta.***
"""
import io
import re

H = "index.html"
s = io.open(H, encoding="utf-8", errors="replace").read()

# =========================================================================
# 1. O DANO — `<svg>` com o `fill` colado a uma propriedade sem `>`
# =========================================================================
DANO = re.compile(r'(<svg\b[^>]*"[^">]*)\s+fill="currentColor">')

print("=" * 78)
print("  O DANO — `<svg>` com o `fill` colado sem fechar a propriedade anterior")
print("=" * 78)

achados = list(DANO.finditer(s))
print(f"  ** {len(achados)} tag(s) partida(s)")
for m in achados:
    linha = s[: m.start()].count("\n") + 1
    print(f"    L{linha}: {m.group(0)[:96]}")

# =========================================================================
# 2. A REPARACAO — fecha a propriedade antes do `fill`
# =========================================================================
if achados:
    print()
    print("  --- a reparar ---")
    novo = s
    for m in reversed(achados):
        bom = m.group(1) + ' fill="currentColor">'
        novo = novo[: m.start()] + bom + novo[m.end():]
    io.open(H, "w", encoding="utf-8", errors="replace").write(novo)
    print(f"  ** {len(achados)} reparada(s) **")
    s = novo

# =========================================================================
# 3. E VERIFICA — quantas `svg` abrem, quantas fecham, e as partidas
# =========================================================================
print()
print("=" * 78)
print("  A VERIFICACAO")
print("=" * 78)

abrem = len(re.findall(r"<svg\b", s))
fecham = len(re.findall(r"</svg>", s))
print(f"  `<svg` .... {abrem}")
print(f"  `</svg>` .. {fecham}")
print(f"  {'OK' if abrem == fecham else '** A DESCASAR'}")

# **E as tags completas, para ver se alguma ficou malformada.**
cabecas = re.findall(r"<svg\b[^>]*>", s)
malformadas = [c for c in cabecas if c.count('"') % 2 != 0 or "false fill" in c or "falsefill" in c]
print(f"  <svg ...> com aspas desemparelhadas: ** {len(malformadas)} **")
for c in malformadas[:6]:
    print(f"    {c[:100]}")

sem_fill = [c for c in cabecas if "fill=" not in c]
print(f"  e ainda sem `fill`: ** {len(sem_fill)} **")
for c in sem_fill[:8]:
    print(f"    {c[:100]}")

# =========================================================================
# 4. E O `<path>` — que tambem pode nao ter `fill`
# =========================================================================
paths = re.findall(r"<path\b[^>]*>", s)
sem_fill_path = [p for p in paths if "fill=" not in p and "stroke=" not in p]
print()
print(f"  `<path>` sem `fill` e sem `stroke`: ** {len(sem_fill_path)} **")
for p in sem_fill_path[:8]:
    print(f"    {p[:100]}")

print()
print("  --- PROVA NEGATIVA ---")
print("    - so conta tags no `index.html`; o JavaScript nao entra")
print("    - o `fill` presente nao garante que seja uma COR valida")
print("    - e um `<path>` sem `fill` herda do `<svg>`, que agora tem `currentColor`")
