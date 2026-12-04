"""
A VARREDURA DOS VEUS — todos os formatos, e nao so um.

***A licao desta ronda:*** *o mesmo veu aparece como `.7`, `0.7`, `70%`, `0.70`,
e o `replace` literal so apanha a grafia que eu escrevi.*

> ***"Uma cor tem mais de uma grafia, e a sonda tem de as conhecer todas."***
"""
import io
import re

P = "styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()

# **As tres densidades que o app usa, em qualquer grafia.**
#   ~4%   -> o veu mais suave
#   ~8%   -> o veu normal (hover de um icone)
#   ~12%  -> o veu do fechar da vitrine
#   ~16%  -> o veu forte
#   ~70%  -> a cor dos icones das ferramentas
#   ~72%  -> o texto suave
DENSIDADES = [
    (0.70, 0.75, "--icone-fraco", "a cor dos icones das ferramentas"),
    (0.70, 0.75, "--texto-suave", "o texto suave (o artista no mini-player)"),
    (0.14, 0.20, "--veu-forte", "o veu forte (o realce, o foco)"),
    (0.10, 0.13, "--veu", "o veu normal (o hover de um icone)"),
    (0.06, 0.09, "--veu", "o veu normal (o hover de um icone)"),
    (0.02, 0.05, "--veu-suave", "o veu mais suave (o fundo do tutorial)"),
]

# **Apanha `rgb(255 255 255 / X)`, `rgba(255,255,255,X)` e `rgb(255 255 255 / X%)`.**
PADRAO = re.compile(
    r"rgba?\(\s*255[\s,]+255[\s,]+255\s*[/,]\s*([\d.]+)(%?)\s*\)"
)

trocas = []
for m in PADRAO.finditer(s):
    bruto = m.group(1)
    pct = m.group(2) == "%"
    valor = float(bruto) / 100 if pct else float(bruto)
    if valor > 1:
        valor = valor / 100

    for baixo, alto, variavel, motivo in DENSIDADES:
        if baixo <= valor <= alto:
            trocas.append((m.start(), m.end(), m.group(0), variavel, motivo, valor))
            break

# **E aplica de tras para a frente**, para os indices nao se deslocarem.
print("=" * 76)
print("  OS VEUS EM TODAS AS GRAFIAS")
print("=" * 76)

vistos = {}
for ini, fim, texto, variavel, motivo, valor in reversed(trocas):
    # **Nao troca o que ja esta dentro de um `var()`** - *seria um fallback.*
    antes = s[max(0, ini - 30):ini]
    if "var(" in antes and ")" not in antes:
        continue
    s = s[:ini] + f"var({variavel})" + s[fim:]
    vistos[texto] = vistos.get(texto, 0) + 1

for texto, n in sorted(vistos.items()):
    print(f"  {n:3}x  {texto:34} -> trocado")

print()
print(f"  ** {sum(vistos.values())} veus trocados **")

io.open(P, "w", encoding="utf-8", errors="replace").write(s)

# **E o relatorio do que FICA** - *para nao dizer "esta tudo".*
sobrou = PADRAO.findall(s)
print()
if sobrou:
    print(f"  ** ainda ficam {len(sobrou)} `rgb(255 255 255 / ...)`.")
    print("     E alguns sao LEGITIMOS: uma sombra `inset 0 0 0 3px` branca")
    print("     numa capa, um `text-shadow`, ou um `var(--x, fallback)`.")
    print("     -> a lista esta abaixo, para revisao:")
    for m in list(PADRAO.finditer(s))[:12]:
        linha = s[: m.start()].count("\n") + 1
        ini = s.rfind("\n", 0, m.start()) + 1
        fim = s.find("\n", m.end())
        ctx = s[ini:fim].strip()
        print(f"       L{linha:<5} {ctx[:76]}")
else:
    print("  E nao ficou nenhum.")
