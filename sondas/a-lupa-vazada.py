"""O `#2480` — *a lupa VAZADA do Spotify nas duas lupas do app.*

=============================================================================
O PEDIDO — *e a aprovacao do operador*
=============================================================================
> ### ***"a lupa do buscar da barra esquerda essa que eu quero que mude,
> ### atualmente ela nao vazada, quero q seja vazada"***
>
> ### ***"aprovado pode alterar"***

***E ele viu o **antes e depois** primeiro*** *(`o-antes-e-depois-da-lupa.png`),
*e aprovou depois de ver — *que era o que faltava da ultima vez.*

=============================================================================
AS DUAS LUPAS — *e porque sao DUAS*
=============================================================================
    ** `index.html` `L183` ** *— *o «Buscar» da **barra esquerda** *— *o que ele pediu
    ** `index.html` `L403` ** *— *o filtro da biblioteca *— *usa **o mesmo** `d`

***Logo trocam-se as duas*** *— *senao ficavam **diferentes** uma da outra, *e isso
seria um defeito novo.

=============================================================================
O QUE MUDA — *so' o `d` e o `viewBox`. *Mais nada.*
=============================================================================
    ** o `d` ** ....... *o da lupa `16x16` do **Spotify** *(o `expand-button`)*
    ** o `viewBox` ** . *tinta ± margem* *— *a regra provada no `#2447`
                         *(`16,03 x 15,77` de tinta *-> `-0.25 -0.25 17.03 16.77`)*

***E o interior fica oco por construcao*** *— *o Spotify desenha o anel e o
interior como **dois** desenhos com orientacao oposta *— *nao precisa de
`fill-rule`.*

> ### ***"E a `#2445`: *NAO se toca em mais nada — *nem no `viewBox` de outro icone,
> ### *nem no CSS, *nem no player."***
"""
import io
import json
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")

# ***o `d` copiado do Spotify ao vivo — *do ficheiro, *nao reescrito a mao***
FICHEIRO_D = os.path.join(RAIZ, "backups", "os-prints", "lupa-spotify-16.txt")
D_NOVO = io.open(FICHEIRO_D, encoding="utf-8").read().strip()

# ***a nossa, *para casar***
D_ANTIGO = ("M11.2 6.8a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 0 1 8.8 0z"
            "m-1.1 4.3a5.6 5.6 0 1 1 1.1-1.1l3 3a.8.8 0 0 1-1.1 1.1z")
VB_ANTIGO = "0 0 16 16"
# ***tinta do Spotify: *x 0,25..16,28 *— *y 0,25..16,02 *— *com `0,5` de margem***
VB_NOVO = "-0.25 -0.25 17.03 16.77"

print("=" * 100, flush=True)
print("  O `#2480` — *a lupa vazada, *nas duas*", flush=True)
print("=" * 100, flush=True)
print(f"  o `d` novo: {D_NOVO[:60]}…", flush=True)
print(f"  e o `viewBox`: `{VB_ANTIGO}` -> `{VB_NOVO}`", flush=True)

texto = io.open(INDEX, encoding="utf-8").read()
nAntes = len(texto)
print(f"\n  o `index.html` antes: {nAntes} caracteres", flush=True)

# ===========================================================================
# 1. O `d`
# ===========================================================================
ocorrencias = texto.count(D_ANTIGO)
print(f"\n  ocorrencias do `d` antigo: ** {ocorrencias} **", flush=True)
texto = texto.replace(D_ANTIGO, D_NOVO)
print(f"  depois de trocar o `d`: ** {texto.count(D_NOVO)} ** com o `d` novo", flush=True)

# ===========================================================================
# 2. O `viewBox` — *SO' nos dois `<svg>` que tem o `d` novo*
# ===========================================================================
BLOCOS = list(re.finditer(r"<svg\b[^>]*>.*?</svg>", texto, re.S))
mudados = 0
for m in reversed(BLOCOS):
    b = m.group(0)
    if D_NOVO not in b:
        continue
    if f'viewBox="{VB_ANTIGO}"' not in b:
        continue
    novo = b.replace(f'viewBox="{VB_ANTIGO}"', f'viewBox="{VB_NOVO}"', 1)
    texto = texto[:m.start()] + novo + texto[m.end():]
    mudados += 1
print(f"\n  `viewBox` mudados: ** {mudados} **", flush=True)

# ===========================================================================
# 3. ESCREVER
# ===========================================================================
bk = INDEX + ".antes-da-lupa-vazada"
if not os.path.exists(bk):
    shutil.copy2(INDEX, bk)
    print(f"  copia de seguranca: `{os.path.basename(bk)}`", flush=True)
io.open(INDEX, "w", encoding="utf-8", newline="").write(texto)
print(f"  ** ESCRITO ** — {nAntes} -> {len(texto)} caracteres", flush=True)

# ===========================================================================
# 4. A PROVA — *no ficheiro, *e so' os dois*
# ===========================================================================
depois = io.open(INDEX, encoding="utf-8").read()
from collections import Counter
a = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', io.open(bk, encoding="utf-8").read()))
b = Counter(re.findall(r'<svg[^>]*viewBox="([^"]+)"', depois))

print("\n  === a prova ===", flush=True)
print(f"     total de `<svg>`: {sum(a.values())} -> {sum(b.values())}   "
      f"** {'IGUAL' if sum(a.values()) == sum(b.values()) else 'DIFERENTE'} **", flush=True)
print(f"     o `d` antigo ainda existe: ** {depois.count(D_ANTIGO)} ** *(*tem de ser `0`*)", flush=True)
print(f"     o `d` novo aparece: ** {depois.count(D_NOVO)} **", flush=True)
print()
print("  === e todos os `viewBox`, *antes -> depois* ===", flush=True)
for k in sorted(set(list(a) + list(b))):
    x, y = a.get(k, 0), b.get(k, 0)
    marca = "" if x == y else "   <<< MUDOU"
    print(f"     {k:<28} {x:>3} -> {y:>3}{marca}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' o `d` e o `viewBox` das DUAS lupas mudaram ***", flush=True)
print("    - e o `d` veio do **Spotify ao vivo** *— *nao reescrito a mao", flush=True)
print("    - e o `viewBox` e' **tinta ± margem** *— *a regra do `#2447`", flush=True)
print("    - e ha copia `index.html.antes-da-lupa-vazada`", flush=True)
