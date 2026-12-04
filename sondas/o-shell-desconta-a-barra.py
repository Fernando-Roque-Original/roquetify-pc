"""O `#2157` — *a altura do `.desktop-shell` desconta a barra.*

=============================================================================
E A CONTA, MEDIDA NO DOM (ronda 44)
=============================================================================
    `100vh` medido .................. ** `1032` **  *(*igual ao `window.innerHeight`)*
    o `body` ........................ `1905x ** 1087 **`  *(*= `1032` + `34` de padding)*
    `#janela-barra` ................. `0,0 1905x34`
    `.desktop-shell` ................ `0, ** 55 ** 1905x ** 1032 **`

> ### ***"E o `#2155`: *o `shell` tem `height: 100vh = 1032` *— *e o
> ### `100vh` **nao conta** o `padding-top` do `body`."***
>
> ### ***"E o `#2156`: *`34 + 1032 = 1066` *— *e o `body` tem `1087` *— *e
> ### sobram **`21`** px *— *e sao exactamente os `21` que o `shell` desce
> ### (`55` em vez de `34`)."***

***E o vao dos `21` px e onde o `?` vive.***

***A cura usa a variavel que JA EXISTE*** *(`--altura-da-barra`, *34px) *— *e
nao um numero novo. *E a `#176`: *a peca esta no ficheiro.*

***E escreve ao FIM do `styles.css`*** *— *para nao repetir o `edit` a meio que
partiu o `main.mjs`.*
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2157` — *e o `.desktop-shell` desconta a barra na ALTURA*

   ==========================================================================
   ***A CONTA, medida no DOM na ronda 44:***

       `100vh` medido ........ ** `1032` **   *(*= `window.innerHeight`)*
       o `body` .............. `1905x ** 1087 **`  *(*= `1032` + `34` de padding)*
       `.desktop-shell` ...... `0, ** 55 ** 1905x ** 1032 **`

   > ### ***"E o `#2155`: *o `100vh` **nao conta** o `padding-top` do `body`
   > ### *— *e por isso o `shell` tem `1032` de altura **dentro** de um corpo
   > ### de `1087`."***

   > ### ***"E o `#2156`: *`34 + 1032 = 1066` *— *e sobram **`21`** px *— *e
   > ### sao exactamente os `21` que o `shell` desce (`55` em vez de `34`)."***

   ***E esse vao e onde o `?` vive.***

   --------------------------------------------------------------------------
   POR QUE A ALTURA, E NAO UM `margin-top`
   --------------------------------------------------------------------------
   ***Empurrar o `shell` para baixo com um `margin` fecharia o vao de cima e
   abriria outro em baixo*** *— *porque o `body` continuaria com `1087`.*
   *O que esta errado e a **altura**: *o `shell` pede `100vh`, *e o que ele tem
   disponivel sao `100vh - a barra`.*

   > ### ***"E a `#176`: *a variavel `--altura-da-barra` **ja existe** (no
   > ### `:root`, no fim deste ficheiro) *— *e faltava usa-la aqui."***
   ========================================================================== */
body.tem-barra-da-janela .desktop-shell {
  height: calc(100vh - var(--altura-da-barra));
}
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
cha, fec = antes.count("{"), antes.count("}")
print(f"  antes: {len(antes)} caracteres, chaves {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

cha2, fec2 = depois.count("{"), depois.count("}")
print(f"  depois: {len(depois)} caracteres, chaves {cha2}/{fec2} {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")
