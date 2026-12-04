"""
O `fill` AUSENTE — a terceira variante do mesmo defeito.

***As tres variantes, medidas hoje:***
    1. `fill: rgb(0,0,0)` **explicito** ... 21 botoes (corrigido)
    2. `fill` **ausente** ................. o SVG herda o **preto do navegador**
    3. `color: white` **fixo** ............ 23 regras (corrigido em 38)

> ***"O `fill` nao e uma cor: e uma AUSENCIA de cor — e a ausencia resolve para preto."***
"""
import io
import re

H = "index.html"
s = io.open(H, encoding="utf-8", errors="replace").read()

# =========================================================================
# 1. TODOS OS `<svg>` SEM `fill` NO PROPRIO OU NO `<path>`
# =========================================================================
print("=" * 78)
print("  OS `<svg>` SEM `fill` — a lista completa")
print("=" * 78)

# **Os SVGs do HTML.** *Cada um e uma tag `<svg ...>...</svg>`.*
svgs = list(re.finditer(r"<svg\b[^>]*>[\s\S]*?</svg>", s))
sem_fill = []
for m in svgs:
    texto = m.group(0)
    tem_fill = "fill=" in texto
    if not tem_fill:
        linha = s[: m.start()].count("\n") + 1
        # **E o contexto: que botao o contem?**
        antes = s[max(0, m.start() - 300):m.start()]
        bid = re.findall(r'id="([^"]+)"', antes)
        sem_fill.append((linha, bid[-1] if bid else "?", texto[:110]))

print(f"  {len(svgs)} `<svg>` no HTML, e **{len(sem_fill)}** sem `fill`:")
print()
for linha, bid, texto in sem_fill:
    print(f"    L{linha:<5} em #{bid}")
    print(f"        {texto[:100]}")

# =========================================================================
# 2. E A CORRECCAO — o `fill` passa a `currentColor`
# =========================================================================
# ***A regra:*** *um SVG dentro de um botao **nao escolhe a sua cor** —
# *ele usa a do botao, que e o que o tema governa.*
if sem_fill:
    print()
    print("  --- a corrigir: `fill=\"currentColor\"` no `<svg>` ---")
    novo = s
    n = 0
    # **De tras para a frente**, para os indices nao se deslocarem.
    for m in reversed(svgs):
        texto = m.group(0)
        if "fill=" in texto:
            continue
        # **Insere o `fill` logo a seguir ao `<svg`**
        cabeca = re.match(r"<svg\b[^>]*", texto).group(0)
        if "fill=" in cabeca:
            continue
        nova = texto.replace(cabeca, cabeca[:-1].rstrip() + ' fill="currentColor">', 1)
        novo = novo[: m.start()] + nova + novo[m.end():]
        n += 1
    io.open(H, "w", encoding="utf-8", errors="replace").write(novo)
    print(f"  ** {n} `<svg>` ganharam `fill=\"currentColor\"` **")
else:
    print("  nenhum sem `fill`.")

# =========================================================================
# 3. E O `::before` PRETO DO `history-controls`
# =========================================================================
print()
print("  --- e o `::before` do `history-controls` ---")
C = "styles.css"
c = io.open(C, encoding="utf-8", errors="replace").read()
trocas = [
    ("background: rgba(0,0,0,.65);", "background: var(--veu);",
     "o fundo do botao de historico — era preto fixo"),
    ("background: black;", "background: var(--veu-forte);",
     "o hover do botao de historico"),
    ("color: white; background: transparent; border: 0; cursor: pointer;",
     "color: var(--text); background: transparent; border: 0; cursor: pointer;",
     "a cor do icone do historico"),
]
for antes, depois, motivo in trocas:
    if antes == "background: black;":
        # **So dentro do `.history-controls`.**
        padrao = re.compile(r"(\.history-controls button:hover::before\s*\{[^}]*)" + re.escape(antes), re.S)
        c, k = padrao.subn(lambda m: m.group(1) + depois, c)
    else:
        k = c.count(antes)
        if k and antes.startswith("color: white; background: transparent"):
            c = c.replace(antes, depois, 1)
            k = 1
        elif k:
            c = c.replace(antes, depois)
    print(f"  {'ok ' if k else '-- '} {k}x  {antes[:44]:46} ({motivo})")
io.open(C, "w", encoding="utf-8", errors="replace").write(c)

print()
print("  --- PROVA NEGATIVA ---")
print("    - so o `index.html`; os SVGs criados por JavaScript nao entram")
print("    - nao distingue um SVG decorativo de um funcional")
print("    - e nao verifica se o `currentColor` do pai esta legivel: isso e o tema")
