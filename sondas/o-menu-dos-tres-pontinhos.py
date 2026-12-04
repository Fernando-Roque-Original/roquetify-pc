"""O `#2204` — *o CSS do menu dos tres pontinhos, no topo.*

=============================================================================
E O `#2202` — *os tres pontos do Spotify sao os do TOPO, a ESQUERDA*
=============================================================================
***O operador circulou-os a vermelho na imagem*** *— *ao lado das setas ‹ ›* *— *
*e disse:*

    > ### ***"eu queria no topo superior e nao nos 3 pontos que temos
    > ### inferiores ali o menu de ajuda, queria que nem no spotify so que
    > ### adaptado para nos"***

***E eu tinha lido «os 3 pontinhos» e ido buscar os outros*** *— *o
`more-button` da **barra do player** (`#2197`).*

=============================================================================
O QUE ESTE CSS ACRESCENTA
=============================================================================
    `.janela-esquerda` ... *a marca e os tres pontos, *a esquerda da barra*
    `.janela-botao--menu` *o botao dos tres pontos*
    `.menu-do-topo` ..... *o menu que ele abre *— *`absolute`, *colado a barra,
                          *com `z-index` acima de tudo, *e o **mesmo** aspecto
                          dos outros paineis (`--raised`, `--line`, sombra)*

> ### ***"E a `#2030`: *o menu **diz** o que faz: *«Ajuda e atalhos `F1`»,
> ### *«Sobre o Roquetify», *«Recarregar `F5`» *— *e nao um `?` vazio."***

***Escreve ao FIM do `styles.css`.***
"""
import io
import os

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CAMINHO = os.path.join(RAIZ, "styles.css")

CSS = """
/* ==========================================================================
   O `#2204` — O MENU DOS TRES PONTINHOS, *no topo*

   ==========================================================================
   > ### ***"eu queria no topo superior e nao nos 3 pontos que temos
   > ### inferiores ali o menu de ajuda, queria que nem no spotify so que
   > ### adaptado para nos"***

   ***E o `#2202`: *os tres pontos do Spotify sao os do **topo**, *a
   esquerda, *ao lado das setas de navegacao* *— *e eu tinha ido buscar os da
   **barra do player** (`#2197`), *que sao outros.*

   --------------------------------------------------------------------------
   AS PECAS
   --------------------------------------------------------------------------
       `.janela-esquerda` .... *a marca e os tres pontos, *a esquerda*
       `.janela-botao--menu` . *o botao *— *e leva `no-drag`, *senao o clique
                               vira **arrasto** da janela (`#2102`)*
       `.menu-do-topo` ....... *o menu *— *`absolute`, *colado a barra, *e com
                               o **mesmo** aspecto dos outros paineis*

   ***E o menu diz o que faz*** *— *«Ajuda e atalhos `F1`», *«Sobre o
   Roquetify», *«Recarregar `F5`»* *— *e nao um `?` vazio.*
   ========================================================================== */
.janela-esquerda {
  display: flex;
  align-items: center;
  gap: 4px;
}
.janela-botao--menu {
  width: 34px;
  /* *A roda do rato nao deve apanhar isto como zona de arrasto.* */
  -webkit-app-region: no-drag;
}
.janela-botao--menu[aria-expanded="true"] {
  background: rgba(255, 255, 255, 0.14);
  color: var(--text);
}
.menu-do-topo {
  position: fixed;
  /* **Colado a barra**, *a esquerda, *onde esta o botao.* */
  top: var(--altura-da-barra);
  left: 8px;
  /* **Acima da barra** *(`200`) *— *senao ficava por baixo dela.* */
  z-index: 210;
  min-width: 240px;
  display: grid;
  gap: 2px;
  padding: 6px;
  color: var(--text);
  background: var(--raised, #1f1f1f);
  border: 1px solid var(--line, #333);
  border-radius: 12px;
  box-shadow: var(--sombra-painel);
  -webkit-app-region: no-drag;
}
.menu-do-topo[hidden] { display: none; }
.menu-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 38px;
  padding: 4px 10px;
  font: inherit;
  font-size: .84rem;
  font-weight: 600;
  color: inherit;
  text-align: left;
  background: none;
  border: 0;
  border-radius: 8px;
  cursor: pointer;
}
.menu-item:hover { background: var(--highlight, #2e2e2e); }
.menu-item:focus-visible { outline: 2px solid var(--accent, #8b7cf6); outline-offset: -2px; }
.menu-item kbd {
  padding: 1px 5px;
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  color: var(--muted, #a9a9a9);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--line, #3a3a3a);
  border-bottom-width: 2px;
  border-radius: 5px;
}
.menu-separador {
  height: 1px;
  margin: 4px 6px;
  background: var(--line, #333);
}
"""

antes = io.open(CAMINHO, encoding="utf-8").read()
cha, fec = antes.count("{"), antes.count("}")
print(f"  antes: {len(antes)} caracteres, chaves {cha}/{fec} {'OK' if cha == fec else '** DESEQUILIBRADO **'}")

depois = antes.rstrip() + "\n" + CSS
io.open(CAMINHO, "w", encoding="utf-8", newline="").write(depois)

cha2, fec2 = depois.count("{"), depois.count("}")
print(f"  depois: {len(depois)} caracteres, chaves {cha2}/{fec2} {'OK' if cha2 == fec2 else '** DESEQUILIBRADO **'}")
