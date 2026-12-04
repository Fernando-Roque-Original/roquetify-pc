"""O `#2104` — *a regra que PINTA o `□` maximizado.*

***A guarda `os-botoes-que-ligam` apanhou-o:***

    «botao(oes) que ligam sem se ver — *o `aria-pressed` muda e o ecra nao*»

> ### ***"E o `#2104`: *e a guarda apanhou um defeito **meu** — *nao um
> ### falso-positivo: *o `□` tinha `aria-pressed` e **nenhuma** regra que o
> ### pintasse."***

***E o estado tem de se ver SEM o rato*** *(`#205`/`#206`) — *e a marca e o
**fundo**, *como no `.text-button` ligado.*

***E ele diz duas coisas de uma vez:*** *o **fundo** diz «a janela esta
maximizada» *e o **icone** diz «o proximo clique restaura» *— *e o `app.js`
troca o `aria-label` e o `title` a acompanhar.*
"""
import io
import os
import re

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2104` — *e o `□` LIGADO tem de se VER*

   ==========================================================================
   ***A guarda `os-botoes-que-ligam` disse:***

       «botao(oes) que ligam sem se ver — *o `aria-pressed` muda e o ecra nao*»

   > ### ***"E o `#2104`: *e a guarda apanhou um defeito **meu** — *nao um
   > ### falso-positivo: *o `□` tinha `aria-pressed` e **nenhuma** regra que o
   > ### pintasse."***

   ***E o estado tem de se ver SEM o rato*** *(`#205`/`#206`) *— *e a marca e o
   **fundo**, *como no `.text-button` ligado.*

   ***E ele diz duas coisas de uma vez:*** *o **fundo** diz «a janela esta
   maximizada» *e o **icone** diz «o proximo clique restaura» *— *e o `app.js`
   troca o `aria-label` e o `title` a acompanhar.*
   ========================================================================== */
.janela-botao[aria-pressed="true"] {
  background: rgba(255, 255, 255, 0.14);
  color: var(--text);
}
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
cha, fec = antes.count("{"), antes.count("}")
print(f"  antes: {len(antes)} caracteres, chaves {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

cha2, fec2 = depois.count("{"), depois.count("}")
print(f"  depois: {len(depois)} caracteres, chaves {cha2}/{fec2} {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")
n = len(re.findall(r"[^{}]+\{[^{}]*\}", depois))
print(f"  regras (aprox): {n}")
