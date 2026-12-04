"""O `#2172` — *e o `aside` `fixed` SAI do fluxo do grid.*

=============================================================================
E O `#2170`/`#2171` — *e as previsoes anteriores FALHARAM, e as duas medidas*
=============================================================================
***Duas correcções, cada uma com uma teoria, e as duas medidas:***

    ** a minha *** (`#2157`: *`height: calc(100vh - 34)`)*
       *resultado:* *a altura obedeceu (`1032` -> `998`) *e o `y` **ficou em `55`**
    ** a do sub-agente *** (`#2169`: *`min-height: calc(100vh + 34)`)*
       *resultado:* *o `body` obedeceu (`1087` -> **`1066`**) *e o `y` **ficou em `55`**

> ### ***"E as duas actuaram no **`body`** e na **altura** — *e o `y` nao mexeu —
> ### *logo o `55` **nao vem** de nenhum dos dois."***

=============================================================================
O CULPADO, NAS MEDIDAS
=============================================================================
    `aside.sidebar` .... `8, ** 42 **` 282x888   *`position: ** fixed **`*
    `div.workspace` .... `298, ** 63 **` 1599x990   *`grid-column: 2`*
    `grid-template-rows: `990px`   *— *UMA linha so, *de `990`*
    `.desktop-shell` ... `0, ** 55 **` 1905x998

***O `aside` e `position: fixed`*** *— *e um `fixed` **nao ocupa fluxo** em
condicoes normais.* *Mas ele e filho de um `display: grid` *— *e nesse caso o
navegador **ainda reserva-lhe uma celula** *— *e o `workspace` vai para a
**linha seguinte**, *e o grid **cresce** para as acomodar.*

> ### ***"E o `#2171`: *os `21` px sao **a linha que o `aside` ocupou** *— *mesmo
> ### sendo `fixed` *— *e o `workspace` foi empurrado para baixo."***
>
> ### ***"E era isto o `?` desde o principio: *o vao entre a barra (`34`) e o
> ### `.desktop-shell` (`55`)."***

=============================================================================
A CORRECCAO — *tirar o `aside` do grid, sem mexer no sitio onde ele esta*
=============================================================================
***`grid-area: none` NAO basta*** *— *um item de grid com `position: fixed` ja
esta fora do fluxo para **efeitos de pintura**, *e o problema e a **celula** que
lhe e reservada.* *O que tira a celula e **tira-lo da participacao no grid**:
*`display: contents` nao serve (perde a caixa), *e `position: absolute` tambem
nao (muda o referencial).*

***A forma limpa, e que nao mexe no resto:*** *dar ao `aside` a **mesma celula**
do `workspace` *— *`grid-area: 1 / 1` *— *para que os dois caiam na **linha 1** *e
o grid deixe de ter uma linha extra.*

> ### ***"E a `#610`: *uma regra, *e medir *— *o `.desktop-shell` tem de comecar
> ### a **`34`** *e o `.workspace` tambem."***
"""
import io
import os

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2172` — *e o `aside` `fixed` SAI do fluxo do grid*

   ==========================================================================
   ***Duas correccoes antes desta, *cada uma com uma teoria, *e as duas
   medidas:***

       ** `#2157` ** *(`height: calc(100vh - 34)`)*
           *a altura obedeceu (`1032` -> `998`) *e o `y` **ficou em `55`***
       ** `#2169` ** *(`min-height: calc(100vh + 34)`)*
           *o `body` obedeceu (`1087` -> **`1066`**) *e o `y` **ficou em `55`***

   > ### ***"E as duas actuaram no **`body`** e na **altura** — *e o `y` nao
   > ### mexeu — *logo o `55` **nao vem** de nenhum dos dois."***

   --------------------------------------------------------------------------
   O CULPADO, NAS MEDIDAS
   --------------------------------------------------------------------------
       `aside.sidebar` .... `8, ** 42 **` 282x888   *`position: ** fixed **`*
       `div.workspace` .... `298, ** 63 **` 1599x990   *`grid-column: 2`*
       `grid-template-rows: `990px`  *— *UMA linha, *de `990`*
       `.desktop-shell` ... `0, ** 55 **` 1905x998

   ***Um `fixed` nao ocupa fluxo*** *— *mas dentro de um `display: grid` o
   navegador **ainda lhe reserva uma celula** *— *e o `workspace` desce para a
   **linha seguinte** *— *e o grid **cresce** para as acomodar.*

   > ### ***"E o `#2171`: *os `21` px sao **a linha que o `aside` ocupou** *— *e
   > ### era **isto** o vao onde o `?` vivia desde o principio."***

   --------------------------------------------------------------------------
   A CORRECCAO — *os dois na MESMA celula*
   --------------------------------------------------------------------------
   ***`grid-area: none` nao bastava*** *— *tira-lo da pintura ele ja estava.
   *O que faltava era **nao reservar-lhe linha**: *pondo o `aside` em
   `grid-area: 1 / 1`, *ele e o `workspace` caem na **linha 1** *— *e o grid
   deixa de ter a linha extra que empurrava tudo para baixo.*

   ***E nao muda o sitio onde ele esta*** *— *porque ele e `fixed` e continua a
   ser posicionado pelo `top`/`left` que ja tem (`#2137`).*
   ========================================================================== */
.desktop-shell > .sidebar {
  grid-area: 1 / 1;
}
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
cha, fec = antes.count("{"), antes.count("}")
print(f"  antes: {len(antes)} caracteres, chaves {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

cha2, fec2 = depois.count("{"), depois.count("}")
print(f"  depois: {len(depois)} caracteres, chaves {cha2}/{fec2} {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")
