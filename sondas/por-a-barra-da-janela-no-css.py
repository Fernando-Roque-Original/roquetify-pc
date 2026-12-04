"""O `#2101` — acrescenta o CSS da barra da janela ao `styles.css`.

***O operador escolheu `frame: false`*** *— *e a janela perde a barra do
Windows, *e com ela o `?` (`#2098`).* *O que ela perde, esta barra devolve:
*arrastar, *minimizar, *maximizar, *fechar.*

***Escreve no FIM do ficheiro, e nao no meio*** *— *porque um `edit` a meio de
um CSS de `9000` linhas e o que me partiu o `main.mjs` na ronda 19.*
"""
import io
import re
import os

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2101` — A BARRA DA JANELA PROPRIA — *e ela existe porque `frame: false`*

   ==========================================================================
   > ### ***"frame: false — barra propria, como o Spotify"***

   ***E o `#2098` mediu porque:*** *a janela tinha `WS_CAPTION` e `WS_SYSMENU`,
   *e o `?` era o botao de ajuda dessa barra *— *do **Windows**, *nao do app.*

   --------------------------------------------------------------------------
   AS DUAS COISAS QUE UMA JANELA SEM MOLDURA PERDE — *e esta barra devolve*
   --------------------------------------------------------------------------
       ** ARRASTAR ** ... `-webkit-app-region: drag` na faixa *— *sem isto a
                          janela fica presa onde nasceu
       ** OS BOTOES ** ... e por isso os `<button>` levam `no-drag`: *sem isso
                          o clique vira **arrasto** e o botao nao carrega

   > ### ***"E o `#2102`: *uma janela sem barra e uma janela que so se mexe se
   > ### o app **deixar**."***
   ========================================================================== */
.janela-barra {
  position: fixed;
  inset: 0 0 auto 0;
  /* **Acima de tudo** — *inclusive do dock (`60`) e dos paineis (`61`, `70`).* */
  z-index: 200;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 34px;
  padding-left: 12px;
  color: var(--muted, #a9a9a9);
  background: var(--surface, #14101c);
  border-bottom: 1px solid var(--line, #2a2a2a);
  /* **A faixa inteira arrasta** — *e os botoes desfazem isso (`no-drag`).* */
  -webkit-app-region: drag;
  user-select: none;
}
.janela-barra[hidden] { display: none; }
.janela-marca {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
}
.janela-botoes { display: flex; height: 100%; }
.janela-botao {
  display: grid;
  place-items: center;
  width: 46px;
  height: 100%;
  color: inherit;
  background: none;
  border: 0;
  /* **O clique tem de ganhar ao arrasto** — *senao o botao nao carrega.* */
  -webkit-app-region: no-drag;
  cursor: pointer;
}
.janela-botao svg { width: 12px; height: 12px; }
.janela-botao:hover { background: rgba(255, 255, 255, 0.08); color: var(--text); }
.janela-botao:focus-visible { outline: 2px solid var(--accent, #8b7cf6); outline-offset: -2px; }
/* **O fechar e vermelho** — *como no Windows, para nao se carregar por engano.* */
.janela-botao--fechar:hover { background: #c42b1c; color: #fff; }
/* **O corpo desce 34 px quando a barra esta a vista** — *senao a barra tapa o
   topo do app. *E a classe e posta pelo `app.js`, *a partir da resposta do
   `roquetify:janela:estado` — *e nao por um seletor estrutural.* */
body.tem-barra-da-janela { padding-top: 34px; }
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
ab = antes.count("/*")
fe = antes.count("*/")
print(f"  antes: {len(antes)} caracteres   /* {ab}   */ {fe}   "
      f"{'OK' if ab == fe else '** DESEQUILIBRADO **'}")

# ***e o que me interessa mesmo: as CHAVES, que sao o que fecha as regras***
cha = antes.count("{")
fec = antes.count("}")
print(f"  chaves: {cha} abertas, {fec} fechadas   {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

print(f"  depois: {len(depois)} caracteres")
cha2 = depois.count("{")
fec2 = depois.count("}")
print(f"  chaves: {cha2} abertas, {fec2} fechadas   {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")

n = len(re.findall(r"[^{}]+\{[^{}]*\}", depois))
print(f"  regras (aprox): {n}   (a guarda ainda espera 872)")
