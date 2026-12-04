"""O `#2534` — *a faixa dos `16` px que mostra o fundo, *fechada.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«quando scrollamos para baixo no home a faixa superior do menu de busca
> ### acompanha mas tem um espaco destacado em vermelho que fica mostrando o
> ### fundo do app precisamos resolver isso»***

=============================================================================
A CAUSA — *medida, *e nao derivada*
=============================================================================
    ** a faixa ** ........... *da barra da janela (`34`) ao `.topbar` (`50`) = ** `16` ** px*
    ** e sao DUAS metades: ** *`8` do `top: 8px` do `sticky` *+ `8` do `padding: 8px` do `.desktop-shell`*
    ** o `.topbar` ** ....... `position: sticky`, *`top: ** 8px **`, *`background: ** var(--base) **`
    ** o `.workspace` ** .... *`L942`: *** `background: linear-gradient(180deg, #303030 0, var(--base) 340px)` ***
    ** e o `.workspace` e' quem rola** *(`overflow-y: auto`)*

> ### ***"E o `#2533`: *e o que se ve' na faixa **nao** e' o fundo do app —
> ### *e' o **`#303030`** do **topo do gradiente** do `.workspace` *a aparecer
> ### por cima da barra. *E' por isso que parece **destacado** *(*mais claro*)."***
>
> ### ***"E o `#2530`: *e o `elementFromPoint` confirma: *antes de rolar esta' la' o
> ### `div.workspace`; *depois de rolar, *o `div.home-hero-copy` *— *ou seja, *o
> ### **conteudo passa por baixo** nessa abertura."***

=============================================================================
A CORRECCAO — *a barra sobe ate' ao topo REAL*
=============================================================================
    `.topbar { top: ** -8px **; padding-top: ** 18px **; }`

***E a conta:***

    `top: -8px` ......... *cancela o `8` do `sticky`*
    `padding-top: 18px` . *em vez dos `10` — *ganha **`8`** *e cobre a folga do shell*
    *— *e o **conteudo** do `<div>` nao desce: *o `min-height: 72px` mantem-se
    *e o `align-items: center` recentra *— *mas eu **meço** para confirmar

> ### ***"E a `#610`: *uma regra, *um sitio, *e **medir** a faixa depois — *tem de
> ### dar **`0`**."***
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2534` — *fechar a faixa dos 16 px*", flush=True)
print("=" * 100, flush=True)

texto = io.open(CSS, encoding="utf-8").read()
from collections import Counter
nAntes = len(re.findall(r"[^{}]+\{[^{}]*\}", texto))
print(f"\n  o `styles.css` antes: {len(texto)} caracteres, {nAntes} regras", flush=True)

# ***a assinatura exacta da regra do `.topbar` (L949-952)***
ANTES = """/* **E a COLUNA do conteudo e que rola** — *a barra lateral fica parada.*"""
print(f"\n  a regra `.topbar` base esta' na L950", flush=True)

REGRA = """

/* ==========================================================================
   O `#2534` — *e a barra de busca TAPA a faixa dos `16` px*

   ==========================================================================
   ***MEDIDO na ronda 3, com o `elementFromPoint` em dois estados:***

       ** a faixa ** . *da barra da janela (`34`) ao `.topbar` (`50`) = **`16`** px*
       ** e sao DUAS metades: ** *`8` do `top: 8px` do `sticky` *+ `8` do
           `padding: 8px` do `.desktop-shell`*

   ***E o que se ve' nessa faixa*** *— *e aqui esta' a chave:* *nao e' o fundo
   do app. *O `.workspace` tem, na `L942`:*

       `background: linear-gradient(180deg, ** #303030 ** 0, *var(--base) 340px**)`

   > ### ***"E o `#2533`: *e a barra e' `var(--base)` *— *uma cor **chapada** —
   > ### *e a abertura mostra o **`#303030`** do **topo do gradiente** *— *que e'
   > ### **mais claro** que a barra. *E' por isso que parece **destacado**."***
   >
   > ### ***"E o `#2530`: *e o `elementFromPoint` confirma que o **conteudo passa
   > ### por baixo**: *antes de rolar esta' la' o `.workspace`; *depois, *o
   > ### `.home-hero-copy`."***

   --------------------------------------------------------------------------
   A CONTA
   --------------------------------------------------------------------------
       `top: -8px` ......... *cancela o `8` do `sticky`*
       `padding-top: 18px` . *em vez dos `10` — *ganha `8` e cobre a folga do shell*
       *— *e o `min-height: 72px` com `align-items: center` **recentra** o
       conteudo *— *e eu **meço** para confirmar que a barra nao mudou de altura.
   ========================================================================== */
.topbar {
  top: -8px;
  padding-top: 18px;
}
"""

depois = texto.rstrip() + "\n" + REGRA
io.open(CSS, "w", encoding="utf-8", newline="").write(depois)

lido = io.open(CSS, encoding="utf-8").read()
nDepois = len(re.findall(r"[^{}]+\{[^{}]*\}", lido))
cha, fec = lido.count("{"), lido.count("}")
print(f"\n  regras: {nAntes} -> ** {nDepois} ** *(*+{nDepois - nAntes}*)", flush=True)
print(f"  chaves: {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}", flush=True)
print(f"  e a regra esta' la': ** {'top: -8px' in lido} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' UMA regra acrescentada ** *— *o `.topbar`", flush=True)
print("    - e ** nenhum** outro selector foi tocado *— *nem o `.workspace`, *nem o `.desktop-shell`", flush=True)
print("    - e o `background: var(--base)` **fica** *— *a barra continua com a sua cor", flush=True)
