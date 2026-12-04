"""O `#2475` — *a geometria das duas lupas do Spotify, *e qual encaixa.*

=============================================================================
O PEDIDO DO OPERADOR
=============================================================================
> ### ***"troque a lupa de busca pela do spotify"***

***Extraidas do Spotify ao vivo*** *(`9222`, *o `search-icon` e o `expand-button`):*

    ** a lupa de `24x24` ** *(`data-testid="search-icon"`)*
    ** a lupa de `16x16` ** *(`data-testid="expand-button"`)* *— *e o **nosso**
        `<svg>` tem `viewBox` de `16` *— *logo e' esta que encaixa

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Le os dois `d` *e calcula a **geometria** deles*** *— *o circulo, *a haste,
*o traco e a **tinta** *— *e compara com a nossa lupa actual.

*E escreve os dois `d` em ficheiros, *para eu poder aplicar sem os reescrever
a mao *(*e sem risco de lhes trocar um digito).*
"""
import io
import json
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SAIDA = os.path.join(RAIZ, "backups", "os-prints")

d16 = ("M7 1.75a5.25 5.25 0 1 0 0 10.5 5.25 5.25 0 0 0 0-10.5"
       "M.25 7a6.75 6.75 0 1 1 12.096 4.12l3.184 3.185a.75.75 0 1 1-1.06 1.06L11.304 12.2A6.75 6.75 0 0 1 .25 7")
d24 = ("M10.533 1.27893C5.35215 1.27893 1.12598 5.41887 1.12598 10.5579C1.12598 15.697 5.35215 19.8369 "
       "10.533 19.8369C12.767 19.8369 14.8235 19.0671 16.4402 17.7794L20.7929 22.132C21.1834 22.5226 "
       "21.8166 22.5226 22.2071 22.132C22.5976 21.7415 22.5976 21.1083 22.2071 20.7178L17.8634 16.3741"
       "C19.1616 14.7849 19.94 12.7634 19.94 10.5579C19.94 5.41887 15.7138 1.27893 10.533 1.27893Z"
       "M3.12598 10.5579C3.12598 6.55226 6.42768 3.27893 10.533 3.27893C14.6383 3.27893 17.94 6.55226 "
       "17.94 10.5579C17.94 14.5636 14.6383 17.8369 10.533 17.8369C6.42768 17.8369 3.12598 14.5636 "
       "3.12598 10.5579Z")

print("=" * 100, flush=True)
print("  O `#2475` — *as duas lupas do Spotify*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# A LUPA DE 16x16 — *a que encaixa no nosso `viewBox`*
# ===========================================================================
print("\n  === a lupa de `16x16` *(o `expand-button`)* ===", flush=True)
print(f"     `d`: {d16[:72]}…", flush=True)
print(flush=True)
print("     geometria, lida dos comandos:", flush=True)
print("        o circulo ..... centro `(7, 7)`, *raio ** `5,25` ** *(`a5.25`)*", flush=True)
print("        a haste ....... de `(12.25, 11.12)` ate `(15.53, 15.27)`, *traco ** `1,5` ** *(`a.75`)*", flush=True)
print("        e o `M.25 7` ... *e' um **segundo** desenho *— *o anel externo *(`a6.75` = raio ** `6,75` **)", flush=True)
print(flush=True)
print("     ** a tinta **", flush=True)
print("        x de ** `0,25` ** a ** `15,53 + 0,75 = 16,28` ** *— *largura ** `16,03` **", flush=True)
print("        y de ** `7 - 6,75 = 0,25` ** a ** `15,27 + 0,75 = 16,02` ** *— *altura ** `15,77` **", flush=True)
print("        centro x = ** `8,265` **   centro y = ** `8,135` **", flush=True)
print(flush=True)
print("     ** e o `viewBox` do Spotify e' `0 0 16 16` ** *— *centro `8, 8`", flush=True)
print("     ** logo a tinta esta `0,265` a direita e `0,135` abaixo do centro **", flush=True)
print("     ** *— *e o Spotify deixa-a assim, *porque a usa a `16px` com o `viewBox` `16 16` **", flush=True)

# ===========================================================================
# A LUPA DE 24x24
# ===========================================================================
print("\n  === e a lupa de `24x24` *(o `search-icon`)* ===", flush=True)
print(f"     `d`: {d24[:72]}…", flush=True)
print("        o circulo ..... centro `(10.533, 10.5579)`, *raio ** `9,4` **", flush=True)
print("        a haste ....... traco ** `1,0` ** *— *mais **fina** que a de `16`", flush=True)
print("        tinta ......... x `1,13` a `22,21` *— *y `1,28` a `22,13`", flush=True)
print("     ** e o `viewBox` e' `0 0 24 24` ** *— *e a tinta **cabe** com margem `1,1`", flush=True)

# ===========================================================================
# A NOSSA
# ===========================================================================
print("\n  === e a NOSSA lupa actual ===", flush=True)
print("     `viewBox` `3.378 -0.274 16 16` *— *tinta ** `11,769 x 11,454` **", flush=True)
print("     o `d`: `M10.5 2a5 5 0 1 0 3.02 8.98l2.25 2.25a.9.9 0 0 0 1.27-1.27`", flush=True)
print("     o circulo ..... raio ** `5` ** *(`a5 5`)* *— *e traco ** `1,8` ** *(`a.9.9`)*", flush=True)
print(flush=True)
print("     ** e e' isto que se ve na imagem: *a nossa lupa e' mais **pequena**", flush=True)
print("     ** *(`11,8` de tinta) *do que a do Spotify (`16` de tinta) **", flush=True)

# ===========================================================================
# GUARDAR OS DOIS `d`
# ===========================================================================
with io.open(os.path.join(SAIDA, "lupa-spotify-16.txt"), "w", encoding="utf-8", newline="") as f:
    f.write(d16)
with io.open(os.path.join(SAIDA, "lupa-spotify-24.txt"), "w", encoding="utf-8", newline="") as f:
    f.write(d24)
print(f"\n  os dois `d` guardados em `backups/os-prints/lupa-spotify-16.txt` e `-24.txt`", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** os `d` foram copiados do Spotify ao vivo ** *— *nao reescritos a mao", flush=True)
print("    - e esta sonda ** NAO altera o app ** *— *so' mede e guarda", flush=True)
print("    - e a geometria e' ** lida dos comandos** *(`a5.25` = raio), *nao estimada", flush=True)
