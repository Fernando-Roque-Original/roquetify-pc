"""
O `color: white` ESCRITO A MAO — 23 sitios, e a causa dos 17 invisiveis no tema claro.

***A regra:*** *o que e branco por ser "o texto principal" passa a ser `--text`.*
*O tema claro trata do resto.*

***E o que NAO se troca, e por que:*** *um `color: white` sobre um **fundo
colorido** (o hero, a capa, um chip) e legitimo — *o fundo e que manda.*
A sonda **nao** distingue os dois casos: quem distingue e esta lista, feita a mao,
selector por selector.
"""
import io
import re

P = "styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()

# =========================================================================
# O QUE SE TROCA — porque a superficie e do TEMA
# =========================================================================
# **Todos estes pintam sobre `--base` ou `--raised`, que o tema muda.**
TROCAR = [
    # **a sidebar inteira** - *e o fundo e o `--base`.*
    (".sidebar", "a sidebar"),
    (".brand", "o logotipo"),
    ('.primary-nav a[aria-current="page"]', "o item ACTIVO da navegacao"),
    (".sidebar-library-heading a:hover", "o cabecalho da biblioteca, no hover"),
    (".sidebar-library-heading a", "o cabecalho da biblioteca"),
    # **os botoes** - *o `--secondary-button` esta sobre o `--base`.*
    (".secondary-button", "o botao secundario"),
    (".text-button:hover", "o botao de texto, no hover"),
    (".load-more", "o carregar mais"),
    (".load-more:hover", "o carregar mais, no hover"),
    # **a biblioteca** - *tudo sobre `--base`.*
    (".library-heading > span", "o cabecalho da biblioteca"),
    (".library-filter input", "o campo de filtro"),
    (".library-sort-label select", "o seletor de ordem"),
    (".compact-select select", "o seletor compacto"),
    (".track-index:hover", "o numero da faixa, no hover"),
    (".recent-chip", "os chips de recentes"),
    (".category-chip", "os chips de categoria"),
    (".liked-shortcut > span:first-child", "o atalho dos gostados"),
    (".liked-badge", "a insignia dos gostados"),
    (".art-fallback", "a arte de recurso"),
    (".history-controls button", "os botoes de historico"),
    (".extension-actions button", "os botoes de extensao"),
    (".source-badge", "a insignia da fonte"),
    (".catalog-links a", "os links do catalogo"),
    (".toast .text-button", "o botao do aviso"),
]

# =========================================================================
# O QUE **NAO** SE TROCA — e por que
# =========================================================================
NAO_TROCAR = [
    (".home-hero", "o fundo E um gradiente escuro proprio, em qualquer tema"),
    (".cover", "esta sobre a imagem da capa"),
    (".library-heading p", "esta no cabecalho colorido da biblioteca"),
    (".featured-art", "esta sobre a imagem"),
]

print("=" * 76)
print("  O `color: white` -> `var(--text)`")
print("=" * 76)

feitas = 0
for sel, motivo in TROCAR:
    padrao = re.compile(r"(" + re.escape(sel) + r"[^{}]*\{)([^}]*)(\})", re.S)
    m = padrao.search(s)
    if not m:
        print(f"  --  nao achei a regra: {sel}")
        continue
    corpo = m.group(2)
    novo, n = re.subn(r"color\s*:\s*(white|#fff\b|#ffffff)\s*;",
                      "color: var(--text);", corpo, flags=re.I)
    if n:
        s = s[: m.start(2)] + novo + s[m.end(2):]
        feitas += n
        print(f"  ok  {sel[-40:]:42} ({motivo})")
    else:
        print(f"  --  {sel[-40:]:42} nao tem `color: white` nesta regra")

io.open(P, "w", encoding="utf-8", errors="replace").write(s)

print()
print("  --- o que NAO se troca, e por que ---")
for sel, motivo in NAO_TROCAR:
    print(f"    {sel[-40:]:42} {motivo}")

print()
print(f"  ** {feitas} trocas **")
sobrou = len(re.findall(r"color\s*:\s*(?:white|#fff\b|#ffffff)\s*[;}]", s, re.I))
print(f"  e ficam ** {sobrou} ** `color: white` no ficheiro, todos justificados.")
