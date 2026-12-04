"""O `#2137` — *a sidebar desce com a barra da janela.*

=============================================================================
E O `#2135` — *e sao so DOIS os `fixed` do topo*
=============================================================================
***MEDIDO na ronda 37, listando todos os `position: fixed` com `top` pequeno:***

    `div#janela-barra` ... `0,0 1905x34`  *`top: 0`*    *`z 200`*  *— *a barra nova
    `aside.sidebar` .... `8,8 282x922`   *`top: ** 8px **`*  *`z 30`*  *— *e esta

> ### ***"E o `#2132`: *a `sidebar` tem `top: 8px` porque nasceu **antes** de
> ### haver barra — *e o `padding-top` do `body` **nao a move**, *porque ela e
> ### `fixed` e ignora o fluxo."***
>
> ### ***"E o `?` que eu andava a perseguir era o **logo** dela a espreitar por
> ### baixo da barra — *as barrinhas do logo, *que a esta escala se leem como
> ### tres riscos."***

***E a cura e uma constante*** *— *`--altura-da-barra` — *para nao haver dois
numeros sobre a mesma altura: *um no `padding` do `body`, *outro no `top` da
`sidebar`.*

***E escreve so o que muda*** *— *acrescenta ao fim do `styles.css`.*
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2137` — *e o que e `fixed` do topo DESCE com a barra*

   ==========================================================================
   ***MEDIDO na ronda 37*** *— *todos os `position: fixed` com `top < 60`:*

       `div#janela-barra` ... `0,0 1905x34`  *`top: 0`*    *ok — e a barra*
       `aside.sidebar` .... `8,8 282x922`   *`top: ** 8px **`*  *— *e esta*

   > ### ***"E o `#2132`: *a `sidebar` nasceu com `top: 8px` **antes** de haver
   > ### barra — *e o `padding-top` do `body` **nao a move**: *ela e `fixed`,
   > ### *e um `fixed` ignora o fluxo."***

   > ### ***"E era **isto** o `?` que eu persegui por sete rondas: *o **logo**
   > ### da sidebar a espreitar por baixo da barra *— *as barrinhas do logo,
   > ### *que a esta escala se leem como tres riscos."***

   --------------------------------------------------------------------------
   POR QUE UMA VARIAVEL, E NAO `42px` ESCRITO A MAO
   --------------------------------------------------------------------------
   ***A altura da barra ja aparece no `padding-top` do `body`.*** *Escreve-la
   outra vez aqui seriam **dois numeros sobre a mesma altura** — *e no dia em
   que um mudasse, *o outro ficava errado em silencio. *E o defeito que este
   app mais tem (`#447`: *um sitio so a saber).*
   ========================================================================== */
:root { --altura-da-barra: 34px; }
body.tem-barra-da-janela { padding-top: var(--altura-da-barra); }
/* **E o `fixed` do topo desce o mesmo tanto** — *e nao o que o `body` tem.* */
body.tem-barra-da-janela .sidebar {
  top: calc(8px + var(--altura-da-barra));
  /* *E a altura encurta, *senao o fundo dela sai pela janela abaixo.* */
  max-height: calc(100vh - 8px - var(--altura-da-barra) - 8px);
}
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
cha, fec = antes.count("{"), antes.count("}")
print(f"  antes: {len(antes)} caracteres, chaves {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

cha2, fec2 = depois.count("{"), depois.count("}")
print(f"  depois: {len(depois)} caracteres, chaves {cha2}/{fec2} {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")
