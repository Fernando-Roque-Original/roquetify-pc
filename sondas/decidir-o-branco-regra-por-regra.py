"""
O `color: white` — a lista EXPLICITA, com a decisao de cada um.

***Por que explicita:*** *a sonda anterior usou `any(k in sel for k in (...))` e
apontou so `1` das `36` — *o `.sidebar`, porque nenhum dos outros nomes da lista
casava com o texto do selector.*

> ***"Uma lista de palavras-chave a adivinhar nao e uma decisao."***
"""
import io
import re

P = "styles.css"
s = io.open(P, encoding="utf-8", errors="replace").read()

# =========================================================================
# A DECISAO, REGRA POR REGRA
# =========================================================================
# **`TROCAR`** - *pinta sobre `--base`, `--raised` ou `--highlight`: o tema manda.*
# **`FICA`** .... - *tem fundo proprio (imagem, gradiente, cor de marca).*
DECIDIDO = [
    (144, "TROCAR", ".sidebar", "o fundo e o --base"),
    (222, "FICA", ".history-controls button", "tem fundo rgba(0,0,0,.65) proprio"),
    (259, "FICA", ".home-hero", "tem gradiente escuro proprio"),
    (267, "FICA", ".home-hero-copy > p ...", "esta dentro do hero, sobre o gradiente"),
    (286, "TROCAR", ".secondary-button", "esta sobre o --base"),
    (310, "FICA", ".cover", "esta sobre a imagem da capa"),
    (348, "TROCAR", ".text-button:hover", "esta sobre o --base"),
    (352, "TROCAR", ".recent-chip, .category-chip", "os chips estao sobre o --base"),
    (419, "TROCAR", ".load-more", "esta sobre o --base"),
    (451, "TROCAR", '.library-view-switch button[aria-pressed="true"]', "o seletor de vista"),
    (474, "TROCAR", ".library-row-actions button:last-child:hover", "o hover da acao"),
    (475, "TROCAR", ".player-dock", "o dock e o --raised"),
    (488, "TROCAR", ".tools-panel", "o painel e o --raised"),
    (505, "TROCAR", ".tools-linha select", "o seletor do painel"),
    (534, "TROCAR", '.icon-button:hover, .icon-button[aria-pressed="true"]', "O HOVER DE TODOS OS ICONES"),
    (609, "TROCAR", ".player-source:hover", "o hover da fonte"),
    (612, "TROCAR", '.player-tools .icon-button:hover, [aria-pressed="true"]', "o hover das ferramentas"),
    (617, "TROCAR", ".player-tools #player-source:hover", "o hover da fonte nas ferramentas"),
    (636, "TROCAR", ".queue-item button:hover", "o hover da fila"),
    (657, "TROCAR", ".eq-panel header button:hover", "o hover do equalizador"),
    (666, "TROCAR", ".eq-panel .text-button:hover", "o botao de texto do equalizador"),
    (696, "TROCAR", ".lyrics-line.is-active", "a linha da letra activa"),
    (697, "TROCAR", ".toast", "o aviso"),
    (726, "TROCAR", ".track-more:hover", "o hover do menu da faixa"),
    (735, "FICA", ".collection-art", "esta sobre a imagem"),
    (744, "FICA", ".collection-hero-copy h1", "esta no hero da coleccao"),
    (748, "FICA", ".collection-hero-copy p", "idem"),
    (771, "FICA", ".track-context-menu", "tem fundo escuro proprio"),
    (776, "TROCAR", ".track-context-menu button", "os itens do menu estao sobre o --raised dele"),
    (989, "TROCAR", ".youtube-stage header button, ...", "os botoes de cabecalho"),
    (1023, "TROCAR", ".source-dialog input", "o campo do dialogo"),
    (1057, "TROCAR", "body.is-mini-player #mini-player-toggle", "o minimizar no mini-player"),
    (1200, "TROCAR", ".vitrine-transporte .icon-button:hover, [aria-pressed]", "o hover da vitrine"),
    (1566, "TROCAR", "body.is-mini-player #mini-player-toggle", "idem, na segunda regra"),
    (1614, "TROCAR", '.cor-amostra[aria-pressed="true"]', "a amostra de cor escolhida"),
    (1618, "TROCAR", "#appearance-custom-accent", "o campo da cor personalizada"),
]

print("=" * 78)
print("  A DECISAO, REGRA POR REGRA")
print("=" * 78)

linhas = s.split("\n")
trocadas = 0
ficam = 0

for numero, decisao, sel, motivo in DECIDIDO:
    idx = numero - 1
    if idx >= len(linhas):
        print(f"  --  L{numero} fora do ficheiro")
        continue
    original = linhas[idx]
    if decisao == "FICA":
        ficam += 1
        print(f"  FICA    L{numero:<5} {sel[:44]:46} ({motivo})")
        continue
    nova, n = re.subn(r"color\s*:\s*(white|#fff\b|#ffffff)\s*;",
                      "color: var(--text);", original, flags=re.I)
    if n:
        linhas[idx] = nova
        trocadas += n
        print(f"  ok      L{numero:<5} {sel[:44]:46} ({motivo})")
    else:
        print(f"  --      L{numero:<5} {sel[:44]:46} nao tem `color: white` NESTA linha")

io.open(P, "w", encoding="utf-8", errors="replace").write("\n".join(linhas))
print()
print(f"  ** {trocadas} trocadas, {ficam} ficam **")
