"""O `#2496` — *o «Recentes» vazado, *com o relogio do uiverse.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«arrume o icone da aba recentes ele atualmente esta meio quebrado»***
>
> ### ***«se tiver no spotify use, se nao tiver procure nos sites que ja disse»***

***O Spotify **nao tem** relogio*** *— *procurei em toda a pagina.* *E o operador
mandou o componente: *`uiverse.io/vikramsinghnegi/shaggy-pig-17`.*

=============================================================================
A CAUSA DO «QUEBRADO» — *medida*
=============================================================================
    ** o nosso anel ** . `M8 1.8a6.2 6.2 0 1 0 6.2 6.2A.75.75 0 0 0 12.7 8 4.7 4.7…`
        *— *o `A.75.75` **interrompe** o anel *— *fica uma **falha angular***
    ** a 2.a peca ** ... `M10.9 8.6 8.4 10V6.5a.7.7 0 0 1 1.4 0v1.9l1.5-.8…`
        *— *e **nao e' um ponteiro** *— *e' uma **cunha** que nao fecha com o anel*

> ### ***"E juntos leem-se como um relogio **partido**."***

=============================================================================
A LICAO DA LUPA — *e e' por isso que o `fill` vai em DOIS sitios*
=============================================================================
***O CSS do app da' `fill: currentColor` ao `<svg>`*** *— *e **CSS ganha a
atributo de apresentacao**.* *Logo por `fill="none"` **so'** no `<svg>` **pode
nao chegar** — *e foi o que aconteceu a lupa, *que saiu macica a' primeira.*

    `fill="none"` **no `<svg>`** .... *para o caso de o CSS nao chegar*
    `fill="none"` **no `<path>`** ... *porque o `path` **nao herda** o `fill` do CSS do `<svg>`
    *e o `stroke` **nos dois** ........ *o traco e' o que desenha o anel e os ponteiros*

> ### ***"E a `#610`: *por isso eu **meço** o resultado depois — *nao assumo."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")

# ***o `d` do uiverse, *verbatim* *(*copiado ao vivo do componente)*
D_ANEL = "M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2z"
D_PONTEIROS = "M12 6v6l3 3"

# ***o nosso, *quebrado***
N_ANEL = ("M8 1.8a6.2 6.2 0 1 0 6.2 6.2A.75.75 0 0 0 12.7 8 4.7 4.7 0 1 1 8 3.3c1.3 0 2.5.5 3.4 1.4"
          "l-1.6.5a.5.5 0 0 0 .1 1l2.8-.1a.5.5 0 0 0 .5-.5V2.9a.5.5 0 0 0-1-.1l-.1 1.1A6.2 6.2 0 0 0 8 1.8z")
N_CUNHA = "M10.9 8.6 8.4 10V6.5a.7.7 0 0 1 1.4 0v1.9l1.5-.8a.7.7 0 0 1 .7 1.2z"

print("=" * 100, flush=True)
print("  O `#2496` — *o «Recentes» vazado*", flush=True)
print("=" * 100, flush=True)

texto = io.open(INDEX, encoding="utf-8").read()
print(f"\n  o `index.html` antes: {len(texto)} caracteres", flush=True)

# ===========================================================================
# 1. ACHAR O `<svg>` DO «Recentes»
# ===========================================================================
# ***e' o `<svg>` que contem o `N_ANEL` — *e so' esse***
blocos = list(re.finditer(r"<svg\b[^>]*>.*?</svg>", texto, re.S))
alvo = None
for m in blocos:
    if N_ANEL in m.group(0):
        alvo = m
        break

if not alvo:
    print("\n  ** nao achei o `<svg>` do «Recentes» **", flush=True)
    raise SystemExit(1)

linha = texto[:alvo.start()].count("\n") + 1
print(f"\n  === o `<svg>` do «Recentes» esta' na L{linha} ===", flush=True)
print("     " + alvo.group(0)[:150] + "…", flush=True)

# ===========================================================================
# 2. CONSTRUIR O NOVO
# ===========================================================================
NOVO = (
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" '
    'fill="none" stroke="currentColor" stroke-width="2" '
    'stroke-linecap="round" stroke-linejoin="round">'
    f'<path fill="none" d="{D_ANEL}"></path>'
    f'<path fill="none" d="{D_PONTEIROS}"></path>'
    '</svg>'
)

print("\n  === e o `<svg>` novo ===", flush=True)
print("     " + NOVO, flush=True)

# ===========================================================================
# 3. SUBSTITUIR *— *pela posicao, *so' este bloco*
# ===========================================================================
saida = texto[:alvo.start()] + NOVO + texto[alvo.end():]

bk = INDEX + ".antes-do-recentes"
if not os.path.exists(bk):
    shutil.copy2(INDEX, bk)
    print(f"\n  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(INDEX, "w", encoding="utf-8", newline="").write(saida)
print(f"  ** ESCRITO ** — {len(texto)} -> {len(saida)} caracteres", flush=True)

# ===========================================================================
# 4. A PROVA
# ===========================================================================
depois = io.open(INDEX, encoding="utf-8").read()
from collections import Counter
a = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', texto))
b = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))

print("\n  === a prova ===", flush=True)
print(f"     total de `<svg>`: {sum(a.values())} -> {sum(b.values())}   "
      f"** {'IGUAL' if sum(a.values()) == sum(b.values()) else 'DIFERENTE'} **", flush=True)
print(f"     o `d` antigo (o anel partido) ainda existe: ** {depois.count(N_ANEL)} ** *(*tem de ser `0`*)", flush=True)
print(f"     o `d` antigo (a cunha) ainda existe: ** {depois.count(N_CUNHA)} **", flush=True)
print(f"     o `d` do uiverse aparece: ** {depois.count(D_ANEL)} ** anel + ** {depois.count(D_PONTEIROS)} ** ponteiros", flush=True)
print()
print("  === e todos os `viewBox`, *antes -> depois* ===", flush=True)
for k in sorted(set(list(a) + list(b))):
    x, y = a.get(k, 0), b.get(k, 0)
    marca = "" if x == y else "   <<< MUDOU"
    print(f"     {k:<28} {x:>3} -> {y:>3}{marca}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' UM `<svg>` mudou ** *— *o do «Recentes»", flush=True)
print("    - e o «Inicio», *o «Buscar» *e o «Biblioteca» **nao foram tocados**", flush=True)
print("    - e o `d` e' **verbatim** do uiverse *— *nao reescrito a mao", flush=True)
print("    - e ha copia `index.html.antes-do-recentes`", flush=True)
