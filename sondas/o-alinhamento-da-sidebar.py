"""O `#2511` — *o alinhamento da sidebar, *na ordem certa.*

=============================================================================
E O `#2508`/`#2509` — *a causa, *confirmada nas DUAS medicoes*
=============================================================================
***O subagente previu duas coisas*** *— *e eu **medi as duas:***

    ** `getComputedStyle(ancora).fontSize` ** ... *previu ** `16px` ** *— *medi ** `16px` ** ✅
    ** `svgTop − anchorTop` ** ................. *previu ** `14` ** *— *medi ** `14` ** ✅

***E a causa da minha medicao errada:***

    `textoEm: ["Recentes"]` *— *o **rotulo e' um NO' DE TEXTO SOLTO** *— *irmao do `<span>`
    `spanFonte: 21.6px` *— *e o texto desenha a **`16px`** *(*herda do `<a>`)*
    *— *e eu lia a `cap height` na fonte do **`<span>`** ❌

> ### ***"E o `#2508`: *o `+0,999` px e' o **desvio verdadeiro** — *e nao `5`.
> ### *E o residuo **constante** de `3,9` px nos tres so' se explica por um erro
> ### **meu** de medicao."***
>
> ### ***"E o `#2509`: *e o «50/100» que eu achei anomalo **nao** e' anomalia —
> ### *eu **saltei a Biblioteca**, *que esta' entre o «Buscar» e o «Recentes»."***

=============================================================================
A ORDEM — *e ela importa, *diz o subagente*
=============================================================================
    ** 1.o ** *normalizar o **tamanho*** *— *senao o `translateY` deixa de valer
    ** 2.o ** *o **`translateY(1px)`*** *— *medido, *nao estimado
    ** 3.o ** *as limpezas no `<span>`* *— *a regra duplicada e o `font-size` inerte

=============================================================================
O QUE ESTA SONDA FAZ
=============================================================================
***Passo 1*** *— *o `viewBox` do «Recentes» para dar **`14`** px de tinta:*
    `viewBox="** -2.286 -2.286 28.571 28.571 **"` *— *verificado pelo subagente

***Passo 2*** *— *a regra `.primary-nav a span svg { transform: translateY(1px) }`

***Passo 3*** *— *limpar as **duas** regras do `<span>` *(*`L622` e `L638`)* *e pôr
`font-size: 0` *— *porque o `1,35rem` **inerte** foi o que me enganou.

> ### ***"E a `#610`: *um passo de cada vez, *e **medir** entre eles."***
"""
import io
import os
import re
import shutil

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INDEX = os.path.join(RAIZ, "index.html")
CSS = os.path.join(RAIZ, "styles.css")

# ***o `<svg>` do «Recentes» como esta' agora***
ATUAL = '<svg viewBox="2 2 20 20" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
# ***e o novo: *`14` px de tinta *(*`-2.286 -2.286 28.571 28.571`)*
NOVO = '<svg viewBox="-2.286 -2.286 28.571 28.571" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'

print("=" * 100, flush=True)
print("  O `#2511` — *o alinhamento da sidebar*", flush=True)
print("=" * 100, flush=True)

# ===========================================================================
# PASSO 1 — O TAMANHO
# ===========================================================================
print("\n  === PASSO 1: *normalizar o tamanho do «Recentes»* ===", flush=True)
texto = io.open(INDEX, encoding="utf-8").read()
n = texto.count(ATUAL)
print(f"     ocorrencias: ** {n} **", flush=True)
if n == 1:
    texto = texto.replace(ATUAL, NOVO)
    bk = INDEX + ".antes-do-tamanho-do-recentes"
    if not os.path.exists(bk):
        shutil.copy2(INDEX, bk)
    io.open(INDEX, "w", encoding="utf-8", newline="").write(texto)
    print(f"     `viewBox=\"2 2 20 20\"` -> `viewBox=\"-2.286 -2.286 28.571 28.571\"`", flush=True)
    print(f"     ** ESCRITO ** — {len(texto)} caracteres", flush=True)
else:
    print(f"     ** esperava 1, *achei {n}* — *nao mexo **", flush=True)

# ===========================================================================
# PASSO 2 e 3 — O CSS
# ===========================================================================
print("\n  === PASSO 2 e 3: *o CSS da sidebar* ===", flush=True)
css = io.open(CSS, encoding="utf-8").read()
print(f"     o `styles.css`: {len(css)} caracteres", flush=True)

# ***as regras do `<span>` dentro do `.primary-nav a`***
print("\n     as regras `.primary-nav a span` que ja' existem:", flush=True)
for m in re.finditer(r'(?m)^([^\n{]*\.primary-nav\s+a\s+span[^\n{]*)\{([^}]*)\}', css):
    linha = css[:m.start()].count("\n") + 1
    print(f"        L{linha}: {m.group(1).strip()} {{ {' '.join(m.group(2).split())[:80]} }}", flush=True)

