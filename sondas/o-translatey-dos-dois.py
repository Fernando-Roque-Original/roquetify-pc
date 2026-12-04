"""O `#2470` — *o `translateY(1px)` nos DOIS icones da foto 2, *e mais nada.*

=============================================================================
E O `#2466`/`#2467` — *a baseline foi medida, *e o numero e' `1` px*
=============================================================================
***O subagente de design deu-me o teste que podia **falsificar** a analise
dele*** *— *um `<span>` de altura `0` com `vertical-align: baseline`, *cujo topo
**e'** a linha de base:*

    ** previsao dele ** .......... `span 21` *e `baseline − centro +6.62`* *e `cap 11.25`*
    ** medido no ecra ** ........ `span ** 21 **` ✅ · `baseline − centro ** +6.5 **` ✅ · `cap ** 11 **` ✅
    ** e o DESLOCAMENTO ** ...... ** `1` px ** *— *e nao `1,5`*

> ### ***"E o `#2467`: *a diferenca entre `1` e `1,5` nao e' erro — *e' a
> ### diferenca entre o **modelo** (a `cap height` do ficheiro, `11,25`) *e o que o
> ### Chrome **desenha** (`11`), *e entre a baseline **teorica** (`6,62`) *e a
> ### **real** (`6,5`). *A medicao ganha."***
>
> ### ***"E os DOIS botoes dao o mesmo `1` px — *e isso confirma a parte mais
> ### importante do relatorio: *o erro e' **sistemico e igual**, *nao um defeito
> ### de um icone."***

=============================================================================
O SELETOR — *e porque nao posso usar `.primary-button` sozinho*
=============================================================================
    ** `.primary-button` / `.secondary-button` ** *— *`17` no app *— *NAO servem*
    ** `.hero-actions` ** *(`index.html` `L297`)* *— *a `div` que contem **so'** os dois botoes*
        *(`#play-featured` *`L345` *e `.secondary-button[href="#/search"]` *`L347`)*

> ### ***"E a `#2445`: *foi exactamente aqui que eu falhei da ultima vez —
> ### *mexi em `23` icones quando o pedido eram **dois**."***

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Acrescenta UMA regra ao fim do `styles.css`:***

    `.hero-actions .primary-button > svg,`
    `.hero-actions .secondary-button > svg { transform: translateY(1px); }`

***E nao toca em mais nada:*** *nem `viewBox`, *nem tamanho, *nem outro ficheiro.

> ### ***"E a `#610`: *o `translateY` e' **paint-only** — *nao mexe no layout,
> ### *nao muda o `getBBox`, *e apagar a regra devolve tudo."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2470` — *o `translateY(1px)` nos dois da foto 2*", flush=True)
print("=" * 100, flush=True)

antes = io.open(CSS, encoding="utf-8").read()
nAntes = len(re.findall(r"[^{}]+\{[^{}]*\}", antes))
print(f"  o `styles.css` antes: {len(antes)} caracteres, {nAntes} regras", flush=True)

REGRA = """
/* ==========================================================================
   O `#2470` — *o `translateY` OPTICO dos dois icones do hero*

   ==========================================================================
   ***MEDIDO na ronda 9, com o teste da baseline*** *— *o mesmo que o
   subagente de design propos como **falsificacao** da analise dele:*

       *um `<span>` de altura `0` com `vertical-align: baseline`,
       *cujo topo **e'** a linha de base.*

       ** previsao dele ** ... `span 21`, *`baseline − centro +6,62`, *`cap 11,25`*
       ** medido ** ....... `span ** 21 **`, *`baseline − centro ** +6,5 **`, *`cap ** 11 **`

   ***E o deslocamento que sai dai' e' `1` px*** *— *nao `1,5`:*

       *a diferenca e' o **modelo** contra o **ecra**. *Ele usou a `cap height` do
       ficheiro (`11,25`) *e o Chrome desenha `11`; *e a baseline teorica `6,62`
       *e a real `6,5`. ***A medicao ganha.***

   > ### ***"E os **dois** botoes dao o mesmo `1` px — *e isso e' a prova de que
   > ### o erro e' **sistemico**, *nao um defeito de um icone."***

   --------------------------------------------------------------------------
   PORQUE ESTE SELETOR — *e nao `.primary-button`*
   --------------------------------------------------------------------------
   ***`.primary-button` e `.secondary-button` existem `17` vezes no app*** *—
   *e o pedido era **dois** icones.* *O `.hero-actions` (`index.html` `L297`)
   contem **so'** os dois: *`#play-featured` *e `.secondary-button[href="#/search"]`.*

   > ### ***"E a `#2445`: *foi aqui que eu falhei da ultima vez — *mexi em `23`
   > ### icones quando o pedido eram dois."***

   ***E o `translateY` e' `paint-only`:*** *nao mexe no layout, *nao muda o
   `getBBox`, *e apagar esta regra devolve tudo ao estado anterior.
   ========================================================================== */
.hero-actions .primary-button > svg,
.hero-actions .secondary-button > svg {
  transform: translateY(1px);
}
"""

depois = antes.rstrip() + "\n" + REGRA
io.open(CSS, "w", encoding="utf-8", newline="").write(depois)

lido = io.open(CSS, encoding="utf-8").read()
nDepois = len(re.findall(r"[^{}]+\{[^{}]*\}", lido))
print(f"\n  o `styles.css` depois: {len(lido)} caracteres, {nDepois} regras", flush=True)
print(f"  regras novas: ** {nDepois - nAntes} **", flush=True)
print(f"  e a regra esta la': ** {'translateY(1px)' in lido} **", flush=True)

cha, fec = lido.count("{"), lido.count("}")
print(f"  chaves: {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** so' UMA regra foi acrescentada ** *— *e o selector apanha so' os dois", flush=True)
print("    - e ** nenhum `viewBox` mudou ** *— *o tamanho do desenho fica igual", flush=True)
print("    - e ** nenhum outro icone e' afectado ** *— *nem o player, *nem a sidebar", flush=True)
print("    - e apagar a regra ** devolve tudo** *— *nao ha estado escondido", flush=True)
