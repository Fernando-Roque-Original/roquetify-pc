"""O `#2558` — *a luz do `#vtr-letra` na vitrine.*

=============================================================================
O PEDIDO
=============================================================================
> ### ***«quando clicamos ne aparecer as letras o botao fica mais claro, porem se
> ### ja tivermos deixado as letras abertas e sair da vitrine e voltar o botao
> ### volta desligado sem luz porem as letras la ... arrumar isso e sincronizar
> ### a acao com o botao e a luz»***

=============================================================================
A CAUSA — *medida, *e nao derivada*
=============================================================================
***`styles.css` `L3729`:***

    `.player-tools .icon-button[aria-pressed="true"] { color: var(--text); background: var(--highlight); }`

***E o `#vtr-letra` esta' no `.vitrine-transporte`*** *(`index.html` `L976`) —
*que **nao** e' `.player-tools` *— *logo a regra **nao o apanha**.

***E medido no DOM (`#2557`):***

    ** `vtr-letra` ** ... `pressed= ** true **`  cor= ** rgb(255,255,255) **  fundo= ** rgba(0,0,0,0) ** ❌
    ** `vtr-disco` ** ... `pressed= ** true **`  cor= ** rgb(255,255,255) **  fundo= ** rgba(0,0,0,0) ** ❌
    ** `lyrics-toggle` ** *(*o dock*) ** `pressed= ** true **`  fundo= ** rgb(42,26,82) ** ✅
    ** `disco-toggle` ** *(*o dock*) ** . `pressed= ** true **`  fundo= ** rgb(42,26,82) ** ✅

    ** `--highlight` ** = ** `#2a1a52` ** *(*= `rgb(42,26,82)` — *a cor exacta*)
    ** `--text` ** ...... = ** `#ffffff` **
    ** e o `border-radius` ** *— *`50%` ** em todos** *— *nao precisa de ser repetido

> ### ***"E o `#2557`: *e a conta fecha: *`rgb(42,26,82)` e' `#2a1a52` *— *o
> ### `--highlight` *— *e o `vtr-letra` esta' **aceso na cor** e **apagado no
> ### fundo**."***
>
> ### ***"E e' a **dois** botoes, *nao um: *o `vtr-letra` **e** o `vtr-disco`
> ### *— *os dois com `pressed=true` e fundo transparente. *E' a `#243` a mostrar
> ### o segundo caso."***
>
> ### ***"E a sincronizacao do `aria-pressed` **ja' esta' feita** *— *o
> ### `espelharOsControlesNaVitrine` (`app.js` `L7106`) copia-o do dock, *e medido
> ### da' `true` nos dois. *O que **falta** e' o **CSS** que o desenha."***

=============================================================================
O QUE ESTA SONDA FAZ — *a copia exacta da regra que ja' existe*
=============================================================================
    `.vitrine-transporte .icon-button[aria-pressed="true"] {
       color: var(--text);
       background: var(--highlight);
     }`

> ### ***"E e' a `#176`: *a regra certa **ja' existe** (`L3729`) — *ela so' fala
> ### do `.player-tools`. *Falta a **mesma** para o `.vitrine-transporte`."***
>
> ### ***"E corrige **os dois** *(`#243`): *o `vtr-letra` **e** o `vtr-disco`
> ### *— *que tem o **mesmo** defeito. *Ter um aceso e o outro nao seria estranho."***
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSS = os.path.join(RAIZ, "styles.css")

print("=" * 100, flush=True)
print("  O `#2558` — *a luz do botao da letra na vitrine*", flush=True)
print("=" * 100, flush=True)

texto = io.open(CSS, encoding="utf-8").read()
nAntes = len(re.findall(r"[^{}]+\{[^{}]*\}", texto))
print(f"\n  o `styles.css` antes: {len(texto)} caracteres, {nAntes} regras", flush=True)

REGRA = """