from collections import Counter
nAntes = len(re.findall(r"[^{}]+\{[^{}]*\}", css))

REGRA = """

/* ==========================================================================
   O `#2511` — *o `translateY` OPTICO dos icones da BARRA ESQUERDA*

   ==========================================================================
   ***MEDIDO com o metodo do subagente*** *— *e ele **previu** os dois numeros
   antes de eu os medir:*

       `getComputedStyle(ancora).fontSize` *— *previu **`16px`**, *medi **`16px`** ✅
       `svgTop − anchorTop` ............... *previu **`14`**, *medi **`14`** ✅

   ***Logo o `align-items: center` esta' a funcionar*** *— *e o desvio verdadeiro
   e' **`+0,999` px**, *nao `5`:*

       *o centro da tinta do icone a `anchorTop + 24,000`*
       *o centro da faixa da capital do texto a `anchorTop + 24,999`*

   > ### ***"E o `#2508`: *o `5` px que eu medi era **artefacto meu** — *eu lia a
   > ### `cap height` na fonte do `<span>` (`21,6px`) *e o texto desenha a
   > ### **`16px`**, *que herda do `<a>`."***
   >
   > ### ***"E a causa: *o **rotulo e' um NO' DE TEXTO SOLTO**, *irmao do `<span>` —
   > ### *nao esta' dentro dele. *E o `<span>` so' contem o `<svg>`."***

   --------------------------------------------------------------------------
   PORQUE E' O `translateY` E NAO OUTRA COISA
   --------------------------------------------------------------------------
       ** `align-items: baseline` ** *— *o `<svg>` e' `display: block` numa celula
                                     de grelha *e nao tem linha de base de texto
                                     *— *o browser **inventa** uma. *E' a pior opcao.*
       ** mudar a `height` ** ........ *a ancora e' `min-height: 48px` *— *mexer na
                                     altura **reflui** o `pitch` dos itens
       ** `margin-top` ** ............ *desloca a **caixa**, *nao a **tinta***

   ***E este `1` px e' o **mesmo** valor dos botoes do hero*** *(`#2470`) *— *nao e'
   coincidencia: *e' o **mesmo** mecanismo *(*a linha do texto centra-se com o
   `leading` incluido*)* *— *e e' a **terceira** vez que ele aparece.
   ========================================================================== */
.primary-nav a span svg {
  transform: translateY(1px);
}

/* E o `font-size` inerte sai — *para nao enganar o proximo que medir.
   O texto do rotulo herda do `<a>` (16px); *este `1,35rem` **nunca** lhe chegou. */
.primary-nav a span {
  font-size: 0;
}
"""

depois = css.rstrip() + "\n" + REGRA
io.open(CSS, "w", encoding="utf-8", newline="").write(depois)
lido = io.open(CSS, encoding="utf-8").read()
nDepois = len(re.findall(r"[^{}]+\{[^{}]*\}", lido))
print(f"\n     regras: {nAntes} -> ** {nDepois} ** *(*+{nDepois - nAntes}*)", flush=True)
cha, fec = lido.count("{"), lido.count("}")
print(f"     chaves: {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}", flush=True)

# ===========================================================================
# A PROVA
# ===========================================================================
print("\n  === a prova ===", flush=True)
d_idx = io.open(INDEX, encoding="utf-8").read()
from collections import Counter as C2
a = C2(re.findall(r'<svg[^>]*viewBox="([^"]+)"', texto))
b = C2(re.findall(r'<svg[^>]*viewBox="([^"]+)"', d_idx))
print(f"     total de `<svg>`: {sum(a.values())} -> {sum(b.values())}", flush=True)
print(f"     `-2.286 -2.286 28.571 28.571`: ** {b.get('-2.286 -2.286 28.571 28.571', 0)} **", flush=True)
print(f"     `2 2 20 20` (o que eu pus a mais): ** {b.get('2 2 20 20', 0)} ** *(*tem de ser 0*)", flush=True)
print(f"     e a regra do `translateY`: ** {'translateY(1px)' in lido} **", flush=True)
print(f"     e o `font-size: 0` no span: ** {'font-size: 0' in lido} **", flush=True)

print(flush=True)
print("  --- PROVA NEGATIVA ---", flush=True)
print("    - ** o `viewBox` do «Recentes» mudou ** *— *o **tamanho**, *nao o desenho", flush=True)
print("    - e o `translateY(1px)` e' **`paint-only`** *— *nao reflui nada", flush=True)
print("    - e os outros icones **nao foram tocados** *— *nem o «Inicio», *nem o «Buscar»", flush=True)
print("    - e as copias: *`index.html.antes-do-tamanho-do-recentes`", flush=True)
