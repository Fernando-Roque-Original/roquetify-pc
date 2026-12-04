"""O `#2169` — *fecha a caixa do `body`, e o vao dos `21` px desaparece.*

=============================================================================
A ARITMETICA, PROVADA POR DOIS CAMINHOS INDEPENDENTES
=============================================================================
***O sub-agente B chegou a ela lendo o CSS; e eu medi-a no DOM.*** *Os dois
deram o mesmo numero: **`21`** — *e o `shell` a `y = 55` em vez de `34`.*

    ** L400 ... `body { min-height: 100vh }`
    ** L395 ... `* { box-sizing: border-box }`
    ** e o `padding-top: 34px` (da barra da janela)

    *Com `border-box`, o `min-height: 100vh` vale para a caixa de **borda**,
    *e o `padding-top` **soma por fora** *— *logo o `body` acaba com
    `100vh + 34` *— *e o `.desktop-shell` (filho de bloco estatico) comeca
    `21` px **abaixo** do topo da content box: *`34 + 21 = 55`.*

> ### ***"E o `#2166`: *e eu tinha contado o `padding-top: 8px` do shell
> ### **duas vezes** *— *uma como deslocamento, *outra como padding interno —
> ### *e dai os «`13` px», *que **nao existem** como caixa. *O
> ### `getBoundingClientRect` devolve a **borda**, *que ja inclui o padding."***

=============================================================================
A CORRECCAO — *e o valor da barra entra DENTRO dos `100vh`*
=============================================================================
***Soma-se o mesmo `34` ao `min-height`*** *— *e com `border-box` o padding
passa a caber **dentro** dessa altura:

    `body` = `(100vh + 34)` *— *e o `padding-top: 34` entra dentro
    content box = `y 34 .. y (100vh + 34)` *— *altura = `100vh`
    `.desktop-shell` = `calc(100vh - 34)` *— *comeca a `34` *e acaba a `100vh`
    ** a folga: `0` **

> ### ***"E a regra da altura (`#2157`) **fica**, *porque o shell continua a
> ### precisar de descontar a barra *— *e o que faltava era o **pai** nao ter
> ### folga."***

***E o `overflow: hidden`*** *— *porque sem ele o `body` fica `34` px mais alto
que a janela *e aparece uma barra de rolagem vertical de `34` px. *O scroll do
app vive no `.workspace`, *que ja tem `overflow-y: auto`.*

***Escreve ao FIM do `styles.css`.***
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2169` — *fecha a caixa do `body`, e o vao dos `21` px desaparece*

   ==========================================================================
   ***A aritmetica, provada por dois caminhos independentes:*** *eu medi-a no
   DOM, *e o sub-agente B leu-a no CSS *— *e os dois deram **`21`**, *com o
   `.desktop-shell` a `y = 55` em vez de `34`.*

       L400 ... `body { min-height: 100vh }`
       L395 ... `* { box-sizing: border-box }`
       *+* o `padding-top` da barra da janela (`var(--altura-da-barra)`)

   > ### ***"E o `#2166`: *com `border-box`, o `min-height: 100vh` vale para a
   > ### caixa de **borda**, *e o `padding-top` **soma por fora** — *logo o
   > ### `body` acaba com `100vh + 34`, *e o `.desktop-shell` (filho de bloco
   > ### estatico) comeca **`21` px abaixo** do topo da content box."***

   > ### ***"E eu tinha contado o `padding-top: 8px` do shell **duas vezes** —
   > ### *e dai os «`13` px», *que **nao existem** como caixa: *o
   > ### `getBoundingClientRect` devolve a **borda**, *que ja inclui o
   > ### padding."***

   --------------------------------------------------------------------------
   A CONTA, DEPOIS DESTA REGRA
   --------------------------------------------------------------------------
       `body` = `(100vh + 34)` com `border-box` *— *o padding cabe **dentro**
       content box = `y 34 .. y (100vh + 34)` *— *altura = **`100vh`**
       `.desktop-shell` = `calc(100vh - 34)` *(`#2157`)* *— *comeca a **`34`**
       ** folga: `0` **

   ***E o `overflow: hidden` fecha a outra metade:*** *sem ele o `body` fica
   `34` px mais alto que a janela *e aparece uma barra de rolagem vertical de
   `34` px. *O scroll do app vive no `.workspace`, *que ja tem
   `overflow-y: auto` — *e nao no `body`.*
   ========================================================================== */
body.tem-barra-da-janela {
  min-height: calc(100vh + var(--altura-da-barra));
  padding-top: var(--altura-da-barra);
  overflow: hidden;
}
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
cha, fec = antes.count("{"), antes.count("}")
print(f"  antes: {len(antes)} caracteres, chaves {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

cha2, fec2 = depois.count("{"), depois.count("}")
print(f"  depois: {len(depois)} caracteres, chaves {cha2}/{fec2} {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")
