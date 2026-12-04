"""O `#2516` — *o «ordem aleatoria» da vitrine recebe o do home.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«dentro da vitrine agora altera o icon de ordem aleatoria pelo mesmo
> ### que ta no home»***

=============================================================================
O ESTADO, *medido antes de mexer*
=============================================================================
    ** `#player-shuffle` ** *(*home*) ** ... `viewBox ** `0 0 16 16` **` · *`d` de ** `358` ** · *tinta `15,98 x 14,63`*
    ** `#vtr-shuffle` ** *(*vitrine)* ** `viewBox ** `0 0 16 19` **` · *`d` de ** `558` ** · *tinta `16,37 x 18,13`*

***E o da vitrine contem o do home **mais `200` caracteres*** *— *um **terceiro**
cruzamento *— *e e' por isso que o `viewBox` dele tem `19` de altura.

> ### ***"E a `#176`: *a forma **certa** ja' esta' no ficheiro — *no `L542`."***

=============================================================================
O QUE ESTA SONDA FAZ — *duas coisas, *porque sao **aos pares***
=============================================================================
    ** 1. o `d` ** ...... *o do home, *verbatim, *do ficheiro (`shuffle-do-home.txt`)*
    ** 2. o `viewBox` ** . *`0 0 16 19` -> ** `0 0 16 16` ***

***E o `viewBox` tem de mudar **junto*** *— *senao o desenho do home *(*que nao
precisa de `19` de altura*)* *fica **achatado e alto** dentro da caixa.*

> ### ***"E a `#2449`: *o `viewBox` e o `d` andam **aos pares** — *trocar um sem o
> ### outro e' um defeito **novo**."***
>
> ### ***"E **so'** o `#vtr-shuffle`* *— *nem o `#player-shuffle`, *nem outro icone
> ### da vitrine, *nem CSS, *nem tamanho."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")
FICHEIRO_D = os.path.join(RAIZ, "backups", "os-prints", "shuffle-do-home.txt")

D_HOME = io.open(FICHEIRO_D, encoding="utf-8").read().strip()

print("=" * 100, flush=True)
print("  O `#2516` — *o shuffle da vitrine*", flush=True)
print("=" * 100, flush=True)
print(f"\n  o `d` do home: ** {len(D_HOME)} ** caracteres", flush=True)

texto = io.open(INDEX, encoding="utf-8").read()
print(f"  o `index.html` antes: {len(texto)} caracteres", flush=True)

# ===========================================================================
# 1. ACHAR O `<svg>` DO `#vtr-shuffle`
# ===========================================================================
# ***o `<button id="vtr-shuffle">` esta' numa linha, *e o `<svg>` tambem***
m = re.search(r'(<button id="vtr-shuffle"[^>]*>)(<svg\b[^>]*>.*?</svg>)', texto, re.S)
if not m:
    print("\n  ** nao achei o `#vtr-shuffle` **", flush=True)
    raise SystemExit(1)

svgVelho = m.group(2)
vbVelho = re.search(r'viewBox="([^"]+)"', svgVelho)
dVelho = re.search(r'd="([^"]+)"', svgVelho)
linha = texto[:m.start()].count("\n") + 1
print(f"\n  === o `#vtr-shuffle` esta' na L{linha} ===", flush=True)
print(f"     `viewBox` actual: ** `{vbVelho.group(1) if vbVelho else '?'}` **", flush=True)
print(f"     o `d` actual tem ** {len(dVelho.group(1)) if dVelho else 0} ** caracteres", flush=True)

# ===========================================================================
# 2. CONSTRUIR O NOVO — *so' o `viewBox` e o `d` mudam*
# ===========================================================================
svgNovo = svgVelho.replace(
    f'viewBox="{vbVelho.group(1)}"', 'viewBox="0 0 16 16"', 1
)
svgNovo = re.sub(r'd="[^"]*"', f'd="{D_HOME}"', svgNovo, count=1)

print("\n  === e a comparacao ===", flush=True)
print(f"     `viewBox`: `{vbVelho.group(1)}` -> ** `0 0 16 16` **", flush=True)
print(f"     `d` ...... 558 ch -> ** {len(D_HOME)} ch **", flush=True)
print(f"     e mais ** nada ** mudou *— *nem os atributos, *nem o `<button>`", flush=True)

# ===========================================================================
# 3. SUBSTITUIR *— *pela posicao, *so' este bloco*
# ===========================================================================
saida = texto[:m.start()] + m.group(1) + svgNovo + texto[m.end():]

bk = INDEX + ".antes-do-shuffle-da-vitrine"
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
print(f"     `0 0 16 19` (so' o da vitrine): {a.get('0 0 16 19', 0)} -> ** {b.get('0 0 16 19', 0)} **", flush=True)
print(f"     `0 0 16 16`: {a.get('0 0 16 16', 0)} -> ** {b.get('0 0 16 16', 0)} **", flush=True)
print(f"     o `d` do home aparece ** {depois.count(D_HOME)} ** vezes *(*era 1, *o do home*)*", flush=True)
print()
print("  === e os dois `d` agora, *por tamanho* ===", flush=True)
for mm in re.finditer(r'<button id="(player-shuffle|vtr-shuffle)"[^>]*><svg\b[^>]*>.*?</svg>', depois, re.S):
    trecho = mm.group(0)
    vb = re.search(r'viewBox="([^"]+)"', trecho)
    d = re.search(r'd="([^"]+)"', trecho)
    print(f"     `{mm.group(1)}`: `viewBox {vb.group(1)}`  d ** {len(d.group(1))} ** ch", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' o `#vtr-shuffle` mudou ** *— *e so' o `d` e o `viewBox`", flush=True)
print("    - e o `#player-shuffle` **nao foi tocado**", flush=True)
print("    - e o `d` e' **verbatim** do ficheiro *— *nao reescrito a mao", flush=True)
print("    - e ha copia `index.html.antes-do-shuffle-da-vitrine`", flush=True)