/* ==========================================================================
   O `#2558` — *a luz dos botoes da VITRINE*

   ==========================================================================
   ***MEDIDO no DOM (`#2557`), com as letras JA' abertas:***

       ** `#vtr-letra` ** ...... `aria-pressed= ** true **`  fundo= ** `rgba(0,0,0,0)` ** ❌
       ** `#vtr-disco` ** ...... `aria-pressed= ** true **`  fundo= ** `rgba(0,0,0,0)` ** ❌
       ** `#lyrics-toggle` ** ... *(*o dock*) ** `aria-pressed= ** true **`  fundo= ** `rgb(42,26,82)` ** ✅
       ** `#disco-toggle` ** .... *(*o dock*) ** `aria-pressed= ** true **`  fundo= ** `rgb(42,26,82)` ** ✅

   ***E a causa e' uma so':*** *a regra que pinta o fundo e a `L3729`*

       `.player-tools .icon-button[aria-pressed="true"] { … background: var(--highlight); }`

   *— *e o `#vtr-letra` esta' no **`.vitrine-transporte`** *(`index.html` `L976`),
   *que **nao** e' `.player-tools`. *Logo a regra **nao o apanha**.*

   > ### ***"E o operador descreveu-o com precisao: *«deixar as letras abertas e
   > ### sair da vitrine e voltar, *o botao volta desligado sem luz **porem as
   > ### letras la**»."***
   >
   > ### ***"E a **sincronizacao** ja' estava feita: *o
   > ### `espelharOsControlesNaVitrine` (`app.js` `L7106`) copia o `aria-pressed`
   > ### do dock *— *e medido da' `true` nos **dois**. *O estado estava certo; *o
   > ### que faltava era o **CSS** que o desenha."***

   --------------------------------------------------------------------------
   E E' A **MESMA** REGRA, *para o outro contentor*
   --------------------------------------------------------------------------
   ***`--highlight` e' `#2a1a52`*** *= `rgb(42, 26, 82)` — *a cor exacta dos do
   dock. *E o `border-radius: 50%` ja' vem do `.icon-button`, *logo nao se repete.*

   ***E corrige os **DOIS** (`#243`):*** *o `#vtr-letra` **e** o `#vtr-disco`,
   *que tem o mesmo defeito. *Ter um aceso e o outro apagado seria estranho.
   ========================================================================== */
.vitrine-transporte .icon-button[aria-pressed="true"] {
  color: var(--text);
  background: var(--highlight);
}
"""

depois = texto.rstrip() + "\n" + REGRA
io.open(CSS, "w", encoding="utf-8", newline="").write(depois)

lido = io.open(CSS, encoding="utf-8").read()
nDepois = len(re.findall(r"[^{}]+\{[^{}]*\}", lido))
cha, fec = lido.count("{"), lido.count("}")
print(f"\n  regras: {nAntes} -> ** {nDepois} ** *(*+{nDepois - nAntes}*)", flush=True)
print(f"  chaves: {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}", flush=True)

# ***e a regra irma', *para comparar***
irma = re.search(r'\.player-tools \.icon-button\[aria-pressed="true"\]\s*\{([^}]*)\}', lido)
nova = re.search(r'\.vitrine-transporte \.icon-button\[aria-pressed="true"\]\s*\{([^}]*)\}', lido)
print(f"\n  === e as duas regras, *lado a lado* ===", flush=True)
if irma and nova:
    a = " ".join(irma.group(1).split())
    b = " ".join(nova.group(1).split())
    print(f"     `.player-tools …` ....... `{a}`", flush=True)
    print(f"     `.vitrine-transporte …` . `{b}`", flush=True)
    print(f"     ** sao iguais: ** {a == b}", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** uma regra acrescentada ** *— *e e' copia da que ja' existia", flush=True)
print("    - e **nao** mexi no `app.js` *— *o `aria-pressed` ja' sincronizava", flush=True)
print("    - e **nao** mexi no `index.html`", flush=True)
print("    - e usa **`var(--highlight)`** *— *a mesma variavel do dock, *nao uma cor copiada a mao", flush=True)
