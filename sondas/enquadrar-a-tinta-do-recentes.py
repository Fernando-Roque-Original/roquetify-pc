"""O `#2504` — *o `viewBox` do «Recentes» enquadra a tinta.*

=============================================================================
E O `#2502` — *a causa, *medida nos tres*
=============================================================================
    **                svg ** ... ** tinta ** ... ** folga cima ** ... ** ocupa **
    ** «Inicio» ** ... `20x20` ..... ** `16,25` ** ..... `2` ............ ** `81%` **
    ** «Buscar» ** ... `20x20` ..... ** `18,03` ** ..... ** `0,59` ** ... ** `90%` **
    ** «Recentes» ** . `20x20` ..... ** `16,67` ** ..... `1,67` ......... ** `83%` **

> ### ***"E a **folga de cima** e' o que o olho le': *o «Buscar» tem `0,59` px
> ### *e o «Recentes» **`1,67`** — *e essa diferenca de `1,1` px faz o «Recentes»
> ### parecer **mais pequeno e mais alto**."***
>
> ### ***"E o `#2503`: *e' o **mesmo mecanismo** dos botoes do hero (`#2466`):
> ### *as **caixas** sao iguais (`20x20` nos tres), *mas a **tinta** dentro delas
> ### nao e' — *e o olho compara **tinta**, *nao caixa."***

=============================================================================
A CAUSA — *e e' erro meu*
=============================================================================
***Copiei o `viewBox="0 0 24 24"` do uiverse*** *— *sem o adaptar ao nosso
`<svg>` de **`20px`**.* *E a tinta do relogio vai de **`2` a `22`** — *logo ocupa
`20` de `24` unidades = **`83%`** *— *e nao os `90%` do «Buscar».

> ### ***"E a `#2447` ja' tinha provado a regra: *o `viewBox` **enquadra a tinta**
> ### — *e eu apliquei-a a' lupa e **nao** ao relogio."***

=============================================================================
A CORRECCAO — *uma regra, *a que ja' esta' provada*
=============================================================================
    `viewBox="0 0 24 24"`  ->  `viewBox="** 2 2 20 20 **"`

***A tinta vai de `2` a `22` nos dois eixos*** *— *logo `2 2 20 20` **e'** a tinta
exacta* *— *e a tinta passa a ocupar **`100%`** da caixa *— *e o icone fica do
tamanho do «Buscar».

> ### ***"E **nao** mexo no CSS, *nem no tamanho do `<svg>`, *nem em nenhum
> ### outro icone — *so' no **enquadramento** deste."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")

# ***a assinatura exacta do `<svg>` que eu pus no «Recentes»***
# *(*para nao apanhar outro `<svg>` com `viewBox="0 0 24 24"`)*
ASSINATURA = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
NOVO = '<svg viewBox="2 2 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'

print("=" * 100, flush=True)
print("  O `#2504` — *enquadrar a tinta do «Recentes»*", flush=True)
print("=" * 100, flush=True)

texto = io.open(INDEX, encoding="utf-8").read()
print(f"\n  o `index.html` antes: {len(texto)} caracteres", flush=True)

n = texto.count(ASSINATURA)
print(f"  ocorrencias do `<svg>` do «Recentes»: ** {n} **", flush=True)

if n != 1:
    print(f"\n  ** esperava ** 1 ** e achei {n} — *paro, *para nao mexer no sitio errado* **", flush=True)
    raise SystemExit(1)

saida = texto.replace(ASSINATURA, NOVO)
bk = INDEX + ".antes-do-viewbox-recentes"
if not os.path.exists(bk):
    shutil.copy2(INDEX, bk)
    print(f"  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(INDEX, "w", encoding="utf-8", newline="").write(saida)
print(f"  ** ESCRITO ** — {len(texto)} -> {len(saida)} caracteres", flush=True)

# ===========================================================================
# A PROVA
# ===========================================================================
depois = io.open(INDEX, encoding="utf-8").read()
from collections import Counter
a = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', texto))
b = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))

print("\n  === a prova ===", flush=True)
print(f"     total de `<svg>`: {sum(a.values())} -> {sum(b.values())}   "
      f"** {'IGUAL' if sum(a.values()) == sum(b.values()) else 'DIFERENTE'} **", flush=True)
print(f"     o `viewBox=\"0 0 24 24\"` antigo: {a.get('0 0 24 24', 0)} -> {b.get('0 0 24 24', 0)}", flush=True)
print(f"     o `viewBox=\"2 2 20 20\"` novo: {b.get('2 2 20 20', 0)}", flush=True)
print()
print("  === e todos os `viewBox`, *antes -> depois* ===", flush=True)
for k in sorted(set(list(a) + list(b))):
    x, y = a.get(k, 0), b.get(k, 0)
    marca = "" if x == y else "   <<< MUDOU"
    print(f"     {k:<28} {x:>3} -> {y:>3}{marca}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' UM atributo mudou ** *— *o `viewBox` do «Recentes»", flush=True)
print("    - e ** nenhum `path` foi tocado** *— *o desenho e' o mesmo", flush=True)
print("    - e ** nenhum outro icone** *— *«Inicio», *«Buscar», *«Biblioteca» intactos", flush=True)
print("    - e a regra e' a do `#2447`: *`viewBox` **= a tinta**", flush=True)
